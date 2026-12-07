import { useEffect, useRef, useState } from 'react'
import { Bookmark, Camera, Copy, FilePlus2, Flag, RotateCw, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import type { PageRef, RevisionFlag } from '@shared/schemas'
import { NOTIFY_INTERNAL_DIR } from '@shared/constants'
import { pdfCache } from '@renderer/lib/pdfCache'
import { renderPaperTemplate } from '@renderer/lib/templates'
import { useEditorStore, type PdfEyeCareFilter } from '@renderer/stores/editorStore'
import { InkLayer } from './InkLayer'
import { ObjectsLayer } from '@renderer/components/objects/ObjectsLayer'
import { RulerOverlay } from '@renderer/components/tools/RulerOverlay'
import { ProtractorOverlay } from '@renderer/components/tools/ProtractorOverlay'
import { LaserOverlay } from '@renderer/components/tools/LaserOverlay'

interface VirtualPageProps {
  page: PageRef
  pageIndex: number
  pdfRelPath: string | null
  zoom: number
  pdfFilter: PdfEyeCareFilter
  canDelete: boolean
  onDuplicate: () => void
  onInsertBelow: () => void
  onToggleBookmark: () => void
  onCycleFlag: (next: RevisionFlag) => void
  onRotate: () => void
  onDelete: () => void
}

const NEXT_FLAG: Record<RevisionFlag, RevisionFlag> = {
  none: 'red',
  red: 'amber',
  amber: 'green',
  green: 'none'
}

const FLAG_HEX: Record<Exclude<RevisionFlag, 'none'>, string> = {
  red: '#f43f5e',
  amber: '#f59e0b',
  green: '#10b981'
}

const FILTER_CSS: Record<PdfEyeCareFilter, string> = {
  original: 'none',
  'smart-dark': 'invert(0.91) hue-rotate(180deg) contrast(0.95)',
  sepia: 'sepia(0.26) brightness(0.96) contrast(0.96)',
  comfort: 'brightness(0.88) contrast(0.92)'
}

export function getEffectivePageDimensions(page: PageRef): { width: number; height: number } {
  const rotated = page.rotation === 90 || page.rotation === 270
  const rawW = rotated ? page.height : page.width
  const rawH = rotated ? page.width : page.height

  // Auto-normalize tiny PDF pages (e.g., index cards / receipts) up to a comfortable min width
  const minWidth = 360
  if (rawW < minWidth) {
    const boost = minWidth / rawW
    return { width: Math.round(rawW * boost), height: Math.round(rawH * boost) }
  }
  return { width: rawW, height: rawH }
}

export function VirtualPage({
  page,
  pageIndex,
  pdfRelPath,
  zoom,
  pdfFilter,
  canDelete,
  onDuplicate,
  onInsertBelow,
  onToggleBookmark,
  onCycleFlag,
  onRotate,
  onDelete
}: VirtualPageProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const pageContainerRef = useRef<HTMLDivElement | null>(null)
  const [renderZoom, setRenderZoom] = useState(zoom)
  const isCurrentPage = useEditorStore((s) => s.currentPageIndex === pageIndex)
  const activeEntry = useEditorStore((s) => s.activeDoc?.entry)

  // Keep existing crisp bitmap scaled smoothly via CSS during rapid zoom;
  // re-rasterize PDF/template/image only after zoom settles (120ms) -> ZERO shift or flash!
  useEffect(() => {
    const t = window.setTimeout(() => setRenderZoom(zoom), 120)
    return () => window.clearTimeout(t)
  }, [zoom])

  const handleCopyPageAsImage = async () => {
    try {
      const base = canvasRef.current
      const container = pageContainerRef.current
      if (!base || !container) return
      const committed = container.querySelector<HTMLCanvasElement>('canvas[data-layer="committed-ink"]')
      const out = document.createElement('canvas')
      out.width = base.width
      out.height = base.height
      const ctx = out.getContext('2d')
      if (!ctx) return
      ctx.drawImage(base, 0, 0)
      if (committed && committed.width > 0 && committed.height > 0) {
        ctx.drawImage(committed, 0, 0, out.width, out.height)
      }
      const blob = await new Promise<Blob | null>((res) => out.toBlob(res, 'image/png'))
      if (!blob) throw new Error('PNG encode failed')
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
      toast.success(`Copied Page ${pageIndex + 1} as PNG image`)
    } catch {
      toast.error('Could not copy page image to clipboard')
    }
  }

  const eff = getEffectivePageDimensions(page)
  const displayW = Math.max(1, Math.round(eff.width * zoom))
  const displayH = Math.max(1, Math.round(eff.height * zoom))
  const boostFactor =
    (page.rotation === 90 || page.rotation === 270 ? page.height : page.width) < 360
      ? eff.width / (page.rotation === 90 || page.rotation === 270 ? page.height : page.width)
      : 1

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    if (page.kind === 'pdf' && pdfRelPath && typeof page.pdfPageIndex === 'number') {
      const taskKey = `slot_${page.id}`
      let cancelled = false
      void pdfCache
        .renderPageToCanvas(
          pdfRelPath,
          page.pdfPageIndex,
          renderZoom * boostFactor,
          page.rotation,
          canvas,
          taskKey
        )
        .then(() => {
          if (!cancelled && canvas) {
            canvas.style.width = '100%'
            canvas.style.height = '100%'
          }
        })
        .catch(() => {})

      return () => {
        cancelled = true
        pdfCache.cancelTask(taskKey)
      }
    }

    if (page.kind === 'image' && page.imageAsset && activeEntry) {
      let cancelled = false
      const prefix = activeEntry.relDir ? `${activeEntry.relDir}/` : ''
      const assetUrl = pdfCache.buildVaultUrl(
        `${prefix}${NOTIFY_INTERNAL_DIR}/items/${activeEntry.id}/assets/${page.imageAsset}`
      )
      const img = new Image()
      img.onload = () => {
        if (cancelled) return
        const dpr = Math.min(window.devicePixelRatio || 1, 2)
        const targetW = Math.max(1, Math.round(eff.width * renderZoom))
        const targetH = Math.max(1, Math.round(eff.height * renderZoom))
        canvas.width = Math.round(targetW * dpr)
        canvas.height = Math.round(targetH * dpr)
        canvas.style.width = '100%'
        canvas.style.height = '100%'
        const ctx = canvas.getContext('2d')
        if (ctx) {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
          ctx.fillStyle = '#ffffff'
          ctx.fillRect(0, 0, targetW, targetH)
          ctx.save()
          if (page.rotation !== 0) {
            ctx.translate(targetW / 2, targetH / 2)
            ctx.rotate((page.rotation * Math.PI) / 180)
            const rotated = page.rotation === 90 || page.rotation === 270
            const drawW = rotated ? targetH : targetW
            const drawH = rotated ? targetW : targetH
            ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH)
          } else {
            ctx.drawImage(img, 0, 0, targetW, targetH)
          }
          ctx.restore()
        }
      }
      img.src = assetUrl
      return () => {
        cancelled = true
      }
    }

    // Vector Paper Template page
    renderPaperTemplate(
      canvas,
      eff.width,
      eff.height,
      renderZoom,
      page.template ?? 'ruled-college',
      page.paperColor || '#1b1b22',
      page.lineColor,
      page.lineSpacing
    )
    canvas.style.width = '100%'
    canvas.style.height = '100%'
    return undefined
  }, [
    activeEntry,
    boostFactor,
    eff.height,
    eff.width,
    page.id,
    page.imageAsset,
    page.kind,
    page.lineColor,
    page.lineSpacing,
    page.paperColor,
    page.pdfPageIndex,
    page.rotation,
    page.template,
    pdfRelPath,
    renderZoom
  ])

  return (
    <div className="group relative flex flex-col items-center">
      {/* Clean Stylus-Friendly Page Header Actions */}
      <div
        style={{ width: displayW }}
        className="mb-2 flex items-center justify-between px-1 text-[12.5px] text-[var(--text-muted)]"
      >
        <div className="flex items-center gap-2">
          <span className="font-semibold text-[var(--text-secondary)] tabular-nums">
            Page {pageIndex + 1}
          </span>
          {page.bookmarked && (
            <Bookmark className="h-3.5 w-3.5 fill-[var(--accent)] text-[var(--accent)]" />
          )}
          {page.flag !== 'none' && (
            <span
              className="h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: FLAG_HEX[page.flag] }}
            />
          )}
        </div>

        <div className="flex items-center gap-1 opacity-70 transition-opacity duration-150 group-hover:opacity-100">
          <button
            type="button"
            onClick={onToggleBookmark}
            title={page.bookmarked ? 'Remove Bookmark' : 'Bookmark Page'}
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <Bookmark
              className={`h-[17px] w-[17px] ${
                page.bookmarked ? 'fill-[var(--accent)] text-[var(--accent)]' : ''
              }`}
              strokeWidth={1.85}
            />
          </button>
          <button
            type="button"
            onClick={() => onCycleFlag(NEXT_FLAG[page.flag])}
            title="Cycle Revision Flag (Red / Amber / Green)"
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <Flag
              className="h-[17px] w-[17px]"
              strokeWidth={1.85}
              style={
                page.flag !== 'none'
                  ? { color: FLAG_HEX[page.flag], fill: FLAG_HEX[page.flag] }
                  : undefined
              }
            />
          </button>
          <button
            type="button"
            onClick={() => void handleCopyPageAsImage()}
            title="Copy Page as Image"
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <Camera className="h-[17px] w-[17px]" strokeWidth={1.85} />
          </button>
          <button
            type="button"
            onClick={onRotate}
            title="Rotate Page 90°"
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <RotateCw className="h-[17px] w-[17px]" strokeWidth={1.85} />
          </button>
          <button
            type="button"
            onClick={onDuplicate}
            title="Duplicate Page (with all ink, text & notes)"
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--accent)]"
          >
            <Copy className="h-[17px] w-[17px]" strokeWidth={1.85} />
          </button>
          <button
            type="button"
            onClick={onInsertBelow}
            title="Add Blank Page Directly Below"
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--accent)]"
          >
            <FilePlus2 className="h-[17px] w-[17px]" strokeWidth={1.85} />
          </button>
          {canDelete && (
            <button
              type="button"
              onClick={onDelete}
              title="Remove Page"
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg transition-colors hover:bg-rose-500/15 hover:text-rose-500"
            >
              <Trash2 className="h-[17px] w-[17px]" strokeWidth={1.85} />
            </button>
          )}
        </div>
      </div>

      {/* Page Surface Container — exact lockstep scaling with zero jitter */}
      <div
        ref={pageContainerRef}
        data-page-id={page.id}
        data-page-index={pageIndex}
        className="relative overflow-hidden rounded-[6px] shadow-[0_10px_28px_-8px_rgba(0,0,0,0.38)] ring-1 ring-[var(--border-subtle)]"
        style={{
          width: displayW,
          height: displayH,
          backgroundColor: page.kind === 'pdf' || page.kind === 'image' ? '#ffffff' : page.paperColor || '#1b1b22'
        }}
      >
        <canvas
          ref={canvasRef}
          className="block h-full w-full"
          style={{
            filter: page.kind === 'pdf' || page.kind === 'image' ? FILTER_CSS[pdfFilter] : 'none'
          }}
        />

        {/* Layer 1b: Placed Images (sit BELOW InkLayer when writing so ink flows cleanly ABOVE images; elevate in Select/Lasso mode) */}
        {activeEntry && (
          <ObjectsLayer
            pageId={page.id}
            relDir={activeEntry.relDir}
            notebookId={activeEntry.id}
            zoom={zoom}
            layer="images"
          />
        )}

        {/* Layers 2 & 3: Dual-Canvas High-Speed Digital Ink & Shapes Engine */}
        <InkLayer
          pageId={page.id}
          pageIndex={pageIndex}
          widthPt={eff.width}
          heightPt={eff.height}
          zoom={zoom}
          isDarkPaper={
            page.kind === 'pdf'
              ? pdfFilter === 'smart-dark'
              : (page.paperColor || '#1b1b22').toLowerCase() !== '#ffffff' &&
                (page.paperColor || '#1b1b22').toLowerCase() !== '#faf5ea' &&
                (page.paperColor || '#1b1b22').toLowerCase() !== '#efe5d4'
          }
        />

        {/* Layer 4: Foreground Interactive Objects (Text, Math, Sticky Notes, Voice Notes) */}
        {activeEntry && (
          <ObjectsLayer
            pageId={page.id}
            relDir={activeEntry.relDir}
            notebookId={activeEntry.id}
            zoom={zoom}
            layer="foreground"
          />
        )}

        {/* Layer 4b: Precision Tools (Ruler, Protractor, Laser Pointer) on active page */}
        {isCurrentPage && (
          <>
            <RulerOverlay zoom={zoom} />
            <ProtractorOverlay zoom={zoom} />
            <LaserOverlay width={displayW} height={displayH} />
          </>
        )}
      </div>
    </div>
  )
}
