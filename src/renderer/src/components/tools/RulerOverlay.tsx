import { useRef } from 'react'
import { RotateCw, X } from 'lucide-react'
import { useToolStore } from '@renderer/stores/toolStore'

interface RulerOverlayProps {
  zoom: number
}

function snapAngle(deg: number): number {
  const norm = ((deg % 360) + 360) % 360
  const snapTargets = [0, 15, 30, 45, 60, 75, 90, 120, 135, 150, 180, 225, 270, 315, 360]
  for (const t of snapTargets) {
    if (Math.abs(norm - t) <= 2.5) return t === 360 ? 0 : t
  }
  return Math.round(norm * 10) / 10
}

export function RulerOverlay({ zoom }: RulerOverlayProps) {
  const activeTool = useToolStore((s) => s.activeTool)
  const ruler = useToolStore((s) => s.ruler)
  const setRuler = useToolStore((s) => s.setRuler)
  const toggleRuler = useToolStore((s) => s.toggleRuler)
  const isSelectMode = activeTool === 'lasso'

  const dragRef = useRef<{
    mode: 'move' | 'rotate'
    startX: number
    startY: number
    origX: number
    origY: number
    origAngle: number
  } | null>(null)

  if (!ruler.visible) return null

  const pxW = ruler.length * zoom
  const pxH = ruler.thickness * zoom
  const tickCount = Math.floor(ruler.length / 8)

  const onBodyPointerDown = (e: React.PointerEvent) => {
    if (!isSelectMode) return
    e.preventDefault()
    e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId)
    dragRef.current = {
      mode: 'move',
      startX: e.clientX,
      startY: e.clientY,
      origX: ruler.x,
      origY: ruler.y,
      origAngle: ruler.angleDeg
    }
  }

  const onRotatePointerDown = (e: React.PointerEvent) => {
    if (!isSelectMode) return
    e.preventDefault()
    e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId)
    dragRef.current = {
      mode: 'rotate',
      startX: e.clientX,
      startY: e.clientY,
      origX: ruler.x,
      origY: ruler.y,
      origAngle: ruler.angleDeg
    }
  }

  const onPointerMove = (e: React.PointerEvent) => {
    const drag = dragRef.current
    if (!drag) return
    e.stopPropagation()

    if (drag.mode === 'move') {
      setRuler({
        x: drag.origX + (e.clientX - drag.startX) / zoom,
        y: drag.origY + (e.clientY - drag.startY) / zoom
      })
    } else {
      const deltaDeg = (e.clientX - drag.startX + (e.clientY - drag.startY)) * 0.45
      setRuler({ angleDeg: snapAngle(drag.origAngle + deltaDeg) })
    }
  }

  const onPointerUp = (e: React.PointerEvent) => {
    if (!dragRef.current) return
    e.stopPropagation()
    dragRef.current = null
  }

  const onWheel = (e: React.WheelEvent) => {
    e.stopPropagation()
    const step = e.shiftKey ? 15 : 3
    const next = ruler.angleDeg + (e.deltaY > 0 ? step : -step)
    setRuler({ angleDeg: snapAngle(next) })
  }

  return (
    <div
      style={{
        left: ruler.x * zoom,
        top: ruler.y * zoom,
        width: pxW,
        height: pxH,
        transform: `translate(-50%, -50%) rotate(${ruler.angleDeg}deg)`,
        touchAction: isSelectMode ? 'none' : undefined
      }}
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={isSelectMode ? onBodyPointerDown : undefined}
      onPointerMove={isSelectMode ? onPointerMove : undefined}
      onPointerUp={isSelectMode ? onPointerUp : undefined}
      onWheel={isSelectMode ? onWheel : undefined}
      className={`absolute z-20 flex select-none items-center justify-center rounded-xl border-2 bg-[var(--bg-surface)]/92 shadow-xl ${
        isSelectMode
          ? 'pointer-events-auto cursor-grab border-[var(--accent)] active:cursor-grabbing'
          : 'pointer-events-none border-[var(--accent)]/60 opacity-90'
      }`}
    >
      {/* Top & bottom crisp ruler millimeter/centimeter ticks + bold readable numbers */}
      <svg className="pointer-events-none absolute inset-0 h-full w-full" preserveAspectRatio="none">
        {Array.from({ length: tickCount + 1 }, (_, i) => {
          const x = i * 8 * zoom
          const major = i % 5 === 0
          const h = major ? Math.max(14, 15 * zoom) : Math.max(8, 8 * zoom)
          const cmNum = i / 5
          return (
            <g key={i} stroke="currentColor" className="text-[var(--text-primary)]" strokeWidth={major ? 1.6 : 0.9}>
              <line x1={x} y1={0} x2={x} y2={h} />
              <line x1={x} y1={pxH - h} x2={x} y2={pxH} />
              {major && i > 0 && i < tickCount && (
                <text
                  x={x}
                  y={h + 13}
                  textAnchor="middle"
                  stroke="none"
                  className="fill-[var(--text-primary)] text-[12px] font-bold tabular-nums"
                >
                  {cmNum}
                </text>
              )}
            </g>
          )
        })}
      </svg>

      {/* Center Angle Readout + Rotate & Close Controls (Controls only appear in Select/Lasso mode) */}
      <div className="relative z-10 flex items-center gap-2 rounded-full border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3.5 py-1 text-[13px] font-bold text-[var(--text-primary)] shadow-md tabular-nums">
        <span>{ruler.angleDeg.toFixed(1)}°</span>
        {isSelectMode && (
          <>
            <button
              type="button"
              onPointerDown={onRotatePointerDown}
              title="Drag to rotate (or scroll mousewheel)"
              className="flex h-7 w-7 cursor-ew-resize items-center justify-center rounded-md text-[var(--accent)] hover:bg-[var(--bg-hover)]"
            >
              <RotateCw className="h-4 w-4" />
            </button>
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={toggleRuler}
              title="Close Ruler"
              className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              <X className="h-4 w-4" />
            </button>
          </>
        )}
      </div>
    </div>
  )
}
