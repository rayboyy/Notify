import { useEffect, useMemo, useRef, useState } from 'react'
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
  onDragStateChange: (dragging: boolean) => void
  onMoveCommit: (dx: number, dy: number) => void
  onRecolor: (target: 'pen' | 'highlighter' | 'shape', hex: string) => void
  onDuplicate: () => void
  onCopyVector: () => void
  onRecognizeOcr: () => void
  onTransferNextPage: () => void
  onDelete: () => void
  onClear: () => void
}

const QUICK_RECOLOR_SWATCHES = [
  '#18181b',
  '#ef4444',
  '#f59e0b',
  '#10b981',
  '#2563eb',
  '#9333ea',
  '#ffffff'
]

export function LassoOverlay({
  selection,
  strokes,
  shapes,
  zoom,
  isDarkPaper,
  canTransferNext,
  onDragStateChange,
  onMoveCommit,
  onRecolor,
  onDuplicate,
  onCopyVector,
  onRecognizeOcr,
  onTransferNextPage,
  onDelete,
  onClear
}: LassoOverlayProps) {
  const [dragging, setDragging] = useState(false)
  const [recolorMenu, setRecolorMenu] = useState<'pen' | 'highlighter' | 'shape' | null>(null)
  const boxRef = useRef<HTMLDivElement | null>(null)
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const dragStartRef = useRef<{ x: number; y: number; dxPx: number; dyPx: number } | null>(null)

  const selectedStrokes = useMemo(
    () => strokes.filter((s) => selection.strokeIds.includes(s.id)),
    [strokes, selection.strokeIds]
  )
  const selectedShapes = useMemo(
    () => shapes.filter((s) => selection.shapeIds.includes(s.id)),
    [shapes, selection.shapeIds]
  )

  const hasPen = selectedStrokes.some((s) => s.tool !== 'highlighter')
  const hasHighlighter = selectedStrokes.some((s) => s.tool === 'highlighter')
  const hasShapes = selectedShapes.length > 0

  const [minX, minY, maxX, maxY] = selection.bbox
  const padPt = 10
  const boxW = Math.max(24, (maxX - minX) * zoom)
  const boxH = Math.max(24, (maxY - minY) * zoom)

  // Pre-render the selected strokes & shapes onto the internal live preview canvas
  // so moving from point A to point B displays the ACTUAL ink gliding 1:1 with the cursor!
  useEffect(() => {
    const canvas = previewCanvasRef.current
    if (!canvas || !dragging) return
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    const totalW = (maxX - minX + padPt * 2) * zoom
    const totalH = (maxY - minY + padPt * 2) * zoom
    canvas.width = Math.max(1, Math.round(totalW * dpr))
    canvas.height = Math.max(1, Math.round(totalH * dpr))
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.scale(zoom * dpr, zoom * dpr)
    ctx.translate(-(minX - padPt), -(minY - padPt))
    for (const st of selectedStrokes) {
      drawStrokeOnContext(ctx, st, { isDarkPaper })
    }
    for (const sh of selectedShapes) {
      drawShapeOnContext(ctx, sh)
    }
  }, [dragging, isDarkPaper, maxX, maxY, minX, minY, selectedShapes, selectedStrokes, zoom])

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
      ref={boxRef}
      style={{
        left: minX * zoom,
        top: minY * zoom,
        width: boxW,
        height: boxH,
        willChange: dragging ? 'transform' : 'auto'
      }}
      onPointerDown={(e) => {
        e.stopPropagation()
        e.currentTarget.setPointerCapture(e.pointerId)
        dragStartRef.current = { x: e.clientX, y: e.clientY, dxPx: 0, dyPx: 0 }
        setRecolorMenu(null)
        setDragging(true)
        onDragStateChange(true)
      }}
      onPointerMove={(e) => {
        const start = dragStartRef.current
        const el = boxRef.current
        if (!start || !el) return
        e.stopPropagation()
        const dxPx = e.clientX - start.x
        const dyPx = e.clientY - start.y
        start.dxPx = dxPx
        start.dyPx = dyPx
        // Direct GPU transform: zero React re-renders per frame while moving ink!
        el.style.transform = `translate3d(${dxPx}px, ${dyPx}px, 0)`
      }}
      onPointerUp={(e) => {
        const start = dragStartRef.current
        if (!start) return
        e.stopPropagation()
        const finalDx = (e.clientX - start.x) / zoom
        const finalDy = (e.clientY - start.y) / zoom
        dragStartRef.current = null
        if (boxRef.current) {
          boxRef.current.style.transform = ''
        }
        setDragging(false)
        onDragStateChange(false)
        if (Math.hypot(finalDx, finalDy) > 0.5) {
          onMoveCommit(finalDx, finalDy)
        }
      }}
      onPointerCancel={() => {
        if (!dragStartRef.current) return
        dragStartRef.current = null
        if (boxRef.current) boxRef.current.style.transform = ''
        setDragging(false)
        onDragStateChange(false)
      }}
      className={`pointer-events-auto absolute z-25 cursor-move rounded-lg border-2 border-dashed border-[var(--accent)] ${
        dragging ? 'bg-[var(--accent-soft)]/10 shadow-lg' : 'bg-[var(--accent-soft)]/12'
      }`}
    >
      {/* Live Ink & Shapes Ghost Canvas (visible seamlessly while dragging!) */}
      <canvas
        ref={previewCanvasRef}
        style={{
          left: -padPt * zoom,
          top: -padPt * zoom,
          width: (maxX - minX + padPt * 2) * zoom,
          height: (maxY - minY + padPt * 2) * zoom,
          display: dragging ? 'block' : 'none'
        }}
        className="pointer-events-none absolute"
      />

      {/* Floating Material Action Bar above Selection (hidden cleanly mid-drag) */}
      {!dragging && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="notify-material absolute -top-12 left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-xl px-2 py-1.5 text-[12px] whitespace-nowrap"
        >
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
              <Palette className="h-3.5 w-3.5" />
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
              <Palette className="h-3.5 w-3.5" />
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
              <Palette className="h-3.5 w-3.5" />
              Shape
            </button>
          )}

          <span className="mx-0.5 h-4 w-px bg-[var(--border-subtle)]" />

          {hasPen && (
            <button
              type="button"
              onClick={onRecognizeOcr}
              title="Convert Handwriting to Text (Offline OCR)"
              className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--accent)]"
            >
              <ScanText className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => void handleCopyAsImage()}
            title="Copy Selection as PNG Image"
            className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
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
            className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <Copy className="h-3.5 w-3.5" />
          </button>
          {canTransferNext && (
            <button
              type="button"
              onClick={onTransferNextPage}
              title="Transfer Selection to Next Page"
              className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--accent)]"
            >
              <ArrowDownRight className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={onDelete}
            title="Delete Selection (Del)"
            className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-500/15"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onClear}
            title="Deselect"
            className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
          >
            <X className="h-3.5 w-3.5" />
          </button>

          {recolorMenu && (
            <div className="notify-material absolute -top-11 left-0 flex items-center gap-1.5 rounded-xl px-2.5 py-1.5">
              {QUICK_RECOLOR_SWATCHES.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => {
                    onRecolor(recolorMenu, hex)
                    setRecolorMenu(null)
                  }}
                  className="h-5 w-5 rounded-full border border-black/20 transition-transform hover:scale-115"
                  style={{ backgroundColor: hex }}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
