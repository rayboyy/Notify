import { promises as fs } from 'fs'
import { join } from 'path'
import { randomBytes } from 'crypto'
import { LineCapStyle, PDFDocument, StandardFonts, degrees, rgb } from 'pdf-lib'
import getStroke from 'perfect-freehand'
import { PAGE_SIZES } from '@shared/constants'
import { getEffectivePageDimensions } from '@shared/pageDimensions'
import {
  PageAnnotationDataSchema,
  type NotebookManifest,
  type PageAnnotationData,
  type PageRef,
  type Shape,
  type Stroke
} from '@shared/schemas'
import { readJsonOrGzipJson } from '../storage/atomic'
import { sanitizeWindowsName } from '../storage/paths'

export interface ExportPdfWorkerPayload {
  manifest: NotebookManifest
  sourcePdfAbsPath: string | null
  sidecarDir: string
  destFilePath: string
  rangeMode: 'all' | 'current' | 'bookmarked' | 'annotated' | 'custom'
  currentPageIndex?: number
  customRange?: string
}

export interface ExportPdfResult {
  ok: boolean
  exportedPages: number
  filePath: string
  error?: string
}

export type PdfWorkerRequest =
  | { type: 'inspect-pdf'; pdfPath: string }
  | { type: 'export-pdf'; payload: ExportPdfWorkerPayload }

function makeId(prefix: string): string {
  return `${prefix}_${randomBytes(5).toString('hex')}`
}

function parseHexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '')
  if (clean.length !== 6) return { r: 0.1, g: 0.1, b: 0.12 }
  return {
    r: parseInt(clean.slice(0, 2), 16) / 255,
    g: parseInt(clean.slice(2, 4), 16) / 255,
    b: parseInt(clean.slice(4, 6), 16) / 255
  }
}

export function parsePageRange(customRange: string, totalPages: number): number[] {
  const indices = new Set<number>()
  const parts = customRange
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
  for (const part of parts) {
    if (part.includes('-')) {
      const [aStr, bStr] = part.split('-')
      const a = Math.max(1, Number.parseInt(aStr, 10) || 1)
      const b = Math.min(totalPages, Number.parseInt(bStr, 10) || totalPages)
      for (let i = Math.min(a, b); i <= Math.max(a, b); i++) {
        indices.add(i - 1)
      }
    } else {
      const n = Number.parseInt(part, 10)
      if (!Number.isNaN(n) && n >= 1 && n <= totalPages) {
        indices.add(n - 1)
      }
    }
  }
  return Array.from(indices).sort((a, b) => a - b)
}

function outlineToSvgPath(outline: number[][]): string {
  if (outline.length < 3) return ''
  const [firstX, firstY] = outline[0]
  const parts: string[] = [`M ${firstX.toFixed(2)} ${firstY.toFixed(2)}`]
  for (let i = 0; i < outline.length; i++) {
    const [x0, y0] = outline[i]
    const [x1, y1] = outline[(i + 1) % outline.length]
    const mx = ((x0 + x1) / 2).toFixed(2)
    const my = ((y0 + y1) / 2).toFixed(2)
    parts.push(`Q ${x0.toFixed(2)} ${y0.toFixed(2)} ${mx} ${my}`)
  }
  parts.push('Z')
  return parts.join(' ')
}

function drawVectorStrokeOnPdf(
  pdfPage: ReturnType<PDFDocument['getPages']>[number],
  stroke: Stroke,
  pageHeight: number,
  scaleX: number,
  scaleY: number
): void {
  if (stroke.points.length === 0) return
  const c = parseHexToRgb(stroke.color)
  const scaleAvg = (scaleX + scaleY) / 2
  const scaledSize = stroke.size * scaleAvg

  if (stroke.points.length === 1) {
    const [x, y] = stroke.points[0]
    pdfPage.drawCircle({
      x: x * scaleX,
      y: pageHeight - y * scaleY,
      size: Math.max(0.8, scaledSize / 2),
      color: rgb(c.r, c.g, c.b),
      opacity: stroke.opacity
    })
    return
  }

  if (stroke.dash !== 'solid') {
    for (let i = 0; i < stroke.points.length - 1; i++) {
      const [x1, y1] = stroke.points[i]
      const [x2, y2] = stroke.points[i + 1]
      pdfPage.drawLine({
        start: { x: x1 * scaleX, y: pageHeight - y1 * scaleY },
        end: { x: x2 * scaleX, y: pageHeight - y2 * scaleY },
        thickness: Math.max(0.8, scaledSize),
        color: rgb(c.r, c.g, c.b),
        opacity: stroke.opacity,
        lineCap: LineCapStyle.Round,
        dashArray:
          stroke.dash === 'dashed'
            ? [6 * scaleAvg, 4 * scaleAvg]
            : [1.5 * scaleAvg, 4 * scaleAvg]
      })
    }
    return
  }

  const scaledPoints =
    scaleX === 1 && scaleY === 1
      ? stroke.points
      : stroke.points.map(([x, y, p]) => [x * scaleX, y * scaleY, p])

  const outline = getStroke(scaledPoints, {
    size: scaledSize,
    thinning: stroke.tool === 'highlighter' ? 0 : stroke.thinning,
    smoothing: Math.max(0.55, stroke.smoothing),
    streamline: Math.max(0.45, stroke.streamline),
    simulatePressure: !stroke.points.some((p) => p[2] > 0 && p[2] !== 0.5)
  })
  const svgPath = outlineToSvgPath(outline)
  if (!svgPath) return

  pdfPage.drawSvgPath(svgPath, {
    x: 0,
    y: pageHeight,
    scale: 1,
    color: rgb(c.r, c.g, c.b),
    opacity: stroke.opacity
  })
}

function drawVectorShapeOnPdf(
  pdfPage: ReturnType<PDFDocument['getPages']>[number],
  shape: Shape,
  pageHeight: number,
  scaleX: number,
  scaleY: number
): void {
  const sc = parseHexToRgb(shape.strokeColor)
  const scaleAvg = (scaleX + scaleY) / 2
  const x = Math.min(shape.x, shape.x + shape.w) * scaleX
  const y = Math.min(shape.y, shape.y + shape.h) * scaleY
  const w = Math.abs(shape.w) * scaleX
  const h = Math.abs(shape.h) * scaleY

  if (shape.points && shape.points.length >= 2) {
    const [x1, y1] = shape.points[0]
    const [x2, y2] = shape.points[1]
    pdfPage.drawLine({
      start: { x: x1 * scaleX, y: pageHeight - y1 * scaleY },
      end: { x: x2 * scaleX, y: pageHeight - y2 * scaleY },
      thickness: Math.max(1, shape.strokeWidth * scaleAvg),
      color: rgb(sc.r, sc.g, sc.b),
      opacity: shape.opacity
    })
    return
  }

  if (shape.shapeType === 'ellipse') {
    pdfPage.drawEllipse({
      x: x + w / 2,
      y: pageHeight - (y + h / 2),
      xScale: Math.max(1, w / 2),
      yScale: Math.max(1, h / 2),
      borderWidth: Math.max(1, shape.strokeWidth * scaleAvg),
      borderColor: rgb(sc.r, sc.g, sc.b),
      borderOpacity: shape.opacity
    })
    return
  }

  pdfPage.drawRectangle({
    x,
    y: pageHeight - (y + h),
    width: Math.max(1, w),
    height: Math.max(1, h),
    borderWidth: Math.max(1, shape.strokeWidth * scaleAvg),
    borderColor: rgb(sc.r, sc.g, sc.b),
    borderOpacity: shape.opacity
  })
}

/**
 * Inspects all page dimensions of a PDF file. Runs inside a dedicated worker thread
 * so importing 1,000–2,000+ page PDFs never blocks the Electron main process or UI.
 */
export async function inspectPdfPagesTask(pdfPath: string): Promise<PageRef[]> {
  try {
    const bytes = await fs.readFile(pdfPath)
    const pdfDoc = await PDFDocument.load(bytes, {
      ignoreEncryption: true,
      updateMetadata: false,
      throwOnInvalidObject: false
    })
    const pages = pdfDoc.getPages()
    if (pages.length === 0) {
      return [
        {
          id: makeId('pg'),
          kind: 'pdf',
          pdfPageIndex: 0,
          paperColor: '#ffffff',
          lineSpacing: 28,
          width: PAGE_SIZES.a4.width,
          height: PAGE_SIZES.a4.height,
          rotation: 0,
          bookmarked: false,
          flag: 'none',
          hasAnnotations: false,
          hasAudio: false
        }
      ]
    }

    // Generate all page IDs with a single random hex batch for speed on 2,000+ pages
    const randBuf = randomBytes(pages.length * 2)
    const result = new Array<PageRef>(pages.length)
    for (let index = 0; index < pages.length; index++) {
      const { width, height } = pages[index].getSize()
      const suffix = randBuf.subarray(index * 2, index * 2 + 2).toString('hex')
      result[index] = {
        id: `pg_${String(index + 1).padStart(4, '0')}_${suffix}`,
        kind: 'pdf',
        pdfPageIndex: index,
        paperColor: '#ffffff',
        lineSpacing: 28,
        width: Math.max(120, Math.round(width)),
        height: Math.max(120, Math.round(height)),
        rotation: 0,
        bookmarked: false,
        flag: 'none',
        hasAnnotations: false,
        hasAudio: false
      }
    }
    return result
  } catch {
    return [
      {
        id: makeId('pg'),
        kind: 'pdf',
        pdfPageIndex: 0,
        paperColor: '#ffffff',
        lineSpacing: 28,
        width: PAGE_SIZES.a4.width,
        height: PAGE_SIZES.a4.height,
        rotation: 0,
        bookmarked: false,
        flag: 'none',
        hasAnnotations: false,
        hasAudio: false
      }
    ]
  }
}

async function listAnnotatedPageIds(sidecarDir: string): Promise<Set<string>> {
  const result = new Set<string>()
  const pagesDir = join(sidecarDir, 'pages')
  try {
    const files = await fs.readdir(pagesDir)
    for (const file of files) {
      if (file.endsWith('.json.gz')) {
        result.add(file.slice(0, -8))
      } else if (file.endsWith('.json')) {
        result.add(file.slice(0, -5))
      }
    }
  } catch {
    // pages dir may not exist yet
  }
  return result
}

async function loadPageAnnotationFast(
  sidecarDir: string,
  pageId: string
): Promise<PageAnnotationData | null> {
  const base = join(sidecarDir, 'pages', sanitizeWindowsName(pageId))
  const raw = await readJsonOrGzipJson(base)
  if (!raw) return null
  const parsed = PageAnnotationDataSchema.safeParse(raw)
  return parsed.success ? parsed.data : null
}

/**
 * Exports a notebook or annotated PDF to a crisp, vector-flattened PDF.
 * Optimized for 1,000–2,000+ page PDFs:
 * 1. Runs in a dedicated worker thread (zero UI/IPC freeze).
 * 2. Pre-scans sidecar/pages once to skip ENOENT reads on unannotated pages.
 * 3. Direct-copy fast path for unannotated full-PDF exports.
 * 4. In-place modify fast path for full-PDF exports (zero copyPages overhead).
 * 5. Single batched copyPages call for subset/mixed exports (no duplicated fonts/resources).
 * 6. Exact coordinate mapping from normalized logical page space to raw PDF points.
 */
export async function exportPdfTask(payload: ExportPdfWorkerPayload): Promise<ExportPdfResult> {
  try {
    const { manifest, sourcePdfAbsPath, sidecarDir, destFilePath, rangeMode } = payload
    const allPages = manifest.pages

    let targetIndices: number[] = []
    if (rangeMode === 'all') {
      targetIndices = allPages.map((_, i) => i)
    } else if (rangeMode === 'current') {
      const idx = Math.min(Math.max(0, payload.currentPageIndex ?? 0), allPages.length - 1)
      targetIndices = [idx]
    } else if (rangeMode === 'bookmarked') {
      targetIndices = allPages.map((p, i) => (p.bookmarked ? i : -1)).filter((i) => i >= 0)
    } else if (rangeMode === 'annotated') {
      targetIndices = allPages.map((p, i) => (p.hasAnnotations ? i : -1)).filter((i) => i >= 0)
    } else if (rangeMode === 'custom') {
      targetIndices = parsePageRange(payload.customRange ?? '', allPages.length)
    }

    if (targetIndices.length === 0) {
      return {
        ok: false,
        exportedPages: 0,
        filePath: destFilePath,
        error: 'No pages matched the selected export range.'
      }
    }

    // Single directory scan to know which pages actually have annotation files on disk
    const annotatedPageSet = await listAnnotatedPageIds(sidecarDir)

    const isDirectOrderPdf =
      Boolean(sourcePdfAbsPath) &&
      rangeMode === 'all' &&
      targetIndices.length === allPages.length &&
      allPages.every((p, idx) => p.kind === 'pdf' && p.pdfPageIndex === idx)

    const hasAnyTargetAnnotation = targetIndices.some((idx) =>
      annotatedPageSet.has(sanitizeWindowsName(allPages[idx].id))
    )
    const hasAnyTargetRotation = targetIndices.some((idx) => allPages[idx].rotation !== 0)

    // Ultra-fast path: exporting an unmodified, unannotated PDF -> direct file copy!
    if (isDirectOrderPdf && sourcePdfAbsPath && !hasAnyTargetAnnotation && !hasAnyTargetRotation) {
      await fs.copyFile(sourcePdfAbsPath, destFilePath)
      return {
        ok: true,
        exportedPages: targetIndices.length,
        filePath: destFilePath
      }
    }

    let sourcePdfDoc: PDFDocument | null = null
    if (sourcePdfAbsPath) {
      const srcBytes = await fs.readFile(sourcePdfAbsPath)
      sourcePdfDoc = await PDFDocument.load(srcBytes, {
        ignoreEncryption: true,
        throwOnInvalidObject: false
      })
    }

    // In-place fast path: modify sourcePdfDoc directly without copying 1,000–2,000 pages!
    const canModifyInPlace =
      isDirectOrderPdf &&
      sourcePdfDoc !== null &&
      sourcePdfDoc.getPageCount() === targetIndices.length

    const outDoc = canModifyInPlace ? sourcePdfDoc! : await PDFDocument.create()
    let fontRegular: Awaited<ReturnType<PDFDocument['embedFont']>> | null = null
    let fontBold: Awaited<ReturnType<PDFDocument['embedFont']>> | null = null
    const embeddedImageCache = new Map<
      string,
      Awaited<ReturnType<PDFDocument['embedPng']>> | null
    >()

    const getRegularFont = async () => {
      if (!fontRegular) fontRegular = await outDoc.embedFont(StandardFonts.Helvetica)
      return fontRegular
    }
    const getBoldFont = async () => {
      if (!fontBold) fontBold = await outDoc.embedFont(StandardFonts.HelveticaBold)
      return fontBold
    }
    const getEmbeddedImage = async (assetFileName: string) => {
      if (embeddedImageCache.has(assetFileName)) {
        return embeddedImageCache.get(assetFileName) ?? null
      }
      try {
        const imgPath = join(sidecarDir, 'assets', assetFileName)
        const imgBytes = await fs.readFile(imgPath)
        const lower = assetFileName.toLowerCase()
        const embedded =
          lower.endsWith('.jpg') || lower.endsWith('.jpeg')
            ? await outDoc.embedJpg(imgBytes)
            : lower.endsWith('.png')
              ? await outDoc.embedPng(imgBytes)
              : null
        embeddedImageCache.set(assetFileName, embedded)
        return embedded
      } catch {
        embeddedImageCache.set(assetFileName, null)
        return null
      }
    }

    // Build page list: either in-place pages or a single batched copyPages call!
    const resolvedPages: Array<{
      pageRef: PageRef
      pdfPage: ReturnType<PDFDocument['getPages']>[number]
    }> = []

    if (canModifyInPlace) {
      const existingPages = outDoc.getPages()
      for (let i = 0; i < targetIndices.length; i++) {
        const pageRef = allPages[targetIndices[i]]
        const pdfPage = existingPages[i]
        if (pageRef.rotation !== 0) {
          const curRot = pdfPage.getRotation().angle
          pdfPage.setRotation(degrees((curRot + pageRef.rotation) % 360))
        }
        resolvedPages.push({ pageRef, pdfPage })
      }
    } else {
      // Single batched copyPages call shares one PDFObjectCopier across all pages (10x–30x faster!)
      const pdfIndicesToCopy: number[] = []
      const targetPosToCopyPos = new Map<number, number>()
      if (sourcePdfDoc) {
        const srcCount = sourcePdfDoc.getPageCount()
        for (let t = 0; t < targetIndices.length; t++) {
          const p = allPages[targetIndices[t]]
          if (p.kind === 'pdf' && typeof p.pdfPageIndex === 'number' && p.pdfPageIndex < srcCount) {
            targetPosToCopyPos.set(t, pdfIndicesToCopy.length)
            pdfIndicesToCopy.push(p.pdfPageIndex)
          }
        }
      }

      const copiedPages =
        sourcePdfDoc && pdfIndicesToCopy.length > 0
          ? await outDoc.copyPages(sourcePdfDoc, pdfIndicesToCopy)
          : []

      for (let t = 0; t < targetIndices.length; t++) {
        const pageRef = allPages[targetIndices[t]]
        let pdfPage: ReturnType<PDFDocument['getPages']>[number]

        const copyPos = targetPosToCopyPos.get(t)
        if (copyPos !== undefined && copiedPages[copyPos]) {
          pdfPage = outDoc.addPage(copiedPages[copyPos])
          if (pageRef.rotation !== 0) {
            const curRot = pdfPage.getRotation().angle
            pdfPage.setRotation(degrees((curRot + pageRef.rotation) % 360))
          }
        } else if (pageRef.kind === 'image' && pageRef.imageAsset) {
          pdfPage = outDoc.addPage([pageRef.width, pageRef.height])
          pdfPage.drawRectangle({
            x: 0,
            y: 0,
            width: pageRef.width,
            height: pageRef.height,
            color: rgb(1, 1, 1)
          })
          const embedded = await getEmbeddedImage(pageRef.imageAsset)
          if (embedded) {
            pdfPage.drawImage(embedded, {
              x: 0,
              y: 0,
              width: pageRef.width,
              height: pageRef.height
            })
          }
        } else {
          pdfPage = outDoc.addPage([pageRef.width, pageRef.height])
          const bg = parseHexToRgb(pageRef.paperColor || '#ffffff')
          pdfPage.drawRectangle({
            x: 0,
            y: 0,
            width: pageRef.width,
            height: pageRef.height,
            color: rgb(bg.r, bg.g, bg.b)
          })
        }

        resolvedPages.push({ pageRef, pdfPage })
      }
    }

    // Draw annotations ONLY for pages that actually have annotation files on disk
    for (const { pageRef, pdfPage } of resolvedPages) {
      if (!annotatedPageSet.has(sanitizeWindowsName(pageRef.id))) continue
      const data = await loadPageAnnotationFast(sidecarDir, pageRef.id)
      if (!data) continue

      const { width: pdfWidth, height: pdfHeight } = pdfPage.getSize()
      const eff = getEffectivePageDimensions(pageRef)
      const scaleX = pdfWidth / Math.max(1, eff.width)
      const scaleY = pdfHeight / Math.max(1, eff.height)
      const scaleAvg = (scaleX + scaleY) / 2

      // 1. Embedded Images
      for (const imgItem of data.images) {
        const embedded = await getEmbeddedImage(imgItem.assetFileName)
        if (embedded) {
          pdfPage.drawImage(embedded, {
            x: imgItem.x * scaleX,
            y: pdfHeight - (imgItem.y + imgItem.h) * scaleY,
            width: imgItem.w * scaleX,
            height: imgItem.h * scaleY,
            opacity: imgItem.opacity
          })
        }
      }

      // 2. Vector Ink Strokes
      for (const stroke of data.strokes) {
        drawVectorStrokeOnPdf(pdfPage, stroke, pdfHeight, scaleX, scaleY)
      }

      // 3. Vector Shapes
      for (const shape of data.shapes) {
        drawVectorShapeOnPdf(pdfPage, shape, pdfHeight, scaleX, scaleY)
      }

      // 4. Text Boxes
      for (const tb of data.textBoxes) {
        if (!tb.text.trim()) continue
        const tc = parseHexToRgb(tb.color)
        const font = tb.bold ? await getBoldFont() : await getRegularFont()
        const scaledFontSize = tb.fontSize * scaleAvg
        pdfPage.drawText(tb.text, {
          x: (tb.x + 6) * scaleX,
          y: pdfHeight - tb.y * scaleY - scaledFontSize - 4 * scaleY,
          size: scaledFontSize,
          font,
          color: rgb(tc.r, tc.g, tc.b),
          maxWidth: Math.max(60 * scaleX, (tb.w - 12) * scaleX),
          lineHeight: scaledFontSize * 1.35
        })
      }

      // 5. Expanded Sticky Notes
      for (const sn of data.stickyNotes) {
        if (sn.collapsed || !sn.text.trim()) continue
        const bg = parseHexToRgb(sn.color)
        const font = await getRegularFont()
        pdfPage.drawRectangle({
          x: sn.x * scaleX,
          y: pdfHeight - (sn.y + sn.h) * scaleY,
          width: sn.w * scaleX,
          height: sn.h * scaleY,
          color: rgb(bg.r, bg.g, bg.b),
          opacity: 0.94
        })
        pdfPage.drawText(sn.text, {
          x: (sn.x + 8) * scaleX,
          y: pdfHeight - (sn.y + 20) * scaleY,
          size: 11 * scaleAvg,
          font,
          color: rgb(0.12, 0.12, 0.14),
          maxWidth: Math.max(60 * scaleX, (sn.w - 16) * scaleX),
          lineHeight: 15 * scaleAvg
        })
      }
    }

    const finalBytes = await outDoc.save({ useObjectStreams: true })
    await fs.writeFile(destFilePath, finalBytes)

    return {
      ok: true,
      exportedPages: targetIndices.length,
      filePath: destFilePath
    }
  } catch (err) {
    return {
      ok: false,
      exportedPages: 0,
      filePath: payload.destFilePath,
      error: err instanceof Error ? err.message : 'PDF export failed.'
    }
  }
}
