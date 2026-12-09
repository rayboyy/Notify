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
  accentColor,
  compact = false
}: {
  label: string
  valueLabel?: string
  min: number
  max: number
  step: number
  value: number
  onChange: (val: number) => void
  accentColor?: string
  compact?: boolean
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
    <div className={compact ? 'select-none' : 'select-none space-y-2'}>
      {!compact && (
        <div className="flex items-center justify-between text-[12px]">
          <span className="font-medium text-[var(--text-secondary)]">{label}</span>
          <span className="font-semibold text-[var(--text-primary)] tabular-nums">{valueLabel}</span>
        </div>
      )}

      <div
        ref={trackRef}
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={value}
        onContextMenu={(e) => e.preventDefault()}
        onPointerDown={(e) => {
          e.preventDefault()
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
        className={`group relative flex w-full cursor-pointer items-center touch-none ${
          compact ? 'h-6' : 'h-7'
        }`}
      >
        {/* Background Rail */}
        <div
          className={`relative w-full overflow-hidden rounded-full bg-[var(--bg-elevated)] ring-1 ring-inset ring-[var(--border-subtle)] ${
            compact ? 'h-[5px]' : 'h-2'
          }`}
        >
          <div
            className="absolute inset-y-0 left-0 rounded-full"
            style={{
              width: `${pct}%`,
              backgroundColor: accentColor ?? 'var(--accent)'
            }}
          />
        </div>

        {/* Crisp Tactile Knob */}
        {compact ? (
          <div
            className="pointer-events-none absolute top-1/2 flex h-[18px] w-[18px] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-[var(--bg-elevated)] shadow-[0_2px_6px_rgba(0,0,0,0.35)] ring-1 ring-[var(--border-strong)] transition-transform duration-100 group-hover:scale-110 group-active:scale-95"
            style={{ left: `${pct}%` }}
          >
            <span
              className="h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: accentColor ?? 'var(--accent)' }}
            />
          </div>
        ) : (
          <div
            className="pointer-events-none absolute top-1/2 h-[18px] w-[18px] -translate-x-1/2 -translate-y-1/2 rounded-full border-2 bg-white shadow-[0_2px_6px_rgba(0,0,0,0.35)] transition-transform duration-100 group-hover:scale-110 group-active:scale-95"
            style={{
              left: `${pct}%`,
              borderColor: accentColor ?? 'var(--accent)'
            }}
          />
        )}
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
   3. BESPOKE PHYSICAL PEN NIB ILLUSTRATIONS (Apple PencilKit / GoodNotes Style)
   ============================================================================ */

export function PenStyleGlyph({ styleId }: { styleId: PenStyleId }) {
  const props = {
    viewBox: '0 0 24 24',
    className: 'h-6 w-6',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.7,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const
  }

  switch (styleId) {
    case 'ballpoint':
      return (
        <svg {...props}>
          {/* Sleek retractable ballpoint cone + precision roller tip */}
          <path d="M8.5 21 L8.5 13 L11.1 5.2 C11.4 4.3 12.6 4.3 12.9 5.2 L15.5 13 L15.5 21" />
          <line x1="8.5" y1="13" x2="15.5" y2="13" />
          <line x1="10.2" y1="8.2" x2="13.8" y2="8.2" strokeWidth={1.3} />
          <circle cx="12" cy="3.6" r="0.9" fill="currentColor" stroke="none" />
        </svg>
      )
    case 'fountain':
      return (
        <svg {...props}>
          {/* Iconic split-tine fountain pen nib with breather hole */}
          <path d="M9 21 L9 17.5 L15 17.5 L15 21" />
          <path d="M9.5 17.5 L7.2 11.8 L12 3.2 L16.8 11.8 L14.5 17.5" />
          <line x1="12" y1="3.4" x2="12" y2="11.2" strokeWidth={1.4} />
          <circle cx="12" cy="12.2" r="1.35" fill="currentColor" stroke="none" />
        </svg>
      )
    case 'brush':
      return (
        <svg {...props}>
          {/* Expressive tapered sable brush bristle + metal ferrule */}
          <path d="M8.5 21 L8.5 14.5 L15.5 14.5 L15.5 21" />
          <line x1="8.5" y1="17.5" x2="15.5" y2="17.5" strokeWidth={1.3} />
          <path
            d="M9.2 14.5 C8.2 10.6 9.8 6.8 12.4 3.2 C14.9 6.6 15.8 10.6 14.8 14.5 Z"
            fill="currentColor"
            fillOpacity={0.18}
          />
        </svg>
      )
    case 'pencil':
      return (
        <svg {...props}>
          {/* Sharpened wooden hexagonal pencil with graphite point */}
          <path d="M8 21 L8 11.5 L12 3.4 L16 11.5 L16 21" />
          <path d="M8 11.8 Q10 13 12 11.8 Q14 13 16 11.8" strokeWidth={1.3} />
          <path d="M10.4 6.6 L12 3.4 L13.6 6.6 Z" fill="currentColor" stroke="none" />
          <line x1="12" y1="12.5" x2="12" y2="21" strokeWidth={1.2} strokeOpacity={0.45} />
        </svg>
      )
    case 'technical':
      return (
        <svg {...props}>
          {/* Precision stepped tubular drafting needle nib (Micron / Rotring) */}
          <path d="M8.5 21 L8.5 14.5 L15.5 14.5 L15.5 21" />
          <path d="M10.1 14.5 L10.1 9.5 L13.9 9.5 L13.9 14.5" />
          <line x1="12" y1="9.5" x2="12" y2="3.5" strokeWidth={2.1} />
          <line x1="8.5" y1="17.8" x2="15.5" y2="17.8" strokeWidth={1.3} />
        </svg>
      )
    case 'calligraphy':
      return (
        <svg {...props}>
          {/* Angled flat-chisel calligraphy nib */}
          <path d="M8.5 21 L8.5 15.5 L15.5 15.5 L15.5 21" />
          <path
            d="M9.2 15.5 L8.6 7.4 L15.4 4.2 L14.8 15.5 Z"
            fill="currentColor"
            fillOpacity={0.16}
          />
          <line x1="8.6" y1="7.4" x2="15.4" y2="4.2" strokeWidth={2.3} />
          <line x1="12" y1="6.1" x2="12" y2="11.5" strokeWidth={1.3} />
        </svg>
      )
  }
}

/* ============================================================================
   4. CRISP VECTOR SVG GLYPHS FOR ALL 16 GEOMETRIC SHAPES
   ============================================================================ */

export function ShapeIconSvg({
  shapeType,
  dash = 'solid',
  filled = false,
  fillOpacity = 0.22,
  className = 'h-5 w-5'
}: {
  shapeType: Shape['shapeType']
  dash?: 'solid' | 'dashed' | 'dotted'
  filled?: boolean
  fillOpacity?: number
  className?: string
}) {
  const dashArray =
    dash === 'dashed' ? '3.1 2.2' : dash === 'dotted' ? '0.9 2.4' : undefined
  const isClosed =
    shapeType !== 'line' &&
    shapeType !== 'arrow' &&
    shapeType !== 'double-arrow' &&
    shapeType !== 'curved-arrow' &&
    shapeType !== 'axes-2d'
  const showFill = filled && isClosed && fillOpacity > 0

  const props = {
    viewBox: '0 0 24 24',
    fill: showFill ? 'currentColor' : 'none',
    fillOpacity: showFill ? Math.min(0.65, Math.max(0.12, fillOpacity * 0.65)) : undefined,
    stroke: 'currentColor',
    strokeWidth: 1.8,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    strokeDasharray: dashArray,
    className
  }

  switch (shapeType) {
    case 'line':
      return <svg {...props}><line x1="4.5" y1="19.5" x2="19.5" y2="4.5" /></svg>
    case 'arrow':
      return <svg {...props}><line x1="5" y1="19" x2="19" y2="5" /><polyline points="11 5 19 5 19 13" strokeDasharray="none" /></svg>
    case 'double-arrow':
      return <svg {...props}><line x1="5" y1="12" x2="19" y2="12" /><polyline points="9 8 5 12 9 16" strokeDasharray="none" /><polyline points="15 8 19 12 15 16" strokeDasharray="none" /></svg>
    case 'curved-arrow':
      return <svg {...props}><path d="M5 17 C 6 8, 13 6, 19 9" /><polyline points="15 5 19 9 14 12" strokeDasharray="none" /></svg>
    case 'rect':
      return <svg {...props}><rect x="4.5" y="5.5" width="15" height="13" /></svg>
    case 'rounded-rect':
      return <svg {...props}><rect x="4.5" y="5.5" width="15" height="13" rx="3.5" /></svg>
    case 'ellipse':
      return <svg {...props}><circle cx="12" cy="12" r="7.5" /></svg>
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
      return <svg {...props}><line x1="12" y1="3.5" x2="12" y2="20.5" /><line x1="3.5" y1="12" x2="20.5" y2="12" /><polyline points="9.5 6 12 3.5 14.5 6" strokeDasharray="none" /><polyline points="18 9.5 20.5 12 18 14.5" strokeDasharray="none" /></svg>
    default:
      return <svg {...props}><circle cx="12" cy="12" r="7" /></svg>
  }
}

/* ============================================================================
   5. BESPOKE STUDIO TOOLBAR ICONS (Lasso, Laser Pointer, Pan Hand)
   ============================================================================ */

export function LassoToolIcon({
  mode = 'freehand',
  className = 'h-[19px] w-[19px]',
  strokeWidth = 1.8
}: {
  mode?: 'freehand' | 'rect'
  className?: string
  strokeWidth?: number
}) {
  if (mode === 'rect') {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        className={className}
      >
        <path d="M7.5 4.5 H5.75 A1.75 1.75 0 0 0 4 6.25 V7.5" />
        <path d="M16.5 4.5 H18.25 A1.75 1.75 0 0 1 20 6.25 V7.5" />
        <path d="M4 16.5 V18.25 A1.75 1.75 0 0 0 5.75 20 H7.5" />
        <line x1="10.75" y1="4.5" x2="13.25" y2="4.5" />
        <line x1="4" y1="10.75" x2="4" y2="13.25" />
        <line x1="20" y1="10.75" x2="20" y2="12.5" />
        <line x1="10.75" y1="20" x2="12.5" y2="20" />
        {/* Sleek selection cursor at bottom-right */}
        <path d="M14.5 14.2 L20.2 16.3 L17.6 17.5 L16.4 20.1 Z" fill="currentColor" strokeWidth={1.3} />
      </svg>
    )
  }

  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      {/* Crisp dashed organic selection lasso loop */}
      <path
        d="M11.6 4.2 C16.3 4.2 19.6 7.1 19.6 11.1 C19.6 11.7 19.5 12.2 19.4 12.7 M12.2 18.8 C7.4 18.9 4.2 16.1 4.2 12.1 C4.2 7.8 7.3 4.2 11.6 4.2"
        strokeDasharray="3.2 2.8"
      />
      {/* Crisp minimalist pointer arrow at bottom-right */}
      <path d="M14.2 13.8 L20.2 16.1 L17.4 17.3 L16.2 20.1 Z" fill="currentColor" strokeWidth={1.2} />
    </svg>
  )
}

export function LaserToolIcon({
  className = 'h-[19px] w-[19px]',
  strokeWidth = 1.8
}: {
  className?: string
  strokeWidth?: number
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      {/* Sleek angled presenter stylus body */}
      <path d="M4.2 17.8 L11.8 10.2 L13.8 12.2 L6.2 19.8 A1.4 1.4 0 0 1 4.2 17.8 Z" />
      {/* Precision laser emitter beam */}
      <circle cx="17.2" cy="6.8" r="1.8" fill="currentColor" stroke="none" />
      <line x1="17.2" y1="2.4" x2="17.2" y2="3.8" />
      <line x1="21.6" y1="6.8" x2="20.2" y2="6.8" />
      <line x1="20.4" y1="3.6" x2="19.3" y2="4.7" />
      <line x1="14.0" y1="3.6" x2="15.1" y2="4.7" />
      <line x1="20.4" y1="10.0" x2="19.3" y2="8.9" />
    </svg>
  )
}

export function PanHandIcon({
  className = 'h-[19px] w-[19px]',
  strokeWidth = 1.75
}: {
  className?: string
  strokeWidth?: number
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      {/* Refined Figma-style slender open palm for panning */}
      <path d="M9.5 11.2 V5.6 A1.15 1.15 0 0 1 11.8 5.6 V10.8" />
      <path d="M11.8 10.6 V4.4 A1.15 1.15 0 0 1 14.1 4.4 V10.8" />
      <path d="M14.1 10.8 V5.8 A1.15 1.15 0 0 1 16.4 5.8 V11.4" />
      <path d="M16.4 11.4 V8.4 A1.1 1.1 0 0 1 18.6 8.4 V13.6 C18.6 17.5 15.9 20.2 12.1 20.2 C9.6 20.2 7.8 18.9 6.5 16.8 L4.4 13.5 A1.2 1.2 0 0 1 6.3 12.0 L8.4 14.1 V11.2 A1.1 1.1 0 0 1 9.5 10.1" />
    </svg>
  )
}
