import { useEffect, useRef, useState } from 'react'
import { CornerDownLeft, Pipette } from 'lucide-react'

/* ============================================================================
   HSV <-> HEX CONVERSIONS + HUMAN-FRIENDLY COLOR NAMING
   ============================================================================ */

interface Hsv {
  h: number // 0..360
  s: number // 0..1
  v: number // 0..1
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n))
}

export function hexToHsv(hex: string): Hsv {
  const clean = hex.replace('#', '').trim()
  if (clean.length !== 6) return { h: 192, s: 0.32, v: 1 }
  const r = parseInt(clean.slice(0, 2), 16) / 255
  const g = parseInt(clean.slice(2, 4), 16) / 255
  const b = parseInt(clean.slice(4, 6), 16) / 255
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) {
    return { h: 192, s: 0.32, v: 1 }
  }
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const d = max - min
  let h = 0
  if (d !== 0) {
    if (max === r) h = 60 * (((g - b) / d) % 6)
    else if (max === g) h = 60 * ((b - r) / d + 2)
    else h = 60 * ((r - g) / d + 4)
  }
  if (h < 0) h += 360
  const s = max === 0 ? 0 : d / max
  return { h, s, v: max }
}

export function hsvToHex(h: number, s: number, v: number): string {
  const hh = ((h % 360) + 360) % 360
  const ss = clamp(s, 0, 1)
  const vv = clamp(v, 0, 1)
  const c = vv * ss
  const x = c * (1 - Math.abs(((hh / 60) % 2) - 1))
  const m = vv - c
  let r = 0
  let g = 0
  let b = 0
  if (hh < 60) [r, g, b] = [c, x, 0]
  else if (hh < 120) [r, g, b] = [x, c, 0]
  else if (hh < 180) [r, g, b] = [0, c, x]
  else if (hh < 240) [r, g, b] = [0, x, c]
  else if (hh < 300) [r, g, b] = [x, 0, c]
  else [r, g, b] = [c, 0, x]

  const toHex = (n: number) =>
    Math.round(clamp((n + m) * 255, 0, 255))
      .toString(16)
      .padStart(2, '0')
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase()
}

function getFriendlyColorName(h: number, s: number, v: number): string {
  if (v < 0.14) return 'Obsidian'
  if (s < 0.08) {
    if (v > 0.92) return 'Pure white'
    if (v > 0.72) return 'Silver'
    if (v > 0.42) return 'Slate gray'
    return 'Charcoal'
  }
  const hh = ((h % 360) + 360) % 360
  const light = s < 0.45 && v > 0.8
  const deep = v < 0.52

  if (hh < 15 || hh >= 345) return light ? 'Blush pink' : deep ? 'Crimson' : 'Coral red'
  if (hh < 36) return light ? 'Peach' : deep ? 'Rust orange' : 'Tangerine'
  if (hh < 56) return light ? 'Butter' : deep ? 'Ochre' : 'Amber'
  if (hh < 72) return light ? 'Lemon' : deep ? 'Olive' : 'Sun yellow'
  if (hh < 115) return light ? 'Mint' : deep ? 'Forest' : 'Lime green'
  if (hh < 160) return light ? 'Seafoam' : deep ? 'Pine' : 'Emerald'
  if (hh < 188) return light ? 'Aqua' : deep ? 'Teal' : 'Turquoise'
  if (hh < 212) return light ? 'Sky blue' : deep ? 'Ocean' : 'Cyan'
  if (hh < 245) return light ? 'Periwinkle' : deep ? 'Navy' : 'Cobalt blue'
  if (hh < 276) return light ? 'Lavender' : deep ? 'Indigo' : 'Violet'
  if (hh < 312) return light ? 'Orchid' : deep ? 'Plum' : 'Purple'
  return light ? 'Rose pink' : deep ? 'Berry' : 'Magenta'
}

interface StudioColorPickerProps {
  value: string
  onChange: (hex: string) => void
  onEyeDropper?: () => void
  onBack: () => void
}

/**
 * Minimalist, zero-jitter custom 2D Hue×Saturation spectrum + brightness picker.
 * Uses pure CSS gradients + setPointerCapture for silky 120fps tracking.
 */
export function StudioColorPicker({
  value,
  onChange,
  onEyeDropper,
  onBack
}: StudioColorPickerProps) {
  const [hsv, setHsv] = useState<Hsv>(() => hexToHsv(value))
  const [hexInput, setHexInput] = useState(() => value.toUpperCase())
  const [draggingPad, setDraggingPad] = useState(false)

  const padRef = useRef<HTMLDivElement | null>(null)
  const valRef = useRef<HTMLDivElement | null>(null)
  const draggingValRef = useRef(false)
  const lastEmittedRef = useRef(value.toUpperCase())

  // Sync external updates (e.g., eyedropper) without fighting active drags
  useEffect(() => {
    const upper = value.toUpperCase()
    if (upper !== lastEmittedRef.current) {
      lastEmittedRef.current = upper
      setHsv(hexToHsv(upper))
      setHexInput(upper)
    }
  }, [value])

  const emitHsv = (next: Hsv) => {
    setHsv(next)
    const hex = hsvToHex(next.h, next.s, next.v)
    lastEmittedRef.current = hex
    setHexInput(hex)
    onChange(hex)
  }

  const updatePadFromClient = (clientX: number, clientY: number) => {
    const el = padRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    const rx = clamp((clientX - rect.left) / Math.max(1, rect.width), 0, 1)
    const ry = clamp((clientY - rect.top) / Math.max(1, rect.height), 0, 1)
    emitHsv({ h: rx * 360, s: 1 - ry, v: hsv.v })
  }

  const updateValFromClient = (clientX: number) => {
    const el = valRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    const rx = clamp((clientX - rect.left) / Math.max(1, rect.width), 0, 1)
    emitHsv({ h: hsv.h, s: hsv.s, v: rx })
  }

  const currentHex = hsvToHex(hsv.h, hsv.s, hsv.v)
  const fullBrightnessHex = hsvToHex(hsv.h, hsv.s, 1)
  const colorName = getFriendlyColorName(hsv.h, hsv.s, hsv.v)
  const reticleX = clamp(hsv.h / 360, 0, 1) * 100
  const reticleY = clamp(1 - hsv.s, 0, 1) * 100
  const valPct = clamp(hsv.v, 0, 1) * 100
  const isLightPreview = hsv.v > 0.72 && hsv.s < 0.45

  return (
    <div className="select-none space-y-3">
      {/* Top: 2D Hue×Saturation Spectrum Pad + Tall Live Color Preview Bar */}
      <div className="flex items-stretch gap-2.5">
        <div
          ref={padRef}
          onContextMenu={(e) => e.preventDefault()}
          onPointerDown={(e) => {
            e.preventDefault()
            e.stopPropagation()
            e.currentTarget.setPointerCapture(e.pointerId)
            setDraggingPad(true)
            updatePadFromClient(e.clientX, e.clientY)
          }}
          onPointerMove={(e) => {
            if (!draggingPad) return
            e.stopPropagation()
            updatePadFromClient(e.clientX, e.clientY)
          }}
          onPointerUp={() => setDraggingPad(false)}
          onPointerCancel={() => setDraggingPad(false)}
          className="relative h-[186px] flex-1 cursor-crosshair overflow-hidden rounded-xl ring-1 ring-inset ring-black/15 touch-none"
          style={{
            background:
              'linear-gradient(to bottom, rgba(255,255,255,0) 0%, #ffffff 100%), linear-gradient(to right, #ff0000 0%, #ffff00 17%, #00ff00 33%, #00ffff 50%, #0000ff 67%, #ff00ff 83%, #ff0000 100%)'
          }}
        >
          {/* Floating Live Color Name Badge above Reticle while Dragging */}
          {draggingPad && (
            <div
              className="pointer-events-none absolute z-20 -translate-x-1/2 rounded-lg bg-neutral-900/90 px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap text-white shadow-md"
              style={{
                left: `${clamp(reticleX, 20, 80)}%`,
                top: reticleY > 24 ? `calc(${reticleY}% - 34px)` : `calc(${reticleY}% + 14px)`
              }}
            >
              {colorName}
            </div>
          )}

          {/* Crisp Circular Reticle */}
          <span
            className="pointer-events-none absolute h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-neutral-900/85 shadow-[0_0_0_1.5px_rgba(255,255,255,0.9)]"
            style={{
              left: `${reticleX}%`,
              top: `${reticleY}%`
            }}
          />
        </div>

        {/* Tall Vertical Live Preview Swatch */}
        <div
          className="w-9 shrink-0 rounded-xl ring-1 ring-inset ring-black/15"
          style={{
            backgroundColor: currentHex,
            boxShadow: isLightPreview ? 'inset 0 0 0 1px rgba(15,23,42,0.18)' : undefined
          }}
          title={`${colorName} (${currentHex})`}
        />
      </div>

      {/* Middle: Brightness (Black -> Selected Color) Precision Slider */}
      <div
        ref={valRef}
        role="slider"
        tabIndex={0}
        aria-label="Color brightness"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(valPct)}
        onContextMenu={(e) => e.preventDefault()}
        onPointerDown={(e) => {
          e.preventDefault()
          e.stopPropagation()
          e.currentTarget.setPointerCapture(e.pointerId)
          draggingValRef.current = true
          updateValFromClient(e.clientX)
        }}
        onPointerMove={(e) => {
          if (!draggingValRef.current) return
          e.stopPropagation()
          updateValFromClient(e.clientX)
        }}
        onPointerUp={() => {
          draggingValRef.current = false
        }}
        onPointerCancel={() => {
          draggingValRef.current = false
        }}
        className="relative flex h-6 w-full cursor-pointer items-center touch-none"
      >
        <div
          className="h-2.5 w-full rounded-full ring-1 ring-inset ring-black/15"
          style={{
            background: `linear-gradient(to right, #000000 0%, ${fullBrightnessHex} 100%)`
          }}
        />
        <span
          className="pointer-events-none absolute top-1/2 flex h-[18px] w-[18px] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-neutral-800 shadow-[0_2px_6px_rgba(0,0,0,0.4)] ring-1 ring-white/25"
          style={{ left: `${valPct}%` }}
        >
          <span className="h-2.5 w-2.5 rounded-full bg-white" />
        </span>
      </div>

      {/* Bottom: Minimalist Hex Input + Eyedropper + Return to Palette */}
      <div className="flex items-center justify-between gap-2 pt-0.5">
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={hexInput}
            onChange={(e) => {
              const raw = e.target.value.toUpperCase()
              setHexInput(raw)
              const normalized = raw.startsWith('#') ? raw : `#${raw}`
              if (/^#[0-9A-F]{6}$/.test(normalized)) {
                lastEmittedRef.current = normalized
                setHsv(hexToHsv(normalized))
                onChange(normalized)
              }
            }}
            spellCheck={false}
            maxLength={7}
            aria-label="Hex color code"
            className="w-[104px] rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-2.5 py-1.5 font-mono text-[12px] font-semibold tracking-wide text-[var(--text-primary)] outline-none transition-colors focus:border-[var(--accent)]"
          />

          {onEyeDropper && (
            <button
              type="button"
              onClick={onEyeDropper}
              title="Pick color from screen"
              aria-label="Pick color from screen"
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              <Pipette className="h-[17px] w-[17px]" strokeWidth={1.9} />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={onBack}
          title="Back to color palette"
          aria-label="Back to color palette"
          className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
        >
          <CornerDownLeft className="h-[17px] w-[17px]" strokeWidth={2} />
        </button>
      </div>
    </div>
  )
}
