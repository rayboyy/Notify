import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import katex from 'katex'
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Copy,
  CopyPlus,
  Italic,
  Minimize2,
  Minus,
  Pause,
  Play,
  Plus,
  Scissors,
  StickyNote,
  Trash2,
  Underline,
  Volume2
} from 'lucide-react'
import { toast } from 'sonner'
import type {
  AudioPinItem,
  ImageItem,
  MathBoxItem,
  StickyNoteItem,
  TextBoxItem
} from '@shared/schemas'
import { NOTIFY_INTERNAL_DIR } from '@shared/constants'
import { useAnnotationStore } from '@renderer/stores/annotationStore'
import { useToolStore } from '@renderer/stores/toolStore'
import { pdfCache } from '@renderer/lib/pdfCache'

declare global {
  interface Window {
    queryLocalFonts?: () => Promise<Array<{ family: string }>>
  }
}

interface ObjectsLayerProps {
  pageId: string
  relDir: string
  notebookId: string
  zoom: number
  layer?: 'all' | 'images' | 'foreground'
}

const TEXT_COLORS = ['#f4f4f6', '#18181b', '#ef4444', '#3b82f6', '#10b981', '#f59e0b', '#c4a7f7']

const MATH_SNIPPETS = [
  { label: 'Frac', code: '\\frac{a}{b}' },
  { label: 'Int', code: '\\int_{a}^{b} f(x)\\,dx' },
  { label: 'Vec', code: '\\vec{F} = m\\vec{a}' },
  { label: 'Sum', code: '\\sum_{i=1}^{n} x_i' },
  { label: 'Chem ->', code: '\\ce{2H2 + O2 -> 2H2O}' },
  { label: 'Equil', code: '\\ce{A + B <=> C + D}' },
  { label: 'Nernst', code: 'E = E^\\circ - \\frac{0.0591}{n}\\log_{10} Q' }
]

const DEFAULT_FONTS = [
  { label: 'Plus Jakarta Sans', value: '"Plus Jakarta Sans Variable", sans-serif' },
  { label: 'JetBrains Mono', value: '"JetBrains Mono Variable", monospace' },
  { label: 'Segoe UI', value: '"Segoe UI", sans-serif' },
  { label: 'Georgia Serif', value: 'Georgia, serif' }
]

function buildAssetUrl(relDir: string, notebookId: string, sub: 'assets' | 'audio', fileName: string): string {
  const prefix = relDir ? `${relDir}/` : ''
  return pdfCache.buildVaultUrl(`${prefix}${NOTIFY_INTERNAL_DIR}/items/${notebookId}/${sub}/${fileName}`)
}

let copiedImageItem: Omit<ImageItem, 'id'> | null = null
export function getCopiedImage(): Omit<ImageItem, 'id'> | null {
  return copiedImageItem
}
export function setCopiedImage(item: Omit<ImageItem, 'id'> | null): void {
  copiedImageItem = item
}

/* ============================================================================
   1. TEXT BOX NODE (Stylus-Friendly Drag Header, 4-Corner Handles & Material Bar)
   ============================================================================ */

function TextBoxNode({
  item,
  zoom,
  interactive,
  onUpdate,
  onDelete
}: {
  item: TextBoxItem
  zoom: number
  interactive: boolean
  onUpdate: (patch: Partial<TextBoxItem>) => void
  onDelete: () => void
}) {
  const [selected, setSelected] = useState(false)
  const [localFonts, setLocalFonts] = useState<string[]>([])
  const nodeRef = useRef<HTMLDivElement | null>(null)
  const textareaRef = useRef<HTMLTextAreaElement | null>(null)
  const dragRef = useRef<{
    mode: 'move' | 'nw' | 'ne' | 'sw' | 'se'
    sx: number
    sy: number
    ox: number
    oy: number
    ow: number
    oh: number
  } | null>(null)

  // Immediately deselect & lock whenever leaving Select/Lasso mode (e.g. clicking Pen)
  useEffect(() => {
    if (!interactive) {
      setSelected(false)
      textareaRef.current?.blur()
    }
  }, [interactive])

  // Auto-select when newly inserted via dock
  useEffect(() => {
    const onSelectObj = (e: Event) => {
      const detail = (e as CustomEvent<{ id?: string }>).detail
      if (detail?.id === item.id) {
        setSelected(true)
        requestAnimationFrame(() => textareaRef.current?.focus())
      } else {
        setSelected(false)
      }
    }
    window.addEventListener('notify:select-object', onSelectObj)
    return () => window.removeEventListener('notify:select-object', onSelectObj)
  }, [item.id])

  // Auto-deselect on Escape, tool change, or clicking outside the TextBox
  useEffect(() => {
    if (!selected) return
    const onDeselect = () => {
      setSelected(false)
      textareaRef.current?.blur()
    }
    const onWindowDown = (e: PointerEvent) => {
      if (nodeRef.current && !nodeRef.current.contains(e.target as Node)) {
        setSelected(false)
      }
    }
    window.addEventListener('notify:deselect-objects', onDeselect)
    window.addEventListener('pointerdown', onWindowDown, true)
    return () => {
      window.removeEventListener('notify:deselect-objects', onDeselect)
      window.removeEventListener('pointerdown', onWindowDown, true)
    }
  }, [selected])

  const startDrag = (mode: 'move' | 'nw' | 'ne' | 'sw' | 'se') => (e: React.PointerEvent) => {
    if (!interactive) return
    e.stopPropagation()
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    setSelected(true)
    dragRef.current = {
      mode,
      sx: e.clientX,
      sy: e.clientY,
      ox: item.x,
      oy: item.y,
      ow: item.w,
      oh: item.h
    }
  }

  const onPointerMove = (e: React.PointerEvent) => {
    const d = dragRef.current
    if (!d) return
    e.stopPropagation()
    const dx = (e.clientX - d.sx) / zoom
    const dy = (e.clientY - d.sy) / zoom

    if (d.mode === 'move') {
      onUpdate({ x: Math.round(d.ox + dx), y: Math.round(d.oy + dy) })
    } else if (d.mode === 'se') {
      onUpdate({ w: Math.max(120, Math.round(d.ow + dx)), h: Math.max(52, Math.round(d.oh + dy)) })
    } else if (d.mode === 'sw') {
      const nextW = Math.max(120, Math.round(d.ow - dx))
      onUpdate({ x: Math.round(d.ox + (d.ow - nextW)), w: nextW, h: Math.max(52, Math.round(d.oh + dy)) })
    } else if (d.mode === 'ne') {
      const nextH = Math.max(52, Math.round(d.oh - dy))
      onUpdate({ y: Math.round(d.oy + (d.oh - nextH)), w: Math.max(120, Math.round(d.ow + dx)), h: nextH })
    } else if (d.mode === 'nw') {
      const nextW = Math.max(120, Math.round(d.ow - dx))
      const nextH = Math.max(52, Math.round(d.oh - dy))
      onUpdate({
        x: Math.round(d.ox + (d.ow - nextW)),
        y: Math.round(d.oy + (d.oh - nextH)),
        w: nextW,
        h: nextH
      })
    }
  }

  const endDrag = (e: React.PointerEvent) => {
    if (!dragRef.current) return
    e.stopPropagation()
    dragRef.current = null
  }

  const handleLoadWindowsFonts = async () => {
    if (!window.queryLocalFonts) {
      toast.info('Local font enumeration is not available in this session')
      return
    }
    try {
      const fonts = await window.queryLocalFonts()
      const families = Array.from(new Set(fonts.map((f) => f.family))).sort().slice(0, 80)
      setLocalFonts(families)
      toast.success(`Loaded ${families.length} installed Windows fonts`)
    } catch {
      toast.info('Windows font access was declined')
    }
  }

  const showControls = interactive && selected

  return (
    <div
      ref={nodeRef}
      style={{
        left: item.x * zoom,
        top: item.y * zoom,
        width: item.w * zoom,
        minHeight: item.h * zoom,
        zIndex: showControls ? 45 : item.zIndex
      }}
      onPointerDown={(e) => {
        if (!interactive) return
        e.stopPropagation()
        setSelected(true)
      }}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      className={`absolute rounded-xl transition-shadow ${
        interactive ? 'pointer-events-auto' : 'pointer-events-none'
      } ${
        showControls
          ? 'ring-2 ring-[var(--accent)] shadow-[0_8px_24px_-10px_rgba(0,0,0,0.28)]'
          : interactive
            ? 'hover:ring-1 hover:ring-[var(--accent)]/60'
            : ''
      }`}
    >
      {/* Spacious Stylus-Friendly Material Formatting Toolbar (ONLY when selected in Select mode) */}
      {showControls && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          onMouseDown={(e) => {
            if (!(e.target instanceof HTMLSelectElement) && !(e.target instanceof HTMLOptionElement)) {
              e.preventDefault()
            }
          }}
          style={{ touchAction: 'none' }}
          className="notify-material absolute -top-[58px] left-0 z-50 flex items-center gap-1.5 rounded-2xl px-2.5 py-1.5 whitespace-nowrap shadow-xl"
        >
          {/* Font Family Selector */}
          <select
            value={item.fontFamily}
            onChange={(e) => onUpdate({ fontFamily: e.target.value })}
            className="h-8 min-w-[138px] max-w-[165px] cursor-pointer rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 text-[12.5px] font-medium text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
          >
            {DEFAULT_FONTS.map((f) => (
              <option key={f.label} value={f.value}>
                {f.label}
              </option>
            ))}
            {localFonts.map((fam) => (
              <option key={fam} value={`"${fam}", sans-serif`}>
                {fam}
              </option>
            ))}
          </select>

          {localFonts.length === 0 && (
            <button
              type="button"
              onClick={() => void handleLoadWindowsFonts()}
              title="Load locally installed Windows fonts"
              className="flex h-8 cursor-pointer items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 text-[11.5px] font-semibold text-[var(--accent)] transition-colors hover:bg-[var(--bg-hover)]"
            >
              +Win
            </button>
          )}

          {/* Stylus-Friendly Font Size Stepper (- 16 +) */}
          <div className="flex h-8 items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)]">
            <button
              type="button"
              onClick={() => onUpdate({ fontSize: Math.max(10, item.fontSize - 2) })}
              title="Decrease font size"
              className="flex h-full w-8 cursor-pointer items-center justify-center rounded-l-lg text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              <Minus className="h-3.5 w-3.5" strokeWidth={2.2} />
            </button>
            <span className="min-w-[28px] text-center text-[12.5px] font-semibold text-[var(--text-primary)] tabular-nums">
              {item.fontSize}
            </span>
            <button
              type="button"
              onClick={() => onUpdate({ fontSize: Math.min(72, item.fontSize + 2) })}
              title="Increase font size"
              className="flex h-full w-8 cursor-pointer items-center justify-center rounded-r-lg text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={2.2} />
            </button>
          </div>

          <span className="mx-0.5 h-5 w-px bg-[var(--border-subtle)]" />

          {/* Large 32x32px Stylus-Friendly Style Toggles */}
          <button
            type="button"
            onClick={() => onUpdate({ bold: !item.bold })}
            title="Bold"
            className={`flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg transition-colors ${
              item.bold
                ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                : 'text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
            }`}
          >
            <Bold className="h-4 w-4" strokeWidth={2.2} />
          </button>
          <button
            type="button"
            onClick={() => onUpdate({ italic: !item.italic })}
            title="Italic"
            className={`flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg transition-colors ${
              item.italic
                ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                : 'text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
            }`}
          >
            <Italic className="h-4 w-4" strokeWidth={2.2} />
          </button>
          <button
            type="button"
            onClick={() => onUpdate({ underline: !item.underline })}
            title="Underline"
            className={`flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg transition-colors ${
              item.underline
                ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                : 'text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
            }`}
          >
            <Underline className="h-4 w-4" strokeWidth={2.2} />
          </button>
          <button
            type="button"
            onClick={() =>
              onUpdate({
                align: item.align === 'left' ? 'center' : item.align === 'center' ? 'right' : 'left'
              })
            }
            title="Text Alignment"
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]"
          >
            {item.align === 'center' ? (
              <AlignCenter className="h-4 w-4" strokeWidth={2} />
            ) : item.align === 'right' ? (
              <AlignRight className="h-4 w-4" strokeWidth={2} />
            ) : (
              <AlignLeft className="h-4 w-4" strokeWidth={2} />
            )}
          </button>

          <span className="mx-0.5 h-5 w-px bg-[var(--border-subtle)]" />

          {/* Crisp Ringed Color Swatches (White clearly visible on light surfaces!) */}
          <div className="flex items-center gap-1.5 px-1">
            {TEXT_COLORS.map((hex) => {
              const active = item.color.toLowerCase() === hex.toLowerCase()
              const isLight = hex === '#f4f4f6'
              return (
                <button
                  key={hex}
                  type="button"
                  onClick={() => onUpdate({ color: hex })}
                  title={hex}
                  className={`h-5 w-5 cursor-pointer rounded-full transition-transform hover:scale-115 ${
                    active ? 'ring-2 ring-[var(--accent)] ring-offset-2 ring-offset-[var(--bg-material)]' : ''
                  }`}
                  style={{
                    backgroundColor: hex,
                    boxShadow: isLight
                      ? 'inset 0 0 0 1.25px rgba(15, 23, 42, 0.35)'
                      : 'inset 0 0 0 1px rgba(255, 255, 255, 0.18)'
                  }}
                />
              )
            })}
          </div>

          <span className="mx-0.5 h-5 w-px bg-[var(--border-subtle)]" />

          <button
            type="button"
            onClick={() =>
              onUpdate({
                bgColor: item.bgColor === 'transparent' ? 'rgba(20, 20, 26, 0.82)' : 'transparent'
              })
            }
            title="Toggle card background"
            className={`flex h-8 cursor-pointer items-center rounded-lg px-2.5 text-[11.5px] font-semibold transition-colors ${
              item.bgColor !== 'transparent'
                ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
            }`}
          >
            BG
          </button>

          <button
            type="button"
            onClick={onDelete}
            title="Delete Text Box"
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-rose-500 transition-colors hover:bg-rose-500/15"
          >
            <Trash2 className="h-4 w-4" strokeWidth={2} />
          </button>
        </div>
      )}

      {/* Full-Width Stylus-Friendly Top Drag Bar (grab anywhere along top to move cleanly!) */}
      {showControls && (
        <div
          onContextMenu={(e) => e.preventDefault()}
          onPointerDown={startDrag('move')}
          style={{ touchAction: 'none' }}
          title="Drag anywhere on this bar to move Text Box"
          className="flex h-7 w-full cursor-grab items-center justify-center rounded-t-[10px] border-b border-[var(--accent)]/25 bg-[var(--accent)]/12 select-none active:cursor-grabbing"
        >
          <span className="h-1 w-10 rounded-full bg-[var(--accent)]/65" />
        </div>
      )}

      {/* Editable Textarea (supports clean Enter newlines & RTL/LTR auto direction) */}
      <textarea
        ref={textareaRef}
        dir="auto"
        value={item.text}
        readOnly={!interactive}
        placeholder={showControls ? 'Type note...' : ''}
        onFocus={() => {
          if (interactive) setSelected(true)
        }}
        onChange={(e) => onUpdate({ text: e.target.value })}
        style={{
          fontFamily: item.fontFamily,
          fontSize: `${item.fontSize * zoom}px`,
          fontWeight: item.bold ? 700 : 400,
          fontStyle: item.italic ? 'italic' : 'normal',
          textDecoration: item.underline ? 'underline' : 'none',
          textAlign: item.align,
          color: item.color,
          backgroundColor: item.bgColor,
          minHeight: Math.max(36, item.h * zoom - (showControls ? 28 : 0))
        }}
        className={`block h-full w-full resize-none px-2.5 py-2 leading-snug outline-none placeholder:text-[var(--text-muted)]/60 ${
          showControls ? 'rounded-b-[10px]' : 'rounded-xl'
        }`}
      />

      {/* Large Stylus-Friendly 4-Corner Resize Handles (28x28px hit zone, 14x14px crisp dot) */}
      {showControls &&
        (['nw', 'ne', 'sw', 'se'] as const).map((corner) => (
          <div
            key={corner}
            onContextMenu={(e) => e.preventDefault()}
            onPointerDown={startDrag(corner)}
            style={{ touchAction: 'none' }}
            title="Drag corner to resize"
            className={`absolute z-20 flex h-7 w-7 items-center justify-center ${
              corner === 'nw'
                ? '-left-3.5 -top-3.5 cursor-nwse-resize'
                : corner === 'ne'
                  ? '-right-3.5 -top-3.5 cursor-nesw-resize'
                  : corner === 'sw'
                    ? '-bottom-3.5 -left-3.5 cursor-nesw-resize'
                    : '-bottom-3.5 -right-3.5 cursor-nwse-resize'
            }`}
          >
            <span className="h-3.5 w-3.5 rounded-full border-2 border-white bg-[var(--accent)] shadow-md" />
          </div>
        ))}
    </div>
  )
}

/* ============================================================================
   2. MATH & CHEMISTRY EQUATION NODE (KaTeX + mhchem — 100% Offline!)
   ============================================================================ */

function MathBoxNode({
  item,
  zoom,
  interactive,
  onUpdate,
  onDelete
}: {
  item: MathBoxItem
  zoom: number
  interactive: boolean
  onUpdate: (patch: Partial<MathBoxItem>) => void
  onDelete: () => void
}) {
  const [editing, setEditing] = useState(false)
  const nodeRef = useRef<HTMLDivElement | null>(null)
  const dragRef = useRef<{ sx: number; sy: number; ox: number; oy: number } | null>(null)

  useEffect(() => {
    if (!interactive) setEditing(false)
  }, [interactive])

  useEffect(() => {
    const onSelectObj = (e: Event) => {
      const detail = (e as CustomEvent<{ id?: string }>).detail
      setEditing(detail?.id === item.id)
    }
    window.addEventListener('notify:select-object', onSelectObj)
    return () => window.removeEventListener('notify:select-object', onSelectObj)
  }, [item.id])

  useEffect(() => {
    if (!editing) return
    const onDeselect = () => setEditing(false)
    const onWindowDown = (e: PointerEvent) => {
      if (nodeRef.current && !nodeRef.current.contains(e.target as Node)) {
        setEditing(false)
      }
    }
    window.addEventListener('notify:deselect-objects', onDeselect)
    window.addEventListener('pointerdown', onWindowDown, true)
    return () => {
      window.removeEventListener('notify:deselect-objects', onDeselect)
      window.removeEventListener('pointerdown', onWindowDown, true)
    }
  }, [editing])

  const html = useMemo(() => {
    try {
      return katex.renderToString(item.latex || '\\text{Click to edit equation}', {
        displayMode: item.displayMode,
        throwOnError: false,
        strict: false
      })
    } catch {
      return item.latex
    }
  }, [item.displayMode, item.latex])

  const showEditor = interactive && editing

  return (
    <div
      ref={nodeRef}
      style={{
        left: item.x * zoom,
        top: item.y * zoom,
        zIndex: showEditor ? 45 : item.zIndex,
        touchAction: interactive ? 'none' : undefined
      }}
      onPointerDown={(e) => {
        if (!interactive) return
        e.stopPropagation()
        if (editing) return
        e.currentTarget.setPointerCapture(e.pointerId)
        dragRef.current = { sx: e.clientX, sy: e.clientY, ox: item.x, oy: item.y }
      }}
      onPointerMove={(e) => {
        const d = dragRef.current
        if (!d) return
        e.stopPropagation()
        onUpdate({
          x: Math.round(d.ox + (e.clientX - d.sx) / zoom),
          y: Math.round(d.oy + (e.clientY - d.sy) / zoom)
        })
      }}
      onPointerUp={() => {
        dragRef.current = null
      }}
      onDoubleClick={(e) => {
        if (!interactive) return
        e.stopPropagation()
        setEditing(true)
      }}
      className={`absolute ${interactive ? 'pointer-events-auto' : 'pointer-events-none'}`}
    >
      <div
        onClick={() => {
          if (interactive) setEditing(true)
        }}
        style={{ color: item.color, fontSize: `${item.fontSize * zoom}px` }}
        className={`rounded-xl px-3 py-1.5 transition-all ${
          showEditor
            ? 'cursor-pointer bg-[var(--bg-surface)] ring-2 ring-[var(--accent)]'
            : interactive
              ? 'cursor-grab hover:bg-[var(--bg-hover)] hover:ring-1 hover:ring-[var(--accent)]/60 active:cursor-grabbing'
              : ''
        }`}
        dangerouslySetInnerHTML={{ __html: html }}
      />

      {showEditor && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="notify-material absolute left-0 top-full z-50 mt-2 w-80 rounded-2xl p-3.5 text-[12px] shadow-xl"
        >
          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              LaTeX Math &amp; Chemistry (mhchem)
            </span>
            <button
              type="button"
              onClick={onDelete}
              title="Delete Equation"
              className="rounded p-1 text-rose-400 hover:bg-rose-500/15"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>

          <textarea
            autoFocus
            rows={2}
            value={item.latex}
            onChange={(e) => onUpdate({ latex: e.target.value })}
            placeholder="\ce{Zn + Cu^{2+} -> Zn^{2+} + Cu}"
            className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] p-2 font-mono text-[12px] text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
          />

          <div className="mt-2 flex flex-wrap gap-1">
            {MATH_SNIPPETS.map((s) => (
              <button
                key={s.label}
                type="button"
                onClick={() => onUpdate({ latex: s.code })}
                className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-0.5 font-mono text-[10px] text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--text-primary)]"
              >
                {s.label}
              </button>
            ))}
          </div>

          <div className="mt-2.5 flex items-center justify-between border-t border-[var(--border-subtle)] pt-2">
            <div className="flex items-center gap-1">
              {TEXT_COLORS.slice(0, 5).map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => onUpdate({ color: hex })}
                  className="h-4 w-4 rounded-full border border-white/25"
                  style={{ backgroundColor: hex }}
                />
              ))}
            </div>
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="rounded-lg bg-[var(--accent)] px-3 py-1 text-[11px] font-semibold text-[var(--accent-fg)]"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

/* ============================================================================
   3. MINIMALIST RESIZABLE STICKY NOTE NODE
   ============================================================================ */

function StickyNoteNode({
  item,
  zoom,
  interactive,
  onUpdate,
  onDelete
}: {
  item: StickyNoteItem
  zoom: number
  interactive: boolean
  onUpdate: (patch: Partial<StickyNoteItem>) => void
  onDelete: () => void
}) {
  const [selected, setSelected] = useState(false)
  const nodeRef = useRef<HTMLDivElement | null>(null)
  const dragRef = useRef<{
    mode: 'move' | 'resize'
    sx: number
    sy: number
    ox: number
    oy: number
    ow: number
    oh: number
  } | null>(null)
  const isDarkNote = item.color === '#27272a'

  useEffect(() => {
    if (!interactive) setSelected(false)
  }, [interactive])

  useEffect(() => {
    const onSelectObj = (e: Event) => {
      const detail = (e as CustomEvent<{ id?: string }>).detail
      setSelected(detail?.id === item.id)
    }
    window.addEventListener('notify:select-object', onSelectObj)
    return () => window.removeEventListener('notify:select-object', onSelectObj)
  }, [item.id])

  useEffect(() => {
    if (!selected) return
    const onDeselect = () => setSelected(false)
    const onWindowDown = (e: PointerEvent) => {
      if (nodeRef.current && !nodeRef.current.contains(e.target as Node)) {
        setSelected(false)
      }
    }
    window.addEventListener('notify:deselect-objects', onDeselect)
    window.addEventListener('pointerdown', onWindowDown, true)
    return () => {
      window.removeEventListener('notify:deselect-objects', onDeselect)
      window.removeEventListener('pointerdown', onWindowDown, true)
    }
  }, [selected])

  const startDrag = (mode: 'move' | 'resize') => (e: React.PointerEvent) => {
    if (!interactive) return
    e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId)
    setSelected(true)
    dragRef.current = {
      mode,
      sx: e.clientX,
      sy: e.clientY,
      ox: item.x,
      oy: item.y,
      ow: item.w,
      oh: item.h
    }
  }

  const onMove = (e: React.PointerEvent) => {
    const d = dragRef.current
    if (!d) return
    e.stopPropagation()
    const dx = (e.clientX - d.sx) / zoom
    const dy = (e.clientY - d.sy) / zoom
    if (d.mode === 'move') {
      onUpdate({
        x: Math.round(d.ox + dx),
        y: Math.round(d.oy + dy)
      })
    } else {
      onUpdate({
        w: Math.max(180, Math.round(d.ow + dx)),
        h: Math.max(130, Math.round(d.oh + dy))
      })
    }
  }

  const showControls = interactive && selected

  if (item.collapsed) {
    return (
      <button
        type="button"
        style={{
          left: item.x * zoom,
          top: item.y * zoom,
          backgroundColor: item.color,
          zIndex: item.zIndex,
          touchAction: interactive ? 'none' : undefined
        }}
        onContextMenu={(e) => {
          if (interactive) e.preventDefault()
        }}
        onPointerDown={interactive ? startDrag('move') : undefined}
        onPointerMove={interactive ? onMove : undefined}
        onPointerUp={() => (dragRef.current = null)}
        onClick={(e) => {
          if (!interactive) return
          e.stopPropagation()
          onUpdate({ collapsed: false })
        }}
        title="Expand Sticky Note"
        className={`absolute flex h-9 items-center gap-1.5 rounded-full px-3 shadow-md ring-1 ring-black/15 transition-transform ${
          interactive ? 'pointer-events-auto cursor-pointer hover:scale-105' : 'pointer-events-none'
        }`}
      >
        <StickyNote className={`h-4 w-4 ${isDarkNote ? 'text-white' : 'text-neutral-800'}`} />
        <span className={`max-w-[90px] truncate text-[11px] font-semibold ${isDarkNote ? 'text-white' : 'text-neutral-800'}`}>
          {item.text.trim() || 'Note'}
        </span>
      </button>
    )
  }

  return (
    <div
      ref={nodeRef}
      style={{
        left: item.x * zoom,
        top: item.y * zoom,
        width: Math.max(180, item.w) * zoom,
        height: Math.max(130, item.h) * zoom,
        backgroundColor: item.color,
        zIndex: showControls ? 42 : item.zIndex
      }}
      onPointerDown={(e) => {
        if (!interactive) return
        e.stopPropagation()
        setSelected(true)
      }}
      className={`group/sticky absolute flex flex-col overflow-hidden rounded-2xl shadow-[0_10px_26px_-8px_rgba(0,0,0,0.28)] ${
        interactive ? 'pointer-events-auto' : 'pointer-events-none'
      } ${showControls ? 'ring-2 ring-[var(--accent)]' : 'ring-1 ring-black/12'}`}
    >
      {/* Header Controls — ONLY visible in Select/Lasso mode */}
      {interactive && (
        <div
          onPointerDown={startDrag('move')}
          onPointerMove={onMove}
          onPointerUp={() => (dragRef.current = null)}
          style={{ touchAction: 'none' }}
          className="flex h-9 shrink-0 cursor-grab items-center justify-between px-3 active:cursor-grabbing"
        >
          <div className="flex items-center gap-1.5">
            {['#fef3c7', '#dcfce7', '#e0e7ff', '#fce7f3', '#e0f2fe', '#27272a'].map((hex) => (
              <button
                key={hex}
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => onUpdate({ color: hex })}
                className={`h-4 w-4 cursor-pointer rounded-full border border-black/20 transition-transform hover:scale-115 ${
                  item.color === hex ? 'ring-1 ring-black/50 ring-offset-1' : ''
                }`}
                style={{ backgroundColor: hex }}
              />
            ))}
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => onUpdate({ collapsed: true })}
              title="Minimize to Pill"
              className={`flex h-7 w-7 cursor-pointer items-center justify-center rounded-md hover:bg-black/10 ${isDarkNote ? 'text-white/85' : 'text-neutral-700'}`}
            >
              <Minimize2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={onDelete}
              title="Delete Note"
              className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-rose-600 hover:bg-black/10"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      <textarea
        dir="auto"
        value={item.text}
        readOnly={!interactive}
        onChange={(e) => onUpdate({ text: e.target.value })}
        placeholder={interactive ? 'Write a quick note...' : ''}
        className={`min-h-0 flex-1 resize-none bg-transparent px-3.5 pb-4 text-[13.5px] font-medium leading-relaxed outline-none ${
          interactive ? 'pt-1' : 'pt-3.5'
        } ${
          isDarkNote
            ? 'text-zinc-100 placeholder:text-zinc-400'
            : 'text-neutral-900 placeholder:text-neutral-600/60'
        }`}
      />

      {/* Large Stylus-Friendly Bottom-Right Corner Resize Handle (ONLY in Select mode) */}
      {interactive && (
        <div
          onPointerDown={startDrag('resize')}
          onPointerMove={onMove}
          onPointerUp={() => (dragRef.current = null)}
          style={{ touchAction: 'none' }}
          title="Drag to resize note"
          className="absolute bottom-0 right-0 flex h-8 w-8 cursor-nwse-resize items-end justify-end p-2 opacity-60 transition-opacity hover:opacity-100"
        >
          <span
            className={`h-3 w-3 rounded-br-sm border-b-2 border-r-2 ${
              isDarkNote ? 'border-white/80' : 'border-neutral-700/80'
            }`}
          />
        </div>
      )}
    </div>
  )
}

/* ============================================================================
   4. IMAGE / DIAGRAM NODE
   ============================================================================ */

type ResizeCorner = 'nw' | 'ne' | 'sw' | 'se'

function ImageNode({
  item,
  pageId,
  relDir,
  notebookId,
  zoom,
  interactive,
  onUpdate,
  onDuplicate,
  onTransferToPage,
  onDelete
}: {
  item: ImageItem
  pageId: string
  relDir: string
  notebookId: string
  zoom: number
  interactive: boolean
  onUpdate: (patch: Partial<ImageItem>) => void
  onDuplicate: () => void
  onTransferToPage: (targetPageId: string, nextX: number, nextY: number) => void
  onDelete: () => void
}) {
  const [selected, setSelected] = useState(false)
  const [ghostPos, setGhostPos] = useState<{ left: number; top: number } | null>(null)
  const nodeRef = useRef<HTMLDivElement | null>(null)
  const dragRef = useRef<{
    mode: 'move' | ResizeCorner
    sx: number
    sy: number
    ox: number
    oy: number
    ow: number
    oh: number
    grabOffsetX: number
    grabOffsetY: number
    moved: boolean
  } | null>(null)

  const url = buildAssetUrl(relDir, notebookId, 'assets', item.assetFileName)

  useEffect(() => {
    if (!interactive) {
      setSelected(false)
      setGhostPos(null)
      dragRef.current = null
    }
  }, [interactive])

  useEffect(() => {
    const onSelectObj = (e: Event) => {
      const detail = (e as CustomEvent<{ id?: string }>).detail
      setSelected(detail?.id === item.id)
    }
    window.addEventListener('notify:select-object', onSelectObj)
    return () => window.removeEventListener('notify:select-object', onSelectObj)
  }, [item.id])

  // Auto-deselect whenever user starts writing, selects a non-lasso tool, presses Escape, or clicks outside!
  useEffect(() => {
    if (!selected) return
    const onDeselect = () => setSelected(false)
    const onWindowDown = (e: PointerEvent) => {
      if (nodeRef.current && !nodeRef.current.contains(e.target as Node)) {
        setSelected(false)
      }
    }
    window.addEventListener('notify:deselect-objects', onDeselect)
    window.addEventListener('pointerdown', onWindowDown, true)
    return () => {
      window.removeEventListener('notify:deselect-objects', onDeselect)
      window.removeEventListener('pointerdown', onWindowDown, true)
    }
  }, [selected])

  const selectThisImage = () => {
    if (!interactive) return
    setSelected(true)
  }

  const startDrag = (mode: 'move' | ResizeCorner) => (e: React.PointerEvent) => {
    if (!interactive) return
    e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId)
    selectThisImage()
    const rect = nodeRef.current?.getBoundingClientRect()
    dragRef.current = {
      mode,
      sx: e.clientX,
      sy: e.clientY,
      ox: item.x,
      oy: item.y,
      ow: item.w,
      oh: item.h,
      grabOffsetX: rect ? e.clientX - rect.left : (item.w * zoom) / 2,
      grabOffsetY: rect ? e.clientY - rect.top : (item.h * zoom) / 2,
      moved: false
    }
  }

  const wPx = item.w * zoom
  const hPx = item.h * zoom

  return (
    <>
      <div
        ref={nodeRef}
        style={{
          left: item.x * zoom,
          top: item.y * zoom,
          width: wPx,
          height: hPx,
          zIndex: interactive && selected ? 45 : item.zIndex,
          opacity: ghostPos ? 0.18 : 1,
          touchAction: interactive ? 'none' : undefined
        }}
        onContextMenu={(e) => {
          if (interactive) e.preventDefault()
        }}
        onPointerDown={interactive ? startDrag('move') : undefined}
        onPointerMove={(e) => {
          const d = dragRef.current
          if (!d) return
          e.stopPropagation()
          const dxPx = e.clientX - d.sx
          const dyPx = e.clientY - d.sy
          if (Math.abs(dxPx) > 4 || Math.abs(dyPx) > 4) d.moved = true

          if (d.mode === 'move') {
            if (d.moved) {
              // Lift image into top-level fixed portal ABOVE all pages — never clipped, floats upward smoothly!
              setGhostPos({
                left: e.clientX - d.grabOffsetX,
                top: e.clientY - d.grabOffsetY
              })
            }
            return
          }

          const dx = dxPx / zoom
          const dy = dyPx / zoom
          const ratio = d.ow / Math.max(1, d.oh)
          const free = e.shiftKey
          let nextX = d.ox
          let nextY = d.oy
          let nextW = d.ow
          let nextH = d.oh

          if (d.mode === 'se') {
            nextW = Math.max(48, Math.round(d.ow + dx))
            nextH = free ? Math.max(36, Math.round(d.oh + dy)) : Math.max(36, Math.round(nextW / ratio))
          } else if (d.mode === 'sw') {
            nextW = Math.max(48, Math.round(d.ow - dx))
            nextH = free ? Math.max(36, Math.round(d.oh + dy)) : Math.max(36, Math.round(nextW / ratio))
            nextX = Math.round(d.ox + (d.ow - nextW))
          } else if (d.mode === 'ne') {
            nextW = Math.max(48, Math.round(d.ow + dx))
            nextH = free ? Math.max(36, Math.round(d.oh - dy)) : Math.max(36, Math.round(nextW / ratio))
            nextY = Math.round(d.oy + (d.oh - nextH))
          } else if (d.mode === 'nw') {
            nextW = Math.max(48, Math.round(d.ow - dx))
            nextH = free ? Math.max(36, Math.round(d.oh - dy)) : Math.max(36, Math.round(nextW / ratio))
            nextX = Math.round(d.ox + (d.ow - nextW))
            nextY = Math.round(d.oy + (d.oh - nextH))
          }

          onUpdate({ x: nextX, y: nextY, w: nextW, h: nextH })
        }}
        onPointerUp={(e) => {
          const d = dragRef.current
          dragRef.current = null
          setGhostPos(null)
          if (!d || d.mode !== 'move' || !d.moved) return

          // Exact visual drop top-left in viewport coords (NEVER shifted or auto-centered!)
          const dropLeftPx = e.clientX - d.grabOffsetX
          const dropTopPx = e.clientY - d.grabOffsetY

          const stack = document.elementsFromPoint(e.clientX, e.clientY)
          const pageEl = stack.find((el) => el instanceof HTMLElement && el.dataset.pageId) as
            | HTMLElement
            | undefined
          const targetPageId = pageEl?.dataset.pageId

          if (pageEl && targetPageId && targetPageId !== pageId) {
            const rect = pageEl.getBoundingClientRect()
            const exactX = Math.round((dropLeftPx - rect.left) / zoom)
            const exactY = Math.round((dropTopPx - rect.top) / zoom)
            onTransferToPage(targetPageId, exactX, exactY)
          } else {
            onUpdate({
              x: Math.round(d.ox + (e.clientX - d.sx) / zoom),
              y: Math.round(d.oy + (e.clientY - d.sy) / zoom)
            })
          }
        }}
        onPointerCancel={() => {
          dragRef.current = null
          setGhostPos(null)
        }}
        onClick={(e) => {
          e.stopPropagation()
          selectThisImage()
        }}
        className={`absolute select-none ${
          interactive ? 'pointer-events-auto cursor-move' : 'pointer-events-none'
        } ${
          interactive && !selected && !ghostPos
            ? 'hover:ring-2 hover:ring-dashed hover:ring-[var(--accent)]/75'
            : ''
        }`}
      >
        {/* Noteastic-Style Crisp Dashed Border + Light Translucent Placement Mat while Selected */}
        {interactive && selected && !ghostPos && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -inset-2 -z-10 rounded-xl border-2 border-dashed border-[var(--accent)] bg-[var(--accent)]/12 shadow-[0_0_0_1px_rgba(255,255,255,0.65),0_8px_24px_-8px_rgba(0,0,0,0.22)]"
          />
        )}

        <img
          src={url}
          alt="Embedded diagram"
          draggable={false}
          style={{
            // Semi-transparent while placing/selected so page text & ink underneath remain clearly visible!
            // Turns 100% solid opaque as soon as placed / switched to Pen.
            opacity: interactive && selected ? item.opacity * 0.7 : item.opacity,
            borderRadius: item.borderRadius
          }}
          className="h-full w-full object-contain transition-opacity duration-150"
        />

        {interactive && selected && !ghostPos && (
          <>
            {/* Screenshot-Exact Floating Action Pill: Cut | Copy | Duplicate | Delete */}
            <div
              onPointerDown={(e) => e.stopPropagation()}
              style={{ touchAction: 'none' }}
              className="notify-material absolute -top-13 left-1/2 z-50 flex -translate-x-1/2 items-center gap-1 rounded-xl px-2 py-1.5 shadow-xl"
            >
              <button
                type="button"
                title="Cut Image"
                onClick={() => {
                  const { id: _id, ...rest } = item
                  setCopiedImage(rest)
                  onDelete()
                  toast.success('Image cut (Ctrl+V to paste)')
                }}
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]"
              >
                <Scissors className="h-4 w-4" strokeWidth={1.9} />
              </button>

              <button
                type="button"
                title="Copy Image"
                onClick={() => {
                  const { id: _id, ...rest } = item
                  setCopiedImage(rest)
                  toast.success('Image copied (Ctrl+V to paste)')
                }}
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]"
              >
                <Copy className="h-4 w-4" strokeWidth={1.9} />
              </button>

              <button
                type="button"
                title="Duplicate Image"
                onClick={onDuplicate}
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]"
              >
                <CopyPlus className="h-4 w-4" strokeWidth={1.9} />
              </button>

              <span className="mx-0.5 h-4 w-px bg-[var(--border-strong)]" />

              <button
                type="button"
                title="Delete Image"
                onClick={onDelete}
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-rose-500 transition-colors hover:bg-rose-500/15"
              >
                <Trash2 className="h-4 w-4" strokeWidth={1.9} />
              </button>
            </div>

            {/* Large Stylus-Friendly 4-Corner Smooth Resize Handles */}
            {(['nw', 'ne', 'sw', 'se'] as const).map((corner) => (
              <div
                key={corner}
                onPointerDown={startDrag(corner)}
                style={{ touchAction: 'none' }}
                className={`absolute z-20 flex h-7 w-7 items-center justify-center ${
                  corner === 'nw'
                    ? '-left-3.5 -top-3.5 cursor-nwse-resize'
                    : corner === 'ne'
                      ? '-right-3.5 -top-3.5 cursor-nesw-resize'
                      : corner === 'sw'
                        ? '-bottom-3.5 -left-3.5 cursor-nesw-resize'
                        : '-bottom-3.5 -right-3.5 cursor-nwse-resize'
                }`}
              >
                <span className="h-3.5 w-3.5 rounded-full border-2 border-white bg-[var(--accent)] shadow-md" />
              </div>
            ))}
          </>
        )}
      </div>

      {/* Lifted Fixed-Position Portal Ghost — translucent with crisp dashed border so target page text stays visible! */}
      {ghostPos &&
        createPortal(
          <div
            style={{
              position: 'fixed',
              left: ghostPos.left - 8,
              top: ghostPos.top - 8,
              width: wPx + 16,
              height: hPx + 16,
              zIndex: 9999,
              padding: 8,
              transform: 'scale(1.015) translateY(-4px)',
              pointerEvents: 'none',
              borderRadius: item.borderRadius + 6,
              border: '2px dashed var(--accent)',
              backgroundColor: 'color-mix(in srgb, var(--accent) 14%, rgba(255,255,255,0.35))',
              boxShadow: '0 24px 48px -12px rgba(0,0,0,0.36)'
            }}
          >
            <img
              src={url}
              alt=""
              draggable={false}
              style={{ opacity: item.opacity * 0.74, borderRadius: item.borderRadius }}
              className="h-full w-full object-contain"
            />
          </div>,
          document.body
        )}
    </>
  )
}

/* ============================================================================
   5. PAGE-ANCHORED VOICE NOTE PIN
   ============================================================================ */

function AudioPinNode({
  item,
  relDir,
  notebookId,
  zoom,
  onUpdate,
  onDelete
}: {
  item: AudioPinItem
  relDir: string
  notebookId: string
  zoom: number
  onUpdate: (patch: Partial<AudioPinItem>) => void
  onDelete: () => void
}) {
  const [open, setOpen] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(1)
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const url = buildAssetUrl(relDir, notebookId, 'audio', item.audioFileName)

  const togglePlay = () => {
    const el = audioRef.current
    if (!el) return
    if (playing) {
      el.pause()
      setPlaying(false)
    } else {
      el.playbackRate = speed
      void el.play()
      setPlaying(true)
    }
  }

  return (
    <div
      style={{ left: item.x * zoom, top: item.y * zoom, zIndex: 30 }}
      onPointerDown={(e) => e.stopPropagation()}
      className="pointer-events-auto absolute"
    >
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="notify-glass flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] hover:border-[var(--accent)]"
      >
        <Volume2 className="h-3.5 w-3.5 text-[var(--accent)]" />
        <span className="max-w-[100px] truncate">{item.label}</span>
      </button>

      {open && (
        <div className="notify-glass absolute left-0 top-full z-50 mt-1.5 w-60 rounded-xl p-3 text-[12px]">
          <audio
            ref={audioRef}
            src={url}
            onEnded={() => setPlaying(false)}
            className="hidden"
          />
          <div className="flex items-center justify-between gap-2">
            <input
              type="text"
              value={item.label}
              onChange={(e) => onUpdate({ label: e.target.value })}
              className="min-w-0 flex-1 rounded bg-[var(--bg-canvas)] px-2 py-1 text-[12px] text-[var(--text-primary)]"
            />
            <button
              type="button"
              onClick={onDelete}
              className="rounded p-1 text-rose-400 hover:bg-rose-500/15"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="mt-2.5 flex items-center justify-between">
            <button
              type="button"
              onClick={togglePlay}
              className="flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3 py-1 text-[11px] font-semibold text-[var(--accent-fg)]"
            >
              {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              {playing ? 'Pause' : 'Play'}
            </button>

            <button
              type="button"
              onClick={() => {
                const speeds = [0.75, 1, 1.25, 1.5, 2]
                const next = speeds[(speeds.indexOf(speed) + 1) % speeds.length]
                setSpeed(next)
                if (audioRef.current) audioRef.current.playbackRate = next
              }}
              className="rounded-lg border border-[var(--border-subtle)] px-2 py-1 font-mono text-[11px] text-[var(--text-secondary)] tabular-nums"
            >
              {speed}x
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

/* ============================================================================
   MAIN OBJECTS LAYER
   ============================================================================ */

export function ObjectsLayer({
  pageId,
  relDir,
  notebookId,
  zoom,
  layer = 'all'
}: ObjectsLayerProps) {
  const pageData = useAnnotationStore((s) => s.pages[pageId])
  const mutatePage = useAnnotationStore((s) => s.mutatePage)
  const activeTool = useToolStore((s) => s.activeTool)
  const activeColor = useToolStore((s) => s.activeColor)
  // Objects can ONLY be selected, moved, resized, or edited in Select/Lasso (or Text) mode!
  // Switching back to Pen/Highlighter/Eraser/etc. immediately deselects & locks all objects.
  const isSelectMode = activeTool === 'lasso' || activeTool === 'text'
  const showImages = layer === 'all' || layer === 'images'
  const showForeground = layer === 'all' || layer === 'foreground'

  // Clicking anywhere when Text tool is active creates a fresh editable TextBox right there!
  const handleCanvasClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!showForeground || activeTool !== 'text') return
    const rect = e.currentTarget.getBoundingClientRect()
    const x = Math.round((e.clientX - rect.left) / zoom)
    const y = Math.round((e.clientY - rect.top) / zoom)
    const id = `tb_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`
    const item: TextBoxItem = {
      id,
      x,
      y,
      w: 300,
      h: 96,
      text: '',
      fontFamily: '"Plus Jakarta Sans Variable", sans-serif',
      fontSize: 16,
      bold: false,
      italic: false,
      underline: false,
      align: 'left',
      color: activeColor,
      bgColor: 'transparent',
      zIndex: 10
    }
    mutatePage(pageId, (prev) => ({
      ...prev,
      textBoxes: [...prev.textBoxes, item]
    }))
    useToolStore.getState().setActiveToolSilent('lasso')
    requestAnimationFrame(() => {
      window.dispatchEvent(new CustomEvent('notify:select-object', { detail: { id } }))
    })
  }

  // Placed images sit BELOW InkLayer (z-[5]) when writing so all ink flows cleanly ABOVE them,
  // and elevate ABOVE InkLayer (z-[15]) in Select/Lasso mode so they can be selected & moved!
  const layerZ =
    layer === 'images' ? (isSelectMode ? 'z-[15]' : 'z-[5]') : 'z-[16]'

  return (
    <div
      onClick={handleCanvasClick}
      className={`absolute inset-0 ${layerZ} ${
        showForeground && activeTool === 'text' ? 'pointer-events-auto cursor-text' : 'pointer-events-none'
      }`}
    >
      {showImages &&
        pageData?.images.map((img) => (
        <ImageNode
          key={img.id}
          item={img}
          pageId={pageId}
          relDir={relDir}
          notebookId={notebookId}
          zoom={zoom}
          interactive={isSelectMode}
          onUpdate={(patch) =>
            mutatePage(pageId, (prev) => ({
              ...prev,
              images: prev.images.map((x) => (x.id === img.id ? { ...x, ...patch } : x))
            }))
          }
          onDuplicate={() =>
            mutatePage(pageId, (prev) => ({
              ...prev,
              images: [
                ...prev.images,
                {
                  ...img,
                  id: `im_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
                  x: img.x + 24,
                  y: img.y + 24
                }
              ]
            }))
          }
          onTransferToPage={(targetPageId, nextX, nextY) => {
            mutatePage(pageId, (prev) => ({
              ...prev,
              images: prev.images.filter((x) => x.id !== img.id)
            }))
            mutatePage(targetPageId, (prev) => ({
              ...prev,
              images: [
                ...prev.images,
                {
                  ...img,
                  id: `im_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
                  x: nextX,
                  y: nextY
                }
              ]
            }))
            toast.success('Moved image to target page')
          }}
          onDelete={() =>
            mutatePage(pageId, (prev) => ({
              ...prev,
              images: prev.images.filter((x) => x.id !== img.id)
            }))
          }
        />
      ))}

      {showForeground &&
        pageData?.textBoxes.map((tb) => (
        <TextBoxNode
          key={tb.id}
          item={tb}
          zoom={zoom}
          interactive={isSelectMode}
          onUpdate={(patch) =>
            mutatePage(pageId, (prev) => ({
              ...prev,
              textBoxes: prev.textBoxes.map((x) => (x.id === tb.id ? { ...x, ...patch } : x))
            }))
          }
          onDelete={() =>
            mutatePage(pageId, (prev) => ({
              ...prev,
              textBoxes: prev.textBoxes.filter((x) => x.id !== tb.id)
            }))
          }
        />
      ))}

      {showForeground &&
        pageData?.mathBoxes.map((mb) => (
        <MathBoxNode
          key={mb.id}
          item={mb}
          zoom={zoom}
          interactive={isSelectMode}
          onUpdate={(patch) =>
            mutatePage(pageId, (prev) => ({
              ...prev,
              mathBoxes: prev.mathBoxes.map((x) => (x.id === mb.id ? { ...x, ...patch } : x))
            }))
          }
          onDelete={() =>
            mutatePage(pageId, (prev) => ({
              ...prev,
              mathBoxes: prev.mathBoxes.filter((x) => x.id !== mb.id)
            }))
          }
        />
      ))}

      {showForeground &&
        pageData?.stickyNotes.map((sn) => (
        <StickyNoteNode
          key={sn.id}
          item={sn}
          zoom={zoom}
          interactive={isSelectMode}
          onUpdate={(patch) =>
            mutatePage(pageId, (prev) => ({
              ...prev,
              stickyNotes: prev.stickyNotes.map((x) => (x.id === sn.id ? { ...x, ...patch } : x))
            }))
          }
          onDelete={() =>
            mutatePage(pageId, (prev) => ({
              ...prev,
              stickyNotes: prev.stickyNotes.filter((x) => x.id !== sn.id)
            }))
          }
        />
      ))}

      {showForeground &&
        pageData?.audioPins.map((ap) => (
        <AudioPinNode
          key={ap.id}
          item={ap}
          relDir={relDir}
          notebookId={notebookId}
          zoom={zoom}
          onUpdate={(patch) =>
            mutatePage(pageId, (prev) => ({
              ...prev,
              audioPins: prev.audioPins.map((x) => (x.id === ap.id ? { ...x, ...patch } : x))
            }))
          }
          onDelete={() =>
            mutatePage(pageId, (prev) => ({
              ...prev,
              audioPins: prev.audioPins.filter((x) => x.id !== ap.id)
            }))
          }
        />
      ))}
    </div>
  )
}
