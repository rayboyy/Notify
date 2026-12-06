import { useRef, useState } from 'react'
import { ArrowDownRight, Camera, Copy, Palette, ScanText, Trash2, X } from 'lucide-react'
import { toast } from 'sonner'
import type { Shape, Stroke } from '@shared/schemas'
import { drawStrokeOnContext } from '@renderer/lib/inkEngine'
import { drawShapeOnContext } from '@renderer/lib/shapeEngine'

export interface LassoSelection {
  strokeIds: string[]
  shapeIds: string[]
  bbox: [number, number, number, number] // [minX, minY, maxX, maxY] in canonical page pts
}

interface LassoOverlayProps {
  selection: LassoSelection
  strokes: Stroke[]
  shapes: Shape[]
  zoom: number
  isDarkPaper: boolean
  canTransferNext: boolean
  onMoveCommit: (dx: number, dy: number) => void
  onRecolor: (target: 'pen' | 'highlighter' | 'shape', hex: string) => void
  onDuplicate: () => void
  onCopyVector: () => void
  onRecognizeOcr: () => void
  onTransferNextPage: () => void
  onDelete: () => void
  onClear: () => void
}

const QUICK_RECOLOR_SWATCHES = ['#18181b', '#ef4444', '#f59e0b', '#10b981', '#3b82f6', '#a855f7', '#f4f4f6']

export function LassoOverlay({
  selection,
  strokes,
  shapes,
  zoom,
  isDarkPaper,
  canTransferNext,
  onMoveCommit,
  onRecolor,
  onDuplicate,
  onCopyVector,
  onRecognizeOcr,
  onTransferNextPage,
  onDelete,
  onClear
}: LassoOverlayProps) {
  const [dragOffset, setDragOffset] = useState<{ dx: number; dy: number }>({ dx: 0, dy: 0 })
  const [recolorMenu, setRecolorMenu] = useState<'pen' | 'highlighter' | 'shape' | null>(null)
  const dragStartRef = useRef<{ x: number; y: number } | null>(null)

  const selectedStrokes = strokes.filter((s) => selection.strokeIds.includes(s.id))
  const selectedShapes = shapes.filter((s) => selection.shapeIds.includes(s.id))

  const hasPen = selectedStrokes.some((s) => s.tool !== 'highlighter')
  const hasHighlighter = selectedStrokes.some((s) => s.tool === 'highlighter')
  const hasShapes = selectedShapes.length > 0

  const [minX, minY, maxX, maxY] = selection.bbox
  const boxLeft = (minX + dragOffset.dx) * zoom
  const boxTop = (minY + dragOffset.dy) * zoom
  const boxW = Math.max(24, (maxX - minX) * zoom)
  const boxH = Math.max(24, (maxY - minY) * zoom)

  const handleCopyAsImage = async () => {
    try {
      const pad = 12
      const w = Math.max(24, Math.ceil(maxX - minX + pad * 2))
      const h = Math.max(24, Math.ceil(maxY - minY + pad * 2))
      const dpr = 2
      const canvas = document.createElement('canvas')
      canvas.width = w * dpr
      canvas.height = h * dpr
      const ctx = canvas.getContext('2d')
      if (!ctx) return

      ctx.scale(dpr, dpr)
      ctx.translate(-minX + pad, -minY + pad)
      for (const st of selectedStrokes) {
        drawStrokeOnContext(ctx, st, { isDarkPaper })
      }
      for (const sh of selectedShapes) {
        drawShapeOnContext(ctx, sh)
      }

      const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/png'))
      if (!blob) throw new Error('PNG encode failed')
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
      toast.success('Copied selection as PNG image')
    } catch {
      toast.error('Could not copy selection image to clipboard')
    }
  }

  return (
    <div
      style={{
        left: boxLeft,
        top: boxTop,
        width: boxW,
        height: boxH
      }}
      onPointerDown={(e) => {
        e.stopPropagation()
        e.currentTarget.setPointerCapture(e.pointerId)
        dragStartRef.current = { x: e.clientX, y: e.clientY }
      }}
      onPointerMove={(e) => {
        if (!dragStartRef.current) return
        e.stopPropagation()
        setDragOffset({
          dx: (e.clientX - dragStartRef.current.x) / zoom,
          dy: (e.clientY - dragStartRef.current.y) / zoom
        })
      }}
      onPointerUp={(e) => {
        if (!dragStartRef.current) return
        e.stopPropagation()
        const finalDx = (e.clientX - dragStartRef.current.x) / zoom
        const finalDy = (e.clientY - dragStartRef.current.y) / zoom
        dragStartRef.current = null
        setDragOffset({ dx: 0, dy: 0 })
        if (Math.hypot(finalDx, finalDy) > 1.5) {
          onMoveCommit(finalDx, finalDy)
        }
      }}
      className="pointer-events-auto absolute z-25 cursor-move rounded-lg border-2 border-dashed border-[var(--accent)] bg-[var(--accent-soft)]/15"
    >
      {/* Floating Mini Action Bar above Selection */}
      <div
        onPointerDown={(e) => e.stopPropagation()}
        className="notify-glass absolute -top-11 left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-xl px-2 py-1 text-[11px] whitespace-nowrap"
      >
        {/* Per-Element-Type Global Recolor Buttons (Noteastic 6 Power Features!) */}
        {hasPen && (
          <button
            type="button"
            onClick={() => setRecolorMenu(recolorMenu === 'pen' ? null : 'pen')}
            title="Recolor selected pen strokes"
            className={`flex items-center gap-1 rounded-lg px-2 py-1 font-medium transition-colors ${
              recolorMenu === 'pen'
                ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Palette className="h-3 w-3" />
            Pen
          </button>
        )}
        {hasHighlighter && (
          <button
            type="button"
            onClick={() => setRecolorMenu(recolorMenu === 'highlighter' ? null : 'highlighter')}
            title="Recolor selected highlighters"
            className={`flex items-center gap-1 rounded-lg px-2 py-1 font-medium transition-colors ${
              recolorMenu === 'highlighter'
                ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Palette className="h-3 w-3" />
            HL
          </button>
        )}
        {hasShapes && (
          <button
            type="button"
            onClick={() => setRecolorMenu(recolorMenu === 'shape' ? null : 'shape')}
            title="Recolor selected shapes"
            className={`flex items-center gap-1 rounded-lg px-2 py-1 font-medium transition-colors ${
              recolorMenu === 'shape'
                ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Palette className="h-3 w-3" />
            Shape
          </button>
        )}

        <span className="mx-0.5 h-3.5 w-px bg-[var(--border-subtle)]" />

        {hasPen && (
          <button
            type="button"
            onClick={onRecognizeOcr}
            title="Convert Handwriting to Text (Offline OCR)"
            className="rounded-lg p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--accent)]"
          >
            <ScanText className="h-3.5 w-3.5" />
          </button>
        )}
        <button
          type="button"
          onClick={() => void handleCopyAsImage()}
          title="Copy Selection as PNG Image"
          className="rounded-lg p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
        >
          <Camera className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => {
            onCopyVector()
            onDuplicate()
          }}
          title="Duplicate Selection (Ctrl+D)"
          className="rounded-lg p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
        >
          <Copy className="h-3.5 w-3.5" />
        </button>
        {canTransferNext && (
          <button
            type="button"
            onClick={onTransferNextPage}
            title="Transfer Selection to Next Page"
            className="rounded-lg p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--accent)]"
          >
            <ArrowDownRight className="h-3.5 w-3.5" />
          </button>
        )}
        <button
          type="button"
          onClick={onDelete}
          title="Delete Selection (Del)"
          className="rounded-lg p-1 text-rose-400 hover:bg-rose-500/15"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={onClear}
          title="Deselect"
          className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
        >
          <X className="h-3.5 w-3.5" />
        </button>

        {/* Per-Type Recolor Swatch Strip */}
        {recolorMenu && (
          <div className="notify-glass absolute -top-10 left-0 flex items-center gap-1.5 rounded-xl px-2.5 py-1.5">
            {QUICK_RECOLOR_SWATCHES.map((hex) => (
              <button
                key={hex}
                type="button"
                onClick={() => {
                  onRecolor(recolorMenu, hex)
                  setRecolorMenu(null)
                }}
                className="h-4.5 w-4.5 rounded-full border border-white/25 transition-transform hover:scale-115"
                style={{ backgroundColor: hex }}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
