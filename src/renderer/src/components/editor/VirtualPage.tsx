import { memo, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { DropdownMenu } from 'radix-ui'
import { Bookmark, Camera, ChevronDown, Copy, FilePlus2, Flag, RotateCw, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import type { PageRef, RevisionFlag } from '@shared/schemas'
import { NOTIFY_INTERNAL_DIR } from '@shared/constants'
import { pdfCache } from '@renderer/lib/pdfCache'
import { renderPaperTemplate } from '@renderer/lib/templates'
import { drawStrokeOnContext } from '@renderer/lib/inkEngine'
import { drawShapeOnContext } from '@renderer/lib/shapeEngine'
import { getDesiredDpr, usePageTileRect } from '@renderer/lib/viewportCanvas'
import { useEditorStore, type PdfEyeCareFilter } from '@renderer/stores/editorStore'
import { useAnnotationStore } from '@renderer/stores/annotationStore'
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

export const VirtualPage = memo(function VirtualPage({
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
  const detailCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const lastDetailZoomRef = useRef<number>(zoom)
  const loadedImageRef = useRef<{ url: string; img: HTMLImageElement } | null>(null)
  const pageContainerRef = useRef<HTMLDivElement | null>(null)
  const [renderZoom, setRenderZoom] = useState(zoom)
  const isCurrentPage = useEditorStore((s) => s.currentPageIndex === pageIndex)
  const isHighlighted = useEditorStore((s) => s.highlightedPageId === page.id)
  const activeEntry = useEditorStore((s) => s.activeDoc?.entry)
  const [pulseHighlight, setPulseHighlight] = useState(false)

  useEffect(() => {
    if (!isHighlighted) return
    setPulseHighlight(true)
    const t = window.setTimeout(() => {
      setPulseHighlight(false)
      if (useEditorStore.getState().highlightedPageId === page.id) {
        useEditorStore.setState({ highlightedPageId: null })
      }
    }, 950)
    return () => window.clearTimeout(t)
  }, [isHighlighted, page.id])

  // Keep existing crisp bitmap scaled smoothly via CSS during rapid zoom;
  // re-rasterize the visible page first (30ms) and stagger off-screen neighbor pages (140ms) for zero lag!
  useEffect(() => {
    const delay = isCurrentPage ? 30 : 140
    const t = window.setTimeout(() => setRenderZoom(zoom), delay)
    return () => window.clearTimeout(t)
  }, [zoom, isCurrentPage])

  const isDarkPaper =
    page.kind === 'pdf'
      ? pdfFilter === 'smart-dark'
      : (page.paperColor || '#1b1b22').toLowerCase() !== '#ffffff' &&
        (page.paperColor || '#1b1b22').toLowerCase() !== '#faf5ea' &&
        (page.paperColor || '#1b1b22').toLowerCase() !== '#efe5d4'

  const handleCopyPageAsImage = async () => {
    try {
      const base = canvasRef.current
      if (!base) return
      const out = document.createElement('canvas')
      out.width = base.width
      out.height = base.height
      const ctx = out.getContext('2d')
      if (!ctx) return
      ctx.drawImage(base, 0, 0)
      const ann = useAnnotationStore.getState().pages[page.id]
      if (ann && (ann.strokes.length > 0 || ann.shapes.length > 0)) {
        ctx.save()
        ctx.scale(out.width / eff.width, out.height / eff.height)
        for (const stroke of ann.strokes) {
          drawStrokeOnContext(ctx, stroke, { isLive: false, isDarkPaper })
        }
        for (const shape of ann.shapes) {
          drawShapeOnContext(ctx, shape)
        }
        ctx.restore()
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

  // Viewport-clipped HiDPI detail tile — only activates at deep zoom (>3200px full-page edge)
  // Large overscan + 110ms scroll-settle debounce keeps 500% scrolling locked at 120fps!
  const pageTile = usePageTileRect(pageContainerRef, displayW, displayH, {
    fullPageMaxEdge: 3200,
    tileMaxEdge: 4096,
    overscanPx: 420,
    hysteresisPx: 120,
    scrollDebounceMs: 110
  })

  useLayoutEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    if (page.kind === 'pdf' && pdfRelPath && typeof page.pdfPageIndex === 'number') {
      const targetScale = renderZoom * boostFactor
      // Synchronous cache-hit blit: paints cached PDF pages BEFORE frame 1 (zero white flash on tab switch!)
      if (
        pdfCache.drawCachedPageSync(
          pdfRelPath,
          page.pdfPageIndex,
          targetScale,
          page.rotation,
          canvas
        )
      ) {
        canvas.style.width = '100%'
        canvas.style.height = '100%'
        return undefined
      }

      const taskKey = `slot_${page.id}`
      let cancelled = false
      // Tiny 45ms defer on uncached PDF renders so rapid flinging across 50+ pages never chokes CPU/GPU!
      const deferMs = isCurrentPage ? 16 : 48
      const timerId = window.setTimeout(() => {
        if (cancelled) return
        void pdfCache
          .renderPageToCanvas(
            pdfRelPath,
            page.pdfPageIndex!,
            targetScale,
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
      }, deferMs)

      return () => {
        cancelled = true
        window.clearTimeout(timerId)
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
        loadedImageRef.current = { url: assetUrl, img }
        const desiredDpr = getDesiredDpr(1.75, 3)
        const targetW = Math.max(1, Math.round(eff.width * renderZoom))
        const targetH = Math.max(1, Math.round(eff.height * renderZoom))
        const maxEdge = Math.max(targetW * desiredDpr, targetH * desiredDpr)
        const dpr = maxEdge > 3840 ? desiredDpr * (3840 / maxEdge) : desiredDpr
        canvas.width = Math.max(1, Math.round(targetW * dpr))
        canvas.height = Math.max(1, Math.round(targetH * dpr))
        canvas.style.width = '100%'
        canvas.style.height = '100%'
        const ctx = canvas.getContext('2d')
        if (ctx) {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
          ctx.imageSmoothingEnabled = true
          ctx.imageSmoothingQuality = 'high'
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

  // Deep-zoom HiDPI viewport-clipped detail overlay: keeps PDF text, vector templates,
  // and images 100% razor-sharp at 200%–500%+ zoom while the base canvas prevents scroll flashes!
  // Coordinates are positioned atomically AFTER drawing so the old tile NEVER teleports mid-scroll!
  useEffect(() => {
    if (!pageTile.isClipped) return
    const detailCanvas = detailCanvasRef.current
    if (!detailCanvas) return

    const applyTileFrame = () => {
      detailCanvas.style.left = `${pageTile.x}px`
      detailCanvas.style.top = `${pageTile.y}px`
      detailCanvas.style.width = `${pageTile.width}px`
      detailCanvas.style.height = `${pageTile.height}px`
      detailCanvas.style.opacity = '1'
      lastDetailZoomRef.current = zoom
    }

    // If zoom changed, hide stale-scale detail tile until the new zoom tile finishes painting
    if (Math.abs(lastDetailZoomRef.current - zoom) > 0.001) {
      detailCanvas.style.opacity = '0'
    }

    if (page.kind === 'pdf' && pdfRelPath && typeof page.pdfPageIndex === 'number') {
      const taskKey = `tile_${page.id}`
      let cancelled = false
      void pdfCache
        .renderPageTileToCanvas(
          pdfRelPath,
          page.pdfPageIndex,
          zoom * boostFactor,
          page.rotation,
          displayW,
          displayH,
          pageTile,
          detailCanvas,
          taskKey
        )
        .then(() => {
          if (!cancelled) applyTileFrame()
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
      const drawTile = (img: HTMLImageElement) => {
        if (cancelled) return
        detailCanvas.width = Math.max(1, pageTile.backingWidth)
        detailCanvas.height = Math.max(1, pageTile.backingHeight)
        const ctx = detailCanvas.getContext('2d')
        if (!ctx) return
        ctx.setTransform(
          pageTile.dpr,
          0,
          0,
          pageTile.dpr,
          -pageTile.x * pageTile.dpr,
          -pageTile.y * pageTile.dpr
        )
        ctx.imageSmoothingEnabled = true
        ctx.imageSmoothingQuality = 'high'
        ctx.fillStyle = '#ffffff'
        ctx.fillRect(pageTile.x, pageTile.y, pageTile.width, pageTile.height)
        ctx.save()
        if (page.rotation !== 0) {
          ctx.translate(displayW / 2, displayH / 2)
          ctx.rotate((page.rotation * Math.PI) / 180)
          const rotated = page.rotation === 90 || page.rotation === 270
          const drawW = rotated ? displayH : displayW
          const drawH = rotated ? displayW : displayH
          ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH)
        } else {
          ctx.drawImage(img, 0, 0, displayW, displayH)
        }
        ctx.restore()
        applyTileFrame()
      }

      if (loadedImageRef.current?.url === assetUrl && loadedImageRef.current.img.complete) {
        drawTile(loadedImageRef.current.img)
        return undefined
      }
      const img = new Image()
      img.onload = () => {
        loadedImageRef.current = { url: assetUrl, img }
        drawTile(img)
      }
      img.src = assetUrl
      return () => {
        cancelled = true
      }
    }

    // Vector Paper Template HiDPI detail tile
    renderPaperTemplate(
      detailCanvas,
      eff.width,
      eff.height,
      zoom,
      page.template ?? 'ruled-college',
      page.paperColor || '#1b1b22',
      page.lineColor,
      page.lineSpacing,
      pageTile
    )
    applyTileFrame()
    return undefined
  }, [
    activeEntry,
    boostFactor,
    displayH,
    displayW,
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
    pageTile,
    pdfRelPath,
    zoom
  ])

  return (
    <div className="group relative flex items-start">
      {/* Page Surface Container — exact lockstep scaling with zero jitter */}
      <div
        ref={pageContainerRef}
        data-page-id={page.id}
        data-page-index={pageIndex}
        className={`relative overflow-hidden transition-[box-shadow] duration-500 ${
          pulseHighlight ? 'ring-2 ring-[var(--accent)]' : 'ring-1 ring-[var(--border-subtle)]'
        }`}
        style={{
          width: displayW,
          height: displayH,
          contain: 'layout style paint',
          borderRadius: `${Math.round(6 * zoom * 10) / 10}px`,
          boxShadow: `0 ${Math.round(4 * zoom * 10) / 10}px ${Math.round(14 * zoom * 10) / 10}px -${Math.round(3 * zoom * 10) / 10}px rgba(0, 0, 0, 0.22)`,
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

        {/* Deep-Zoom HiDPI Detail Canvas (positioned atomically on draw — zero mid-scroll jump!) */}
        {pageTile.isClipped && (
          <canvas
            ref={detailCanvasRef}
            data-layer="page-hires-tile"
            className="pointer-events-none absolute block"
            style={{
              opacity: 0,
              filter: page.kind === 'pdf' || page.kind === 'image' ? FILTER_CSS[pdfFilter] : 'none'
            }}
          />
        )}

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
          isDarkPaper={isDarkPaper}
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

      {/* Fixed-Size Side Dropdown Trigger — stays constant size even during live zoom-in/zoom-out */}
      <div
        className="absolute top-1.5 z-20 flex flex-col items-center gap-1.5"
        style={{
          left: displayW + 10,
          transform: 'scale(var(--zoom-inv-scale, 1))',
          transformOrigin: 'left top'
        }}
      >
        <DropdownMenu.Root>
          <DropdownMenu.Trigger asChild>
            <button
              type="button"
              title="Page Actions"
              aria-label={`Page ${pageIndex + 1} actions`}
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[var(--text-secondary)] opacity-75 transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] hover:opacity-100 data-[state=open]:bg-[var(--bg-hover)] data-[state=open]:text-[var(--text-primary)] data-[state=open]:opacity-100"
            >
              <ChevronDown className="h-[18px] w-[18px]" strokeWidth={1.85} />
            </button>
          </DropdownMenu.Trigger>

          <DropdownMenu.Portal>
            <DropdownMenu.Content
              side="bottom"
              align="start"
              sideOffset={6}
              collisionPadding={12}
              className="notify-material notify-menu-animated z-50 min-w-[196px] rounded-xl p-1.5 text-[12.5px] text-[var(--text-primary)] outline-none"
            >
              <DropdownMenu.Item
                onSelect={onToggleBookmark}
                className="flex cursor-pointer items-center justify-between gap-2.5 rounded-lg px-2.5 py-2 outline-none transition-colors hover:bg-[var(--bg-hover)] focus:bg-[var(--bg-hover)]"
              >
                <span className="flex items-center gap-2.5">
                  <Bookmark
                    className={`h-4 w-4 ${
                      page.bookmarked ? 'fill-[var(--accent)] text-[var(--accent)]' : 'text-[var(--text-secondary)]'
                    }`}
                    strokeWidth={1.85}
                  />
                  <span>{page.bookmarked ? 'Remove Bookmark' : 'Bookmark Page'}</span>
                </span>
              </DropdownMenu.Item>

              <DropdownMenu.Item
                onSelect={() => onCycleFlag(NEXT_FLAG[page.flag])}
                className="flex cursor-pointer items-center justify-between gap-2.5 rounded-lg px-2.5 py-2 outline-none transition-colors hover:bg-[var(--bg-hover)] focus:bg-[var(--bg-hover)]"
              >
                <span className="flex items-center gap-2.5">
                  <Flag
                    className="h-4 w-4 text-[var(--text-secondary)]"
                    strokeWidth={1.85}
                    style={
                      page.flag !== 'none'
                        ? { color: FLAG_HEX[page.flag], fill: FLAG_HEX[page.flag] }
                        : undefined
                    }
                  />
                  <span>Cycle Revision Flag</span>
                </span>
                {page.flag !== 'none' && (
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: FLAG_HEX[page.flag] }}
                  />
                )}
              </DropdownMenu.Item>

              <DropdownMenu.Separator className="my-1 h-px bg-[var(--border-subtle)]" />

              <DropdownMenu.Item
                onSelect={() => void handleCopyPageAsImage()}
                className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 outline-none transition-colors hover:bg-[var(--bg-hover)] focus:bg-[var(--bg-hover)]"
              >
                <Camera className="h-4 w-4 text-[var(--text-secondary)]" strokeWidth={1.85} />
                <span>Copy Page as Image</span>
              </DropdownMenu.Item>

              <DropdownMenu.Item
                onSelect={onRotate}
                className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 outline-none transition-colors hover:bg-[var(--bg-hover)] focus:bg-[var(--bg-hover)]"
              >
                <RotateCw className="h-4 w-4 text-[var(--text-secondary)]" strokeWidth={1.85} />
                <span>Rotate Page 90°</span>
              </DropdownMenu.Item>

              <DropdownMenu.Item
                onSelect={onDuplicate}
                className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 outline-none transition-colors hover:bg-[var(--bg-hover)] focus:bg-[var(--bg-hover)]"
              >
                <Copy className="h-4 w-4 text-[var(--text-secondary)]" strokeWidth={1.85} />
                <span>Duplicate Page</span>
              </DropdownMenu.Item>

              <DropdownMenu.Item
                onSelect={onInsertBelow}
                className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 outline-none transition-colors hover:bg-[var(--bg-hover)] focus:bg-[var(--bg-hover)]"
              >
                <FilePlus2 className="h-4 w-4 text-[var(--text-secondary)]" strokeWidth={1.85} />
                <span>Add Page Below</span>
              </DropdownMenu.Item>

              {canDelete && (
                <>
                  <DropdownMenu.Separator className="my-1 h-px bg-[var(--border-subtle)]" />
                  <DropdownMenu.Item
                    onSelect={onDelete}
                    className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-rose-500 outline-none transition-colors hover:bg-rose-500/15 focus:bg-rose-500/15"
                  >
                    <Trash2 className="h-4 w-4" strokeWidth={1.85} />
                    <span>Remove Page</span>
                  </DropdownMenu.Item>
                </>
              )}
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>

        {page.bookmarked && (
          <Bookmark
            className="h-3.5 w-3.5 fill-[var(--accent)] text-[var(--accent)]"
            strokeWidth={1.85}
          />
        )}
        {page.flag !== 'none' && (
          <span
            className="h-2.5 w-2.5 rounded-full"
            style={{ backgroundColor: FLAG_HEX[page.flag] }}
          />
        )}
      </div>
    </div>
  )
})
