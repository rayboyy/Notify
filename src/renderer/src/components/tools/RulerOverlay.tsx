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
  const ruler = useToolStore((s) => s.ruler)
  const setRuler = useToolStore((s) => s.setRuler)
  const toggleRuler = useToolStore((s) => s.toggleRuler)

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
        transform: `translate(-50%, -50%) rotate(${ruler.angleDeg}deg)`
      }}
      onPointerDown={onBodyPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onWheel={onWheel}
      className="pointer-events-auto absolute z-20 flex cursor-grab select-none items-center justify-center rounded-lg border border-[var(--accent)]/60 bg-[var(--bg-glass)] shadow-lg backdrop-blur-md active:cursor-grabbing"
    >
      {/* Top & bottom crisp ruler millimeter/centimeter ticks */}
      <svg className="pointer-events-none absolute inset-0 h-full w-full" preserveAspectRatio="none">
        {Array.from({ length: tickCount + 1 }, (_, i) => {
          const x = i * 8 * zoom
          const major = i % 5 === 0
          const h = major ? 11 : 6
          return (
            <g key={i} stroke="currentColor" className="text-[var(--text-secondary)]" strokeWidth={major ? 1.2 : 0.7}>
              <line x1={x} y1={0} x2={x} y2={h} />
              <line x1={x} y1={pxH - h} x2={x} y2={pxH} />
            </g>
          )
        })}
      </svg>

      {/* Center Angle Readout + Rotate & Close Controls */}
      <div className="relative z-10 flex items-center gap-1.5 rounded-full bg-[var(--bg-surface)]/90 px-2.5 py-0.5 text-[11px] font-mono text-[var(--text-primary)] shadow-xs tabular-nums">
        <span>{ruler.angleDeg.toFixed(1)}°</span>
        <button
          type="button"
          onPointerDown={onRotatePointerDown}
          title="Drag to rotate (or scroll mousewheel)"
          className="cursor-ew-resize rounded p-0.5 text-[var(--accent)] hover:bg-[var(--bg-hover)]"
        >
          <RotateCw className="h-3 w-3" />
        </button>
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={toggleRuler}
          title="Close Ruler"
          className="rounded p-0.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
        >
          <X className="h-3 w-3" />
        </button>
      </div>
    </div>
  )
}
