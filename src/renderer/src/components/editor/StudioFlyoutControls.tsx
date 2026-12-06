import type { Shape } from '@shared/schemas'

/* ============================================================================
   STUDIO TOGGLE SWITCH (iOS / macOS Grade Pill Switch)
   ============================================================================ */

export function StudioToggle({
  label,
  description,
  checked,
  onChange
}: {
  label: string
  description?: string
  checked: boolean
  onChange: () => void
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={onChange}
      className="flex w-full items-center justify-between gap-3 rounded-xl px-2.5 py-1.5 text-left transition-colors hover:bg-[var(--bg-hover)]"
    >
      <div className="min-w-0">
        <div className="text-[12px] font-medium text-[var(--text-primary)]">{label}</div>
        {description && (
          <div className="text-[10px] text-[var(--text-muted)]">{description}</div>
        )}
      </div>
      <span
        className={`relative inline-flex h-[20px] w-[36px] shrink-0 items-center rounded-full p-[2px] transition-colors duration-200 ${
          checked ? 'bg-[var(--accent)]' : 'bg-[var(--bg-elevated)] ring-1 ring-[var(--border-strong)]'
        }`}
      >
        <span
          className={`h-[16px] w-[16px] rounded-full shadow-sm transition-transform duration-200 ${
            checked
              ? 'translate-x-[16px] bg-[var(--accent-fg)]'
              : 'translate-x-0 bg-[var(--text-secondary)]'
          }`}
        />
      </span>
    </button>
  )
}

/* ============================================================================
   STUDIO SLIDER WITH FILLED ACCENT TRACK & VALUE PILL
   ============================================================================ */

export function StudioSlider({
  label,
  valueLabel,
  min,
  max,
  step,
  value,
  onChange
}: {
  label: string
  valueLabel: string
  min: number
  max: number
  step: number
  value: number
  onChange: (val: number) => void
}) {
  const pct = Math.max(0, Math.min(100, ((value - min) / (max - min)) * 100))

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-medium text-[var(--text-secondary)]">{label}</span>
        <span className="rounded-md bg-[var(--bg-elevated)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--text-primary)] tabular-nums">
          {valueLabel}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="notify-slider"
        style={{
          background: `linear-gradient(to right, var(--accent) 0%, var(--accent) ${pct}%, var(--bg-elevated) ${pct}%, var(--bg-elevated) 100%)`
        }}
      />
    </div>
  )
}

/* ============================================================================
   LIVE PEN STROKE PREVIEW
   ============================================================================ */

export function PenLivePreview({
  color,
  size,
  opacity,
  dash
}: {
  color: string
  size: number
  opacity: number
  dash: 'solid' | 'dashed' | 'dotted'
}) {
  const dashArray =
    dash === 'dashed' ? `${Math.max(6, size * 2)} ${Math.max(5, size * 1.4)}` : dash === 'dotted' ? `1 ${Math.max(6, size * 1.6)}` : undefined

  return (
    <div className="relative mb-3 flex h-12 w-full items-center justify-center overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/90 px-4">
      <svg viewBox="0 0 240 44" className="h-full w-full">
        <path
          d="M 14 28 C 52 8, 86 38, 126 20 C 162 4, 194 34, 226 16"
          fill="none"
          stroke={color}
          strokeWidth={Math.min(14, Math.max(1.2, size * 0.75))}
          strokeOpacity={opacity}
          strokeLinecap="round"
          strokeDasharray={dashArray}
        />
      </svg>
    </div>
  )
}

/* ============================================================================
   LIVE HIGHLIGHTER PREVIEW
   ============================================================================ */

export function HighlighterLivePreview({
  color,
  size,
  opacity
}: {
  color: string
  size: number
  opacity: number
}) {
  return (
    <div className="relative mb-3 flex h-12 w-full items-center justify-center overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/90 px-3">
      <span className="relative z-10 font-mono text-[11px] font-medium text-[var(--text-primary)]">
        ΔG° = ΔH° − TΔS°
      </span>
      <span
        className="pointer-events-none absolute left-5 right-5 rounded-full transition-all duration-150"
        style={{
          height: `${Math.min(28, Math.max(8, size * 0.72))}px`,
          backgroundColor: color,
          opacity
        }}
      />
    </div>
  )
}

/* ============================================================================
   CRISP VECTOR SVG GLYPHS FOR ALL 16 GEOMETRIC SHAPES
   ============================================================================ */

export function ShapeIconSvg({ shapeType }: { shapeType: Shape['shapeType'] }) {
  const props = {
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.75,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    className: 'h-[18px] w-[18px]'
  }

  switch (shapeType) {
    case 'line':
      return (
        <svg {...props}>
          <line x1="4" y1="20" x2="20" y2="4" />
        </svg>
      )
    case 'arrow':
      return (
        <svg {...props}>
          <line x1="5" y1="19" x2="19" y2="5" />
          <polyline points="11 5 19 5 19 13" />
        </svg>
      )
    case 'double-arrow':
      return (
        <svg {...props}>
          <line x1="5" y1="12" x2="19" y2="12" />
          <polyline points="9 8 5 12 9 16" />
          <polyline points="15 8 19 12 15 16" />
        </svg>
      )
    case 'curved-arrow':
      return (
        <svg {...props}>
          <path d="M5 17 C 6 8, 13 6, 19 9" />
          <polyline points="15 5 19 9 14 12" />
        </svg>
      )
    case 'rect':
      return (
        <svg {...props}>
          <rect x="4" y="6" width="16" height="12" />
        </svg>
      )
    case 'rounded-rect':
      return (
        <svg {...props}>
          <rect x="4" y="6" width="16" height="12" rx="3.5" />
        </svg>
      )
    case 'ellipse':
      return (
        <svg {...props}>
          <ellipse cx="12" cy="12" rx="8" ry="6.5" />
        </svg>
      )
    case 'triangle-eq':
      return (
        <svg {...props}>
          <polygon points="12 4.5 20 18.5 4 18.5" />
        </svg>
      )
    case 'triangle-right':
      return (
        <svg {...props}>
          <polygon points="5 5 5 19 19 19" />
        </svg>
      )
    case 'diamond':
      return (
        <svg {...props}>
          <polygon points="12 4 20 12 12 20 4 12" />
        </svg>
      )
    case 'pentagon':
      return (
        <svg {...props}>
          <polygon points="12 3.5 20 9.5 17 19 7 19 4 9.5" />
        </svg>
      )
    case 'hexagon':
      return (
        <svg {...props}>
          <polygon points="12 3.5 19.5 7.75 19.5 16.25 12 20.5 4.5 16.25 4.5 7.75" />
        </svg>
      )
    case 'octagon':
      return (
        <svg {...props}>
          <polygon points="8.5 3.5 15.5 3.5 20.5 8.5 20.5 15.5 15.5 20.5 8.5 20.5 3.5 15.5 3.5 8.5" />
        </svg>
      )
    case 'star':
      return (
        <svg {...props}>
          <polygon points="12 3.5 14.6 8.8 20.5 9.6 16.2 13.8 17.2 19.6 12 16.8 6.8 19.6 7.8 13.8 3.5 9.6 9.4 8.8" />
        </svg>
      )
    case 'callout':
      return (
        <svg {...props}>
          <path d="M4 6.5 A2.5 2.5 0 0 1 6.5 4 H17.5 A2.5 2.5 0 0 1 20 6.5 V13.5 A2.5 2.5 0 0 1 17.5 16 H10 L6 19.5 V16 H6.5 A2.5 2.5 0 0 1 4 13.5 Z" />
        </svg>
      )
    case 'axes-2d':
      return (
        <svg {...props}>
          <line x1="12" y1="3.5" x2="12" y2="20.5" />
          <line x1="3.5" y1="12" x2="20.5" y2="12" />
          <polyline points="9.5 6 12 3.5 14.5 6" />
          <polyline points="18 9.5 20.5 12 18 14.5" />
        </svg>
      )
    default:
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="7" />
        </svg>
      )
  }
}
