import { useRef } from 'react'
import { Circle, RotateCw, X } from 'lucide-react'
import { useToolStore } from '@renderer/stores/toolStore'

interface ProtractorOverlayProps {
  zoom: number
}

export function ProtractorOverlay({ zoom }: ProtractorOverlayProps) {
  const activeTool = useToolStore((s) => s.activeTool)
  const protractor = useToolStore((s) => s.protractor)
  const setProtractor = useToolStore((s) => s.setProtractor)
  const toggleProtractor = useToolStore((s) => s.toggleProtractor)
  const isSelectMode = activeTool === 'lasso'

  const dragRef = useRef<{
    mode: 'move' | 'rotate' | 'resize'
    startX: number
    startY: number
    origX: number
    origY: number
    origAngle: number
    origRadius: number
  } | null>(null)

  if (!protractor.visible) return null

  const rPx = protractor.radius * zoom
  const size = rPx * 2

  const startDrag = (mode: 'move' | 'rotate' | 'resize') => (e: React.PointerEvent) => {
    if (!isSelectMode) return
    e.preventDefault()
    e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId)
    dragRef.current = {
      mode,
      startX: e.clientX,
      startY: e.clientY,
      origX: protractor.x,
      origY: protractor.y,
      origAngle: protractor.angleDeg,
      origRadius: protractor.radius
    }
  }

  const onPointerMove = (e: React.PointerEvent) => {
    const drag = dragRef.current
    if (!drag) return
    e.stopPropagation()
    if (drag.mode === 'move') {
      setProtractor({
        x: drag.origX + (e.clientX - drag.startX) / zoom,
        y: drag.origY + (e.clientY - drag.startY) / zoom
      })
    } else if (drag.mode === 'rotate') {
      const delta = (e.clientX - drag.startX + (e.clientY - drag.startY)) * 0.45
      setProtractor({ angleDeg: Math.round(((drag.origAngle + delta) % 360 + 360) % 360) })
    } else if (drag.mode === 'resize') {
      const delta = (e.clientX - drag.startX) / zoom
      setProtractor({ radius: Math.max(70, Math.min(260, Math.round(drag.origRadius + delta))) })
    }
  }

  const onPointerUp = (e: React.PointerEvent) => {
    if (!dragRef.current) return
    e.stopPropagation()
    dragRef.current = null
  }

  const maxDeg = protractor.fullCircle ? 360 : 180

  return (
    <div
      style={{
        left: protractor.x * zoom,
        top: protractor.y * zoom,
        width: size,
        height: size,
        transform: `translate(-50%, -50%) rotate(${protractor.angleDeg}deg)`,
        touchAction: isSelectMode ? 'none' : undefined
      }}
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={isSelectMode ? startDrag('move') : undefined}
      onPointerMove={isSelectMode ? onPointerMove : undefined}
      onPointerUp={isSelectMode ? onPointerUp : undefined}
      className="pointer-events-none absolute z-20 select-none"
    >
      <svg viewBox={`0 0 ${size} ${size}`} className="h-full w-full overflow-visible">
        {/* Semicircle or Full Circle High-Contrast Protractor Body */}
        {protractor.fullCircle ? (
          <circle
            cx={rPx}
            cy={rPx}
            r={rPx}
            className={`fill-[var(--bg-surface)] stroke-[var(--accent)] ${
              isSelectMode
                ? 'pointer-events-auto cursor-grab active:cursor-grabbing'
                : 'pointer-events-none'
            }`}
            fillOpacity={isSelectMode ? 0.86 : 0.78}
            strokeWidth={2.2}
          />
        ) : (
          <path
            d={`M 0 ${rPx} A ${rPx} ${rPx} 0 0 1 ${size} ${rPx} Z`}
            className={`fill-[var(--bg-surface)] stroke-[var(--accent)] ${
              isSelectMode
                ? 'pointer-events-auto cursor-grab active:cursor-grabbing'
                : 'pointer-events-none'
            }`}
            fillOpacity={isSelectMode ? 0.88 : 0.78}
            strokeWidth={2.2}
          />
        )}

        {/* Degree Ticks (every 5° / 15° / 30°) */}
        {Array.from({ length: maxDeg / 5 + 1 }, (_, i) => {
          const deg = i * 5
          if (protractor.fullCircle && deg === 360) return null
          const rad = (-deg * Math.PI) / 180
          const major = deg % 30 === 0
          const mid = deg % 15 === 0
          const inner = rPx - (major ? 18 : mid ? 12 : 7)
          const x1 = rPx + Math.cos(rad) * inner
          const y1 = rPx + Math.sin(rad) * inner
          const x2 = rPx + Math.cos(rad) * rPx
          const y2 = rPx + Math.sin(rad) * rPx
          return (
            <g key={deg}>
              <line
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke="currentColor"
                className="text-[var(--text-primary)]"
                strokeWidth={major ? 1.8 : 0.95}
              />
              {major && (
                <text
                  x={rPx + Math.cos(rad) * (rPx - (!protractor.fullCircle && (deg === 0 || deg === 180) ? 38 : 34))}
                  y={
                    !protractor.fullCircle && (deg === 0 || deg === 180)
                      ? rPx - 13
                      : rPx + Math.sin(rad) * (rPx - 34)
                  }
                  textAnchor="middle"
                  dominantBaseline="central"
                  className="fill-[var(--text-primary)] text-[13px] font-bold tabular-nums"
                >
                  {deg}°
                </text>
              )}
            </g>
          )
        })}

        {/* Center Crosshair */}
        <line
          x1={rPx - 8}
          y1={rPx}
          x2={rPx + 8}
          y2={rPx}
          stroke="var(--accent)"
          strokeWidth={1.4}
        />
        <line
          x1={rPx}
          y1={rPx - 8}
          x2={rPx}
          y2={rPx + 8}
          stroke="var(--accent)"
          strokeWidth={1.4}
        />
      </svg>

      {/* Center Control Pill & Resize Handle — ONLY visible in Select/Lasso mode */}
      {isSelectMode && (
        <>
          <div
            onPointerDown={(e) => e.stopPropagation()}
            style={{ left: rPx, top: rPx - 28, transform: 'translate(-50%, -50%)' }}
            className="pointer-events-auto absolute flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3 py-1 text-[12px] font-bold text-[var(--text-primary)] shadow-md tabular-nums"
          >
            <button
              type="button"
              onClick={() => setProtractor({ fullCircle: !protractor.fullCircle })}
              title="Toggle 180° / 360° Protractor"
              className="flex h-7 cursor-pointer items-center gap-1 rounded px-2 hover:bg-[var(--bg-hover)]"
            >
              <Circle className="h-3.5 w-3.5 text-[var(--accent)]" />
              {protractor.fullCircle ? '360°' : '180°'}
            </button>
            <button
              type="button"
              onPointerDown={startDrag('rotate')}
              title="Drag to rotate baseline"
              className="flex h-7 w-7 cursor-ew-resize items-center justify-center rounded text-[var(--accent)] hover:bg-[var(--bg-hover)]"
            >
              <RotateCw className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={toggleProtractor}
              title="Close Protractor"
              className="flex h-7 w-7 cursor-pointer items-center justify-center rounded text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Stylus-Friendly Right Rim Resize Handle */}
          <button
            type="button"
            onPointerDown={startDrag('resize')}
            title="Drag to resize Protractor radius"
            style={{ left: size, top: rPx, transform: 'translate(-50%, -50%)', touchAction: 'none' }}
            className="pointer-events-auto absolute flex h-8 w-8 cursor-ew-resize items-center justify-center"
          >
            <span className="h-4 w-4 rounded-full border-2 border-white bg-[var(--accent)] shadow-md" />
          </button>
        </>
      )}
    </div>
  )
}
