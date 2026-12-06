import { promises as fs } from 'fs'
import { join } from 'path'
import { LineCapStyle, PDFDocument, StandardFonts, rgb } from 'pdf-lib'
import getStroke from 'perfect-freehand'
import type { PageAnnotationData, PageRef, Shape, Stroke } from '@shared/schemas'
import type { VaultService } from '../storage/vaultService'
import type { AnnotationService } from '../storage/annotationService'
import { resolveInsideVault } from '../storage/paths'

export interface ExportPdfOptions {
  relDir: string
  notebookId: string
  destFilePath: string
  rangeMode: 'all' | 'current' | 'bookmarked' | 'annotated' | 'custom'
  currentPageIndex?: number
  customRange?: string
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
  const parts = customRange.split(',').map((s) => s.trim()).filter(Boolean)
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
  pageHeight: number
): void {
  if (stroke.points.length === 0) return
  const c = parseHexToRgb(stroke.color)

  if (stroke.points.length === 1) {
    const [x, y] = stroke.points[0]
    pdfPage.drawCircle({
      x,
      y: pageHeight - y,
      size: Math.max(0.8, stroke.size / 2),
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
        start: { x: x1, y: pageHeight - y1 },
        end: { x: x2, y: pageHeight - y2 },
        thickness: Math.max(0.8, stroke.size),
        color: rgb(c.r, c.g, c.b),
        opacity: stroke.opacity,
        lineCap: LineCapStyle.Round,
        dashArray: stroke.dash === 'dashed' ? [6, 4] : [1.5, 4]
      })
    }
    return
  }

  const outline = getStroke(stroke.points, {
    size: stroke.size,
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
  pageHeight: number
): void {
  const sc = parseHexToRgb(shape.strokeColor)
  const x = Math.min(shape.x, shape.x + shape.w)
  const y = Math.min(shape.y, shape.y + shape.h)
  const w = Math.abs(shape.w)
  const h = Math.abs(shape.h)

  if (shape.points && shape.points.length >= 2) {
    const [x1, y1] = shape.points[0]
    const [x2, y2] = shape.points[1]
    pdfPage.drawLine({
      start: { x: x1, y: pageHeight - y1 },
      end: { x: x2, y: pageHeight - y2 },
      thickness: Math.max(1, shape.strokeWidth),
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
      borderWidth: Math.max(1, shape.strokeWidth),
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
    borderWidth: Math.max(1, shape.strokeWidth),
    borderColor: rgb(sc.r, sc.g, sc.b),
    borderOpacity: shape.opacity
  })
}

/**
 * Exports a notebook or annotated PDF to a crisp, vector-flattened PDF using pdf-lib,
 * preserving original selectable PDF text while embedding all vector ink, shapes,
 * text boxes, sticky notes, images, and newly inserted template pages.
 */
export async function exportAnnotatedPdf(
  vault: VaultService,
  annotations: AnnotationService,
  options: ExportPdfOptions
): Promise<{ ok: boolean; exportedPages: number; filePath: string; error?: string }> {
  try {
    const manifest = await vault.readNotebookManifest(options.relDir, options.notebookId)
    const allPages = manifest.pages

    let targetIndices: number[] = []
    if (options.rangeMode === 'all') {
      targetIndices = allPages.map((_, i) => i)
    } else if (options.rangeMode === 'current') {
      const idx = Math.min(Math.max(0, options.currentPageIndex ?? 0), allPages.length - 1)
      targetIndices = [idx]
    } else if (options.rangeMode === 'bookmarked') {
      targetIndices = allPages
        .map((p, i) => (p.bookmarked ? i : -1))
        .filter((i) => i >= 0)
    } else if (options.rangeMode === 'annotated') {
      targetIndices = allPages
        .map((p, i) => (p.hasAnnotations ? i : -1))
        .filter((i) => i >= 0)
    } else if (options.rangeMode === 'custom') {
      targetIndices = parsePageRange(options.customRange ?? '', allPages.length)
    }

    if (targetIndices.length === 0) {
      return {
        ok: false,
        exportedPages: 0,
        filePath: options.destFilePath,
        error: 'No pages matched the selected export range.'
      }
    }

    let sourcePdfDoc: PDFDocument | null = null
    if (manifest.kind === 'pdf' && manifest.sourcePdfName) {
      const pdfAbs = join(resolveInsideVault(vault.vaultRoot, options.relDir), manifest.sourcePdfName)
      const srcBytes = await fs.readFile(pdfAbs)
      sourcePdfDoc = await PDFDocument.load(srcBytes, { ignoreEncryption: true })
    }

    const outDoc = await PDFDocument.create()
    const fontRegular = await outDoc.embedFont(StandardFonts.Helvetica)
    const fontBold = await outDoc.embedFont(StandardFonts.HelveticaBold)

    const sidecarDir = vault.getItemSidecarDir(options.relDir, options.notebookId)

    for (const pageIdx of targetIndices) {
      const pageRef: PageRef = allPages[pageIdx]
      let pdfPage: ReturnType<PDFDocument['getPages']>[number]

      if (pageRef.kind === 'pdf' && sourcePdfDoc && typeof pageRef.pdfPageIndex === 'number') {
        const [copied] = await outDoc.copyPages(sourcePdfDoc, [pageRef.pdfPageIndex])
        pdfPage = outDoc.addPage(copied)
      } else if (pageRef.kind === 'image' && pageRef.imageAsset) {
        pdfPage = outDoc.addPage([pageRef.width, pageRef.height])
        pdfPage.drawRectangle({
          x: 0,
          y: 0,
          width: pageRef.width,
          height: pageRef.height,
          color: rgb(1, 1, 1)
        })
        try {
          const imgPath = join(sidecarDir, 'assets', pageRef.imageAsset)
          const imgBytes = await fs.readFile(imgPath)
          const lower = pageRef.imageAsset.toLowerCase()
          const embedded =
            lower.endsWith('.jpg') || lower.endsWith('.jpeg')
              ? await outDoc.embedJpg(imgBytes)
              : await outDoc.embedPng(imgBytes)
          pdfPage.drawImage(embedded, {
            x: 0,
            y: 0,
            width: pageRef.width,
            height: pageRef.height
          })
        } catch {
          // Keep clean white page if asset missing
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

      const { height: pageHeight } = pdfPage.getSize()
      const data: PageAnnotationData = await annotations.loadPageAnnotations(
        options.relDir,
        options.notebookId,
        pageRef.id
      )

      // 1. Embedded Images
      for (const imgItem of data.images) {
        try {
          const imgPath = join(sidecarDir, 'assets', imgItem.assetFileName)
          const imgBytes = await fs.readFile(imgPath)
          const lower = imgItem.assetFileName.toLowerCase()
          const embedded =
            lower.endsWith('.jpg') || lower.endsWith('.jpeg')
              ? await outDoc.embedJpg(imgBytes)
              : lower.endsWith('.png')
                ? await outDoc.embedPng(imgBytes)
                : null
          if (embedded) {
            pdfPage.drawImage(embedded, {
              x: imgItem.x,
              y: pageHeight - (imgItem.y + imgItem.h),
              width: imgItem.w,
              height: imgItem.h,
              opacity: imgItem.opacity
            })
          }
        } catch {
          // Skip unsupported image encoding gracefully
        }
      }

      // 2. Vector Ink Strokes
      for (const stroke of data.strokes) {
        drawVectorStrokeOnPdf(pdfPage, stroke, pageHeight)
      }

      // 3. Vector Shapes
      for (const shape of data.shapes) {
        drawVectorShapeOnPdf(pdfPage, shape, pageHeight)
      }

      // 4. Text Boxes
      for (const tb of data.textBoxes) {
        if (!tb.text.trim()) continue
        const tc = parseHexToRgb(tb.color)
        pdfPage.drawText(tb.text, {
          x: tb.x + 6,
          y: pageHeight - tb.y - tb.fontSize - 4,
          size: tb.fontSize,
          font: tb.bold ? fontBold : fontRegular,
          color: rgb(tc.r, tc.g, tc.b),
          maxWidth: Math.max(60, tb.w - 12),
          lineHeight: tb.fontSize * 1.35
        })
      }

      // 5. Expanded Sticky Notes
      for (const sn of data.stickyNotes) {
        if (sn.collapsed || !sn.text.trim()) continue
        const bg = parseHexToRgb(sn.color)
        pdfPage.drawRectangle({
          x: sn.x,
          y: pageHeight - (sn.y + sn.h),
          width: sn.w,
          height: sn.h,
          color: rgb(bg.r, bg.g, bg.b),
          opacity: 0.94
        })
        pdfPage.drawText(sn.text, {
          x: sn.x + 8,
          y: pageHeight - sn.y - 20,
          size: 11,
          font: fontRegular,
          color: rgb(0.12, 0.12, 0.14),
          maxWidth: Math.max(60, sn.w - 16),
          lineHeight: 15
        })
      }
    }

    const finalBytes = await outDoc.save()
    await fs.writeFile(options.destFilePath, finalBytes)

    return {
      ok: true,
      exportedPages: targetIndices.length,
      filePath: options.destFilePath
    }
  } catch (err) {
    return {
      ok: false,
      exportedPages: 0,
      filePath: options.destFilePath,
      error: err instanceof Error ? err.message : 'PDF export failed.'
    }
  }
}
