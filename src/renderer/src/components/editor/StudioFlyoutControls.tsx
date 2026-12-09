import { useId, type ReactNode } from 'react'
import { Hand } from 'lucide-react'
import type { Shape } from '@shared/schemas'
import { PEN_PROFILES, type PenStyleId } from '@renderer/lib/inkEngine'

/* ============================================================================
   1. PRECISION TACTILE SLIDER (Native <input type="range"> + Studio Hardware Knob)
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
  compact = false,
  trailingPreview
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
  trailingPreview?: ReactNode
}) {
  const inputId = useId()
  const thumbSize = compact ? 16 : 20
  const ratio = Math.max(0, Math.min(1, (value - min) / Math.max(0.0001, max - min)))
  // Matches the exact native <input type="range"> thumb travel [thumbSize/2 .. width - thumbSize/2]
  const thumbCenter = `calc(${thumbSize / 2}px + (100% - ${thumbSize}px) * ${ratio})`

  return (
    <div className={compact ? 'select-none' : 'select-none space-y-1.5'}>
      {!compact && (
        <div className="flex items-center justify-between text-[12px]">
          <label
            htmlFor={inputId}
            className="font-medium tracking-[-0.01em] text-[var(--text-secondary)]"
          >
            {label}
          </label>
          <span className="rounded-md bg-[var(--bg-canvas)] px-1.5 py-0.5 text-[11px] font-semibold text-[var(--text-primary)] ring-1 ring-inset ring-[var(--border-subtle)] tabular-nums">
            {valueLabel}
          </span>
        </div>
      )}

      <div className="flex items-center gap-3">
        <div
          className={`studio-slider-group relative flex flex-1 items-center ${compact ? 'h-6' : 'h-7'}`}
        >
          {/* Sculpted Recessed Track */}
          <div
            className={`pointer-events-none relative w-full overflow-hidden rounded-full bg-[var(--bg-elevated)] shadow-[inset_0_1px_2.5px_rgba(0,0,0,0.24)] ring-1 ring-inset ring-[var(--border-subtle)] ${
              compact ? 'h-[5px]' : 'h-[7px]'
            }`}
          >
            <div
              className="absolute inset-y-0 left-0 rounded-full shadow-[inset_0_1px_0_rgba(255,255,255,0.22)]"
              style={{
                width: thumbCenter,
                backgroundColor: accentColor ?? 'var(--accent)'
              }}
            />
          </div>

          {/* Native Range Input (exact 1:1 coordinate lock, full keyboard/touch/a11y) */}
          <input
            id={inputId}
            type="range"
            min={min}
            max={max}
            step={step}
            value={value}
            aria-label={label}
            aria-valuetext={valueLabel ?? String(value)}
            onChange={(e) => {
              const parsed = parseFloat(e.target.value)
              if (!Number.isNaN(parsed)) onChange(parsed)
            }}
            style={{ ['--thumb-size' as string]: `${thumbSize}px` }}
            className="studio-native-range absolute inset-0 z-10 h-full w-full cursor-pointer rounded-full focus-visible:outline-none"
          />

          {/* Stationary Hardware Knob (zero scale/position jump on hover or drag) */}
          {compact ? (
            <div
              className="studio-slider-knob pointer-events-none absolute top-1/2 flex h-4 w-4 items-center justify-center rounded-full border border-black/15"
              style={{
                left: thumbCenter,
                transform: 'translate(-50%, -50%)'
              }}
            >
              <span
                className="h-[7px] w-[7px] rounded-full"
                style={{ backgroundColor: accentColor ?? 'var(--accent)' }}
              />
            </div>
          ) : (
            <div
              className="studio-slider-knob pointer-events-none absolute top-1/2 flex h-5 w-5 items-center justify-center rounded-full border border-black/20"
              style={{
                left: thumbCenter,
                transform: 'translate(-50%, -50%)'
              }}
            >
              <span
                className="h-[6px] w-[6px] rounded-full opacity-75 shadow-[inset_0_1px_1px_rgba(0,0,0,0.22)]"
                style={{ backgroundColor: accentColor ?? 'var(--accent)' }}
              />
            </div>
          )}
        </div>

        {trailingPreview && <div className="shrink-0">{trailingPreview}</div>}
      </div>
    </div>
  )
}

/* ============================================================================
   2. REFINED STUDIO TOGGLE SWITCH (Stationary Row, Butter-Smooth GPU Glide)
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
      className="studio-switch-row flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl px-2.5 py-2 text-left transition-colors duration-150 hover:bg-[var(--bg-hover)] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--accent)]"
    >
      <span className="text-[12.5px] font-medium tracking-[-0.01em] text-[var(--text-primary)]">
        {label}
      </span>
      <span
        data-checked={checked ? 'true' : 'false'}
        className="studio-switch-track relative inline-flex h-[22px] w-[40px] shrink-0 items-center rounded-full p-[2px]"
      >
        <span
          className="studio-switch-thumb h-[18px] w-[18px] rounded-full"
          style={{
            transform: checked ? 'translateX(18px)' : 'translateX(0px)'
          }}
        />
      </span>
    </button>
  )
}

/* ============================================================================
   3. PHYSICAL STUDIO PEN INSTRUMENTS (Shaded Cylindrical Illustrations)
   ============================================================================ */

export function PenInstrumentIllustration({
  styleId,
  inkColor = '#ef4444'
}: {
  styleId: PenStyleId
  inkColor?: string
}) {
  const uid = useId().replace(/:/g, '')

  switch (styleId) {
    case 'ballpoint':
      return (
        <svg viewBox="0 0 36 84" className="h-[76px] w-[34px] overflow-visible">
          <defs>
            <linearGradient id={`bp-body-${uid}`} x1="0" x2="1" y1="0" y2="0">
              <stop offset="0%" stopColor="#1e2028" />
              <stop offset="28%" stopColor="#434756" />
              <stop offset="52%" stopColor="#262933" />
              <stop offset="100%" stopColor="#12141a" />
            </linearGradient>
            <linearGradient id={`bp-metal-${uid}`} x1="0" x2="1" y1="0" y2="0">
              <stop offset="0%" stopColor="#9ca3af" />
              <stop offset="32%" stopColor="#f3f4f6" />
              <stop offset="62%" stopColor="#cbd5e1" />
              <stop offset="100%" stopColor="#64748b" />
            </linearGradient>
          </defs>
          {/* Rollerball tip */}
          <circle cx="18" cy="7.5" r="1.5" fill={inkColor} />
          <path d="M16.5 9.2 L19.5 9.2 L20.4 13.5 L15.6 13.5 Z" fill={`url(#bp-metal-${uid})`} />
          {/* Tapered chrome cone */}
          <path d="M15.4 13.5 L20.6 13.5 L24.8 31 L11.2 31 Z" fill={`url(#bp-metal-${uid})`} />
          {/* Color indicator collar */}
          <rect x="11.2" y="31" width="13.6" height="4.2" fill={inkColor} />
          <rect x="11.2" y="31" width="13.6" height="4.2" fill={`url(#bp-body-${uid})`} opacity="0.22" />
          {/* Sleek matte dark barrel */}
          <rect x="10.8" y="35.2" width="14.4" height="49" rx="1.5" fill={`url(#bp-body-${uid})`} />
          {/* Subtle grip ribs */}
          <line x1="11.4" y1="41" x2="24.6" y2="41" stroke="rgba(255,255,255,0.16)" strokeWidth="0.9" />
          <line x1="11.4" y1="44" x2="24.6" y2="44" stroke="rgba(255,255,255,0.12)" strokeWidth="0.9" />
          <line x1="11.4" y1="47" x2="24.6" y2="47" stroke="rgba(255,255,255,0.09)" strokeWidth="0.9" />
        </svg>
      )

    case 'fountain':
      return (
        <svg viewBox="0 0 36 84" className="h-[76px] w-[34px] overflow-visible">
          <defs>
            <linearGradient id={`fp-nib-${uid}`} x1="0" x2="1" y1="0" y2="0">
              <stop offset="0%" stopColor="#b08948" />
              <stop offset="30%" stopColor="#f8e3b0" />
              <stop offset="56%" stopColor="#d4ab62" />
              <stop offset="100%" stopColor="#7c5d2a" />
            </linearGradient>
            <linearGradient id={`fp-body-${uid}`} x1="0" x2="1" y1="0" y2="0">
              <stop offset="0%" stopColor="#18181f" />
              <stop offset="28%" stopColor="#3c3c4a" />
              <stop offset="55%" stopColor="#1f2029" />
              <stop offset="100%" stopColor="#0d0d12" />
            </linearGradient>
          </defs>
          {/* Sculpted classic gold fountain nib */}
          <path
            d="M18 5.5 C19.5 10.5 23.6 15.8 23.2 21.5 L21.4 30.5 L14.6 30.5 L12.8 21.5 C12.4 15.8 16.5 10.5 18 5.5 Z"
            fill={`url(#fp-nib-${uid})`}
            stroke="rgba(70,48,14,0.45)"
            strokeWidth="0.6"
          />
          {/* Ink-tinted tip sheen */}
          <path d="M18 5.5 L19.4 9.8 L16.6 9.8 Z" fill={inkColor} opacity="0.85" />
          {/* Split tine slit & breather hole */}
          <line x1="18" y1="6.8" x2="18" y2="18.2" stroke="#2c1f0a" strokeWidth="0.95" />
          <circle cx="18" cy="19.5" r="1.5" fill="#2c1f0a" />
          {/* Tapered grip section */}
          <path d="M13.5 30.5 L22.5 30.5 L24.6 42.5 L11.4 42.5 Z" fill={`url(#fp-body-${uid})`} />
          {/* Gold collar ring */}
          <rect x="11" y="42.5" width="14" height="3.2" fill={`url(#fp-nib-${uid})`} />
          {/* Color ink-window band */}
          <rect x="11.2" y="45.7" width="13.6" height="2.6" fill={inkColor} opacity="0.92" />
          {/* Lacquered barrel */}
          <rect x="10.8" y="48.3" width="14.4" height="36" rx="1.5" fill={`url(#fp-body-${uid})`} />
        </svg>
      )

    case 'brush':
      return (
        <svg viewBox="0 0 36 84" className="h-[76px] w-[34px] overflow-visible">
          <defs>
            <linearGradient id={`br-hair-${uid}`} x1="0" x2="1" y1="0" y2="0">
              <stop offset="0%" stopColor="#9d7b56" />
              <stop offset="35%" stopColor="#dfc29c" />
              <stop offset="70%" stopColor="#b59066" />
              <stop offset="100%" stopColor="#725536" />
            </linearGradient>
            <linearGradient id={`br-ferrule-${uid}`} x1="0" x2="1" y1="0" y2="0">
              <stop offset="0%" stopColor="#94a3b8" />
              <stop offset="32%" stopColor="#f8fafc" />
              <stop offset="65%" stopColor="#cbd5e1" />
              <stop offset="100%" stopColor="#475569" />
            </linearGradient>
            <linearGradient id={`br-handle-${uid}`} x1="0" x2="1" y1="0" y2="0">
              <stop offset="0%" stopColor="#1b1c22" />
              <stop offset="30%" stopColor="#3e414d" />
              <stop offset="60%" stopColor="#21232b" />
              <stop offset="100%" stopColor="#0f1014" />
            </linearGradient>
            <clipPath id={`br-clip-${uid}`}>
              <path d="M18.6 4.5 C14.2 10.2 11.4 17.5 12.2 26.8 L23.8 26.8 C24.8 18.2 21.8 11.2 18.6 4.5 Z" />
            </clipPath>
          </defs>
          {/* Natural sable bristles */}
          <path
            d="M18.6 4.5 C14.2 10.2 11.4 17.5 12.2 26.8 L23.8 26.8 C24.8 18.2 21.8 11.2 18.6 4.5 Z"
            fill={`url(#br-hair-${uid})`}
          />
          {/* Rich wet ink dipped over the upper bristles */}
          <g clipPath={`url(#br-clip-${uid})`}>
            <path
              d="M9 4 L27 4 L27 17.5 C24.5 19.2 22.8 15.8 20.5 18.5 C18.2 20.8 16.2 16.5 13.8 19 C11.8 20.2 10 17.8 9 17 Z"
              fill={inkColor}
            />
            {/* Glossy wet highlight on ink tip */}
            <path
              d="M16.4 8.5 C15.2 11.2 14.8 13.5 15.1 15.4"
              stroke="rgba(255,255,255,0.42)"
              strokeWidth="1.3"
              strokeLinecap="round"
              fill="none"
            />
          </g>
          {/* Brushed aluminum double-crimped ferrule */}
          <path d="M11.6 26.8 L24.4 26.8 L23.8 43 L12.2 43 Z" fill={`url(#br-ferrule-${uid})`} />
          <line x1="11.9" y1="32.5" x2="24.1" y2="32.5" stroke="rgba(15,23,42,0.32)" strokeWidth="1" />
          <line x1="12.1" y1="36.2" x2="23.9" y2="36.2" stroke="rgba(15,23,42,0.28)" strokeWidth="1" />
          {/* Lacquered studio brush handle */}
          <path d="M12.2 43 L23.8 43 L24.6 84 L11.4 84 Z" fill={`url(#br-handle-${uid})`} />
        </svg>
      )

    case 'pencil':
      return (
        <svg viewBox="0 0 36 84" className="h-[76px] w-[34px] overflow-visible">
          <defs>
            <linearGradient id={`pc-wood-${uid}`} x1="0" x2="1" y1="0" y2="0">
              <stop offset="0%" stopColor="#c7955c" />
              <stop offset="35%" stopColor="#f3d6aa" />
              <stop offset="68%" stopColor="#d7a76c" />
              <stop offset="100%" stopColor="#9c6c38" />
            </linearGradient>
          </defs>
          {/* Shaved cedar cone */}
          <path d="M18 6 L25 27.5 L11 27.5 Z" fill={`url(#pc-wood-${uid})`} />
          {/* Sharpened graphite / color-tinted lead tip */}
          <path d="M18 6 L20.6 14.2 Q18 15.2 15.4 14.2 Z" fill={inkColor} />
          <path d="M18 6 L19.2 14.3 L17.3 14.5 Z" fill="rgba(255,255,255,0.22)" />
          {/* Hexagonal 3-facet body (light / mid / dark cedar-black lacquer) */}
          <path d="M11 27.5 Q13.3 25.2 15.6 27.5 L15.6 84 L11 84 Z" fill="#3a3d47" />
          <path d="M15.6 27.5 Q18 25.2 20.4 27.5 L20.4 84 L15.6 84 Z" fill="#25272f" />
          <path d="M20.4 27.5 Q22.7 25.2 25 27.5 L25 84 L20.4 84 Z" fill="#16171d" />
          {/* Subtle color stripe near collar */}
          <rect x="11" y="34" width="14" height="2.6" fill={inkColor} opacity="0.88" />
        </svg>
      )

    case 'technical':
      return (
        <svg viewBox="0 0 36 84" className="h-[76px] w-[34px] overflow-visible">
          <defs>
            <linearGradient id={`tc-body-${uid}`} x1="0" x2="1" y1="0" y2="0">
              <stop offset="0%" stopColor="#d6d3ce" />
              <stop offset="32%" stopColor="#fafaf9" />
              <stop offset="68%" stopColor="#e7e5e4" />
              <stop offset="100%" stopColor="#a8a29e" />
            </linearGradient>
            <linearGradient id={`tc-steel-${uid}`} x1="0" x2="1" y1="0" y2="0">
              <stop offset="0%" stopColor="#64748b" />
              <stop offset="35%" stopColor="#f1f5f9" />
              <stop offset="100%" stopColor="#475569" />
            </linearGradient>
          </defs>
          {/* Ultra-fine drafting needle */}
          <rect x="17.1" y="6" width="1.8" height="10.5" rx="0.6" fill={`url(#tc-steel-${uid})`} />
          <circle cx="18" cy="6.2" r="0.95" fill={inkColor} />
          {/* Stepped chrome drafting sleeve */}
          <rect x="15.3" y="16.5" width="5.4" height="6.5" rx="0.6" fill={`url(#tc-steel-${uid})`} />
          <path d="M13.2 23 L22.8 23 L24.2 31.5 L11.8 31.5 Z" fill={`url(#tc-steel-${uid})`} />
          {/* Precision matte ivory/silver architectural barrel */}
          <rect x="11.2" y="31.5" width="13.6" height="52.5" rx="1.2" fill={`url(#tc-body-${uid})`} />
          {/* Color-coded caliber ring (Rotring / Micron style) */}
          <rect x="11.2" y="37" width="13.6" height="4" fill={inkColor} />
          <line x1="11.2" y1="44.5" x2="24.8" y2="44.5" stroke="rgba(15,23,42,0.22)" strokeWidth="1" />
          <line x1="11.2" y1="47.5" x2="24.8" y2="47.5" stroke="rgba(15,23,42,0.16)" strokeWidth="1" />
        </svg>
      )

    case 'calligraphy':
      return (
        <svg viewBox="0 0 36 84" className="h-[76px] w-[34px] overflow-visible">
          <defs>
            <linearGradient id={`cl-nib-${uid}`} x1="0" x2="1" y1="0" y2="0">
              <stop offset="0%" stopColor="#858b97" />
              <stop offset="35%" stopColor="#f1f5f9" />
              <stop offset="68%" stopColor="#cbd5e1" />
              <stop offset="100%" stopColor="#4b5563" />
            </linearGradient>
            <linearGradient id={`cl-body-${uid}`} x1="0" x2="1" y1="0" y2="0">
              <stop offset="0%" stopColor="#27272f" />
              <stop offset="32%" stopColor="#525260" />
              <stop offset="65%" stopColor="#2d2d37" />
              <stop offset="100%" stopColor="#14141a" />
            </linearGradient>
          </defs>
          {/* Broad 45-degree angled flat-chisel italic nib */}
          <path
            d="M12.6 15.2 L23.4 9.2 L22.6 29.5 L13.4 29.5 Z"
            fill={`url(#cl-nib-${uid})`}
            stroke="rgba(15,23,42,0.28)"
            strokeWidth="0.6"
          />
          {/* Ink-coated chisel edge */}
          <path d="M12.6 15.2 L23.4 9.2 L23.3 12.6 L12.7 18.6 Z" fill={inkColor} />
          {/* Center ink channel */}
          <line x1="18" y1="12.6" x2="18" y2="23.5" stroke="rgba(15,23,42,0.5)" strokeWidth="1" />
          {/* Tapered grip collar */}
          <path d="M12.6 29.5 L23.4 29.5 L24.6 38 L11.4 38 Z" fill={`url(#cl-body-${uid})`} />
          {/* Accent ring */}
          <rect x="11.2" y="38" width="13.6" height="2.8" fill={inkColor} />
          {/* Barrel */}
          <rect x="11" y="40.8" width="14" height="43.2" rx="1.4" fill={`url(#cl-body-${uid})`} />
        </svg>
      )
  }
}

/* ============================================================================
   3B. RECESSED STUDIO PEN TRAY (Hero Instrument Selector)
   ============================================================================ */

export function PenInstrumentTray({
  activeStyle,
  inkColor,
  onSelect
}: {
  activeStyle: PenStyleId
  inkColor: string
  onSelect: (id: PenStyleId) => void
}) {
  const styles = Object.keys(PEN_PROFILES) as PenStyleId[]
  const activeProfile = PEN_PROFILES[activeStyle]

  return (
    <div className="space-y-2">
      {/* Recessed physical pen dock */}
      <div
        role="radiogroup"
        aria-label="Pen instrument"
        className="studio-pen-tray relative flex h-[92px] items-end justify-between overflow-hidden rounded-[16px] px-2.5 pt-3"
      >
        {styles.map((id) => {
          const active = activeStyle === id
          const profile = PEN_PROFILES[id]
          return (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={active}
              aria-label={profile.label}
              title={`${profile.label} — ${profile.description}`}
              onClick={() => onSelect(id)}
              data-active={active ? 'true' : 'false'}
              className="studio-pen-btn relative flex h-full flex-1 cursor-pointer items-end justify-center focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--accent)]"
            >
              <span className="studio-pen-visual pointer-events-none relative flex flex-col items-center justify-end">
                {/* Soft spotlight glow behind active pen */}
                {active && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute -top-1 left-1/2 h-14 w-9 -translate-x-1/2 rounded-full opacity-22 blur-md"
                    style={{ backgroundColor: inkColor }}
                  />
                )}
                <PenInstrumentIllustration styleId={id} inkColor={inkColor} />
              </span>
            </button>
          )
        })}
      </div>

      {/* Clean active instrument readout */}
      <div className="flex items-baseline justify-between px-0.5">
        <span className="text-[13px] font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
          {activeProfile.label}
        </span>
        <span className="truncate pl-2 text-[11px] font-medium text-[var(--text-muted)]">
          {activeProfile.description}
        </span>
      </div>
    </div>
  )
}

/* ============================================================================
   3C. LIVE STROKE PREVIEW STRIP (Real-time Style, Size, Opacity & Dash Preview)
   ============================================================================ */

export function LiveStrokePreview({
  styleId,
  size,
  opacity,
  dash,
  inkColor
}: {
  styleId: PenStyleId
  size: number
  opacity: number
  dash: 'solid' | 'dashed' | 'dotted'
  inkColor: string
}) {
  const clampedW = Math.min(13, Math.max(1.2, size * 0.72))
  const dashArray =
    dash === 'dashed'
      ? `${Math.max(6, clampedW * 2.1)} ${Math.max(4.5, clampedW * 1.4)}`
      : dash === 'dotted'
        ? `0.1 ${Math.max(5, clampedW * 1.8)}`
        : undefined

  // Variable-width expressive ribbon for Fountain, Brush & Calligraphy when solid
  const isExpressiveRibbon =
    dash === 'solid' && (styleId === 'fountain' || styleId === 'brush' || styleId === 'calligraphy')

  const ribbonScale = Math.min(1.6, Math.max(0.45, clampedW / 5))

  return (
    <div
      aria-hidden="true"
      className="relative flex h-[44px] w-full items-center justify-center overflow-hidden rounded-xl bg-[var(--bg-canvas)] ring-1 ring-inset ring-[var(--border-subtle)]"
    >
      {/* Subtle baseline paper guide */}
      <div className="pointer-events-none absolute inset-x-4 top-1/2 h-px border-t border-dashed border-[var(--border-subtle)] opacity-60" />

      <svg viewBox="0 0 260 44" className="relative h-full w-full">
        {isExpressiveRibbon ? (
          <g opacity={opacity}>
            <path
              d="M 24 27 C 56 10, 96 10, 128 22 C 162 34, 202 33, 236 17"
              fill="none"
              stroke={inkColor}
              strokeWidth={
                styleId === 'brush'
                  ? clampedW * 1.2
                  : styleId === 'calligraphy'
                    ? clampedW * 1.05
                    : clampedW * 0.92
              }
              strokeLinecap={styleId === 'calligraphy' ? 'butt' : 'round'}
              strokeLinejoin="round"
            />
            <path
              d="M 82 15 C 102 15, 118 19, 136 24 C 154 29, 172 30, 190 27"
              fill="none"
              stroke={inkColor}
              strokeWidth={Math.min(15, clampedW * (styleId === 'brush' ? 1.55 : 1.25) * Math.min(1.15, ribbonScale))}
              strokeLinecap="round"
              opacity={0.9}
            />
          </g>
        ) : styleId === 'pencil' ? (
          /* Lightweight dual-layer graphite preview (zero CPU feTurbulence filter lag!) */
          <g opacity={opacity * 0.85}>
            <path
              d="M 24 26 C 62 11, 98 11, 130 22 C 162 33, 198 33, 236 18"
              fill="none"
              stroke={inkColor}
              strokeWidth={clampedW}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray={dashArray}
              opacity={0.72}
            />
            <path
              d="M 24 25.4 C 62 10.6, 98 11.4, 130 22.4 C 162 33.2, 198 32.6, 236 17.6"
              fill="none"
              stroke={inkColor}
              strokeWidth={Math.max(0.8, clampedW * 0.55)}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray={dashArray ?? '1.8 1.6'}
              opacity={0.55}
            />
          </g>
        ) : (
          <path
            d="M 24 26 C 62 11, 98 11, 130 22 C 162 33, 198 33, 236 18"
            fill="none"
            stroke={inkColor}
            strokeWidth={styleId === 'technical' ? Math.max(1, clampedW * 0.75) : clampedW}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray={dashArray}
            opacity={opacity}
          />
        )}
      </svg>
    </div>
  )
}

/* ============================================================================
   3D. COMPACT VECTOR PEN NIB GLYPHS (Kept for toolbar / compact badges)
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
  className = 'h-[18px] w-[18px]',
  strokeWidth = 1.8
}: {
  className?: string
  strokeWidth?: number
}) {
  return <Hand className={className} strokeWidth={strokeWidth} />
}
