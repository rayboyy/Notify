import { useRef } from 'react'
import type { Shape } from '@shared/schemas'
import type { PenStyleId } from '@renderer/lib/inkEngine'

/* ============================================================================
   1. PRECISION CUSTOM POINTER SLIDER (Zero native <input type="range">!)
   ============================================================================ */

export function PrecisionSlider({
  label,
  valueLabel,
  min,
  max,
  step,
  value,
  onChange,
  accentColor
}: {
  label: string
  valueLabel: string
  min: number
  max: number
  step: number
  value: number
  onChange: (val: number) => void
  accentColor?: string
}) {
  const trackRef = useRef<HTMLDivElement | null>(null)
  const draggingRef = useRef(false)

  const pct = Math.max(0, Math.min(100, ((value - min) / (max - min)) * 100))

  const updateFromClientX = (clientX: number) => {
    const el = trackRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)))
    const raw = min + ratio * (max - min)
    const snapped = Math.round(raw / step) * step
    const clamped = Math.max(min, Math.min(max, Number(snapped.toFixed(3))))
    if (clamped !== value) onChange(clamped)
  }

  return (
    <div className="select-none space-y-2">
      <div className="flex items-center justify-between text-[12px]">
        <span className="font-medium text-[var(--text-secondary)]">{label}</span>
        <span className="font-semibold text-[var(--text-primary)] tabular-nums">{valueLabel}</span>
      </div>

      <div
        ref={trackRef}
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={value}
        onPointerDown={(e) => {
          e.stopPropagation()
          e.currentTarget.setPointerCapture(e.pointerId)
          draggingRef.current = true
          updateFromClientX(e.clientX)
        }}
        onPointerMove={(e) => {
          if (!draggingRef.current) return
          e.stopPropagation()
          updateFromClientX(e.clientX)
        }}
        onPointerUp={() => {
          draggingRef.current = false
        }}
        onPointerCancel={() => {
          draggingRef.current = false
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
            e.preventDefault()
            onChange(Math.min(max, Number((value + step).toFixed(3))))
          } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
            e.preventDefault()
            onChange(Math.max(min, Number((value - step).toFixed(3))))
          }
        }}
        className="group relative flex h-7 w-full cursor-pointer items-center touch-none"
      >
        {/* Background Rail */}
        <div className="relative h-2 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)] ring-1 ring-inset ring-[var(--border-subtle)]">
          <div
            className="absolute inset-y-0 left-0 rounded-full"
            style={{
              width: `${pct}%`,
              backgroundColor: accentColor ?? 'var(--accent)'
            }}
          />
        </div>

        {/* Crisp Tactile Knob */}
        <div
          className="pointer-events-none absolute top-1/2 h-[18px] w-[18px] -translate-x-1/2 -translate-y-1/2 rounded-full border-2 bg-white shadow-[0_2px_6px_rgba(0,0,0,0.35)] transition-transform duration-100 group-hover:scale-110 group-active:scale-95"
          style={{
            left: `${pct}%`,
            borderColor: accentColor ?? 'var(--accent)'
          }}
        />
      </div>
    </div>
  )
}

/* ============================================================================
   2. CLEAN MINIMAL TOGGLE SWITCH
   ============================================================================ */

export function CleanSwitch({
  label,
  checked,
  onChange
}: {
  label: string
  checked: boolean
  onChange: () => void
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={onChange}
      className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl px-2 py-2 text-left transition-colors hover:bg-[var(--bg-hover)]"
    >
      <span className="text-[12.5px] font-medium text-[var(--text-primary)]">{label}</span>
      <span
        className={`relative inline-flex h-[22px] w-[38px] shrink-0 items-center rounded-full p-[2px] transition-colors duration-150 ${
          checked
            ? 'bg-[var(--accent)]'
            : 'bg-[var(--bg-elevated)] ring-1 ring-inset ring-[var(--border-strong)]'
        }`}
      >
        <span
          className={`h-[18px] w-[18px] rounded-full bg-white shadow-sm transition-transform duration-150 ${
            checked ? 'translate-x-[16px]' : 'translate-x-0'
          }`}
        />
      </span>
    </button>
  )
}

/* ============================================================================
   3. MINIMAL PEN NIB GLYPH
   ============================================================================ */

export function PenStyleGlyph({ styleId }: { styleId: PenStyleId }) {
  const common = {
    viewBox: '0 0 36 14',
    className: 'h-3.5 w-9',
    fill: 'none'
  }
  switch (styleId) {
    case 'ballpoint':
      return (
        <svg {...common}>
          <path d="M3 9 C11 3, 25 11, 33 5" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
        </svg>
      )
    case 'fountain':
      return (
        <svg {...common}>
          <path d="M3 10 C11 2, 23 12, 33 4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
          <path d="M10 6 C15 4, 21 9, 26 7" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" />
        </svg>
      )
    case 'brush':
      return (
        <svg {...common}>
          <path d="M3 10 C11 2, 24 12, 33 4" stroke="currentColor" strokeWidth="4.2" strokeLinecap="round" />
        </svg>
      )
    case 'pencil':
      return (
        <svg {...common}>
          <path d="M3 9 C11 4, 25 10, 33 5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeOpacity="0.65" />
        </svg>
      )
    case 'technical':
      return (
        <svg {...common}>
          <line x1="3" y1="7" x2="33" y2="7" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      )
    case 'calligraphy':
      return (
        <svg {...common}>
          <path d="M4 11 L13 3 L23 11 L32 3" stroke="currentColor" strokeWidth="2.8" strokeLinecap="square" strokeLinejoin="bevel" />
        </svg>
      )
  }
}

/* ============================================================================
   4. CRISP VECTOR SVG GLYPHS FOR ALL 16 GEOMETRIC SHAPES
   ============================================================================ */

export function ShapeIconSvg({ shapeType }: { shapeType: Shape['shapeType'] }) {
  const props = {
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.85,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    className: 'h-5 w-5'
  }

  switch (shapeType) {
    case 'line':
      return <svg {...props}><line x1="4" y1="20" x2="20" y2="4" /></svg>
    case 'arrow':
      return <svg {...props}><line x1="5" y1="19" x2="19" y2="5" /><polyline points="11 5 19 5 19 13" /></svg>
    case 'double-arrow':
      return <svg {...props}><line x1="5" y1="12" x2="19" y2="12" /><polyline points="9 8 5 12 9 16" /><polyline points="15 8 19 12 15 16" /></svg>
    case 'curved-arrow':
      return <svg {...props}><path d="M5 17 C 6 8, 13 6, 19 9" /><polyline points="15 5 19 9 14 12" /></svg>
    case 'rect':
      return <svg {...props}><rect x="4" y="6" width="16" height="12" /></svg>
    case 'rounded-rect':
      return <svg {...props}><rect x="4" y="6" width="16" height="12" rx="3.5" /></svg>
    case 'ellipse':
      return <svg {...props}><ellipse cx="12" cy="12" rx="8" ry="6.5" /></svg>
    case 'triangle-eq':
      return <svg {...props}><polygon points="12 4.5 20 18.5 4 18.5" /></svg>
    case 'triangle-right':
      return <svg {...props}><polygon points="5 5 5 19 19 19" /></svg>
    case 'diamond':
      return <svg {...props}><polygon points="12 4 20 12 12 20 4 12" /></svg>
    case 'pentagon':
      return <svg {...props}><polygon points="12 3.5 20 9.5 17 19 7 19 4 9.5" /></svg>
    case 'hexagon':
      return <svg {...props}><polygon points="12 3.5 19.5 7.75 19.5 16.25 12 20.5 4.5 16.25 4.5 7.75" /></svg>
    case 'octagon':
      return <svg {...props}><polygon points="8.5 3.5 15.5 3.5 20.5 8.5 20.5 15.5 15.5 20.5 8.5 20.5 3.5 15.5 3.5 8.5" /></svg>
    case 'star':
      return <svg {...props}><polygon points="12 3.5 14.6 8.8 20.5 9.6 16.2 13.8 17.2 19.6 12 16.8 6.8 19.6 7.8 13.8 3.5 9.6 9.4 8.8" /></svg>
    case 'callout':
      return <svg {...props}><path d="M4 6.5 A2.5 2.5 0 0 1 6.5 4 H17.5 A2.5 2.5 0 0 1 20 6.5 V13.5 A2.5 2.5 0 0 1 17.5 16 H10 L6 19.5 V16 H6.5 A2.5 2.5 0 0 1 4 13.5 Z" /></svg>
    case 'axes-2d':
      return <svg {...props}><line x1="12" y1="3.5" x2="12" y2="20.5" /><line x1="3.5" y1="12" x2="20.5" y2="12" /><polyline points="9.5 6 12 3.5 14.5 6" /><polyline points="18 9.5 20.5 12 18 14.5" /></svg>
    default:
      return <svg {...props}><circle cx="12" cy="12" r="7" /></svg>
  }
}
