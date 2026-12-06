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
  GripHorizontal,
  Italic,
  Minimize2,
  Pause,
  Play,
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
   1. TEXT BOX NODE (4-Corner Scaling + Local Windows Fonts + Bidirectional RTL)
   ============================================================================ */

function TextBoxNode({
  item,
  zoom,
  onUpdate,
  onDelete
}: {
  item: TextBoxItem
  zoom: number
  onUpdate: (patch: Partial<TextBoxItem>) => void
  onDelete: () => void
}) {
  const [focused, setFocused] = useState(false)
  const [localFonts, setLocalFonts] = useState<string[]>([])
  const dragRef = useRef<{
    mode: 'move' | 'nw' | 'ne' | 'sw' | 'se'
    sx: number
    sy: number
    ox: number
    oy: number
    ow: number
    oh: number
  } | null>(null)

  const startDrag = (mode: 'move' | 'nw' | 'ne' | 'sw' | 'se') => (e: React.PointerEvent) => {
    e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId)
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
      onUpdate({ w: Math.max(90, Math.round(d.ow + dx)), h: Math.max(40, Math.round(d.oh + dy)) })
    } else if (d.mode === 'sw') {
      const nextW = Math.max(90, Math.round(d.ow - dx))
      onUpdate({ x: Math.round(d.ox + (d.ow - nextW)), w: nextW, h: Math.max(40, Math.round(d.oh + dy)) })
    } else if (d.mode === 'ne') {
      const nextH = Math.max(40, Math.round(d.oh - dy))
      onUpdate({ y: Math.round(d.oy + (d.oh - nextH)), w: Math.max(90, Math.round(d.ow + dx)), h: nextH })
    } else if (d.mode === 'nw') {
      const nextW = Math.max(90, Math.round(d.ow - dx))
      const nextH = Math.max(40, Math.round(d.oh - dy))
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

  return (
    <div
      style={{
        left: item.x * zoom,
        top: item.y * zoom,
        width: item.w * zoom,
        minHeight: item.h * zoom,
        zIndex: focused ? 40 : item.zIndex
      }}
      onPointerDown={(e) => e.stopPropagation()}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onFocus={() => setFocused(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setFocused(false)
        }
      }}
      className={`pointer-events-auto absolute rounded-lg transition-shadow ${
        focused
          ? 'ring-2 ring-[var(--accent)]'
          : 'hover:ring-1 hover:ring-[var(--accent)]/60'
      }`}
    >
      {/* Floating Format Ribbon when Focused */}
      {focused && (
        <div
          onMouseDown={(e) => e.preventDefault()}
          className="notify-glass absolute -top-11 left-0 z-50 flex items-center gap-1 rounded-xl px-2 py-1 text-[11px] whitespace-nowrap"
        >
          <button
            type="button"
            onPointerDown={startDrag('move')}
            title="Drag Text Box"
            className="cursor-grab rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] active:cursor-grabbing"
          >
            <GripHorizontal className="h-3.5 w-3.5" />
          </button>

          <select
            value={item.fontFamily}
            onChange={(e) => onUpdate({ fontFamily: e.target.value })}
            onMouseDown={(e) => e.stopPropagation()}
            className="max-w-[115px] rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-1.5 py-0.5 text-[11px] text-[var(--text-primary)]"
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
              className="rounded px-1.5 py-0.5 text-[10px] font-medium text-[var(--accent)] hover:bg-[var(--bg-hover)]"
            >
              +Win
            </button>
          )}

          <input
            type="number"
            min={10}
            max={72}
            value={item.fontSize}
            onMouseDown={(e) => e.stopPropagation()}
            onChange={(e) => onUpdate({ fontSize: Math.max(10, Math.min(72, Number(e.target.value) || 14)) })}
            className="w-11 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-1 py-0.5 text-center font-mono text-[11px] text-[var(--text-primary)]"
          />

          <button
            type="button"
            onClick={() => onUpdate({ bold: !item.bold })}
            className={`rounded p-1 ${item.bold ? 'bg-[var(--accent-soft)] text-[var(--accent)]' : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'}`}
          >
            <Bold className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onUpdate({ italic: !item.italic })}
            className={`rounded p-1 ${item.italic ? 'bg-[var(--accent-soft)] text-[var(--accent)]' : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'}`}
          >
            <Italic className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onUpdate({ underline: !item.underline })}
            className={`rounded p-1 ${item.underline ? 'bg-[var(--accent-soft)] text-[var(--accent)]' : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'}`}
          >
            <Underline className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() =>
              onUpdate({
                align: item.align === 'left' ? 'center' : item.align === 'center' ? 'right' : 'left'
              })
            }
            className="rounded p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
          >
            {item.align === 'center' ? (
              <AlignCenter className="h-3.5 w-3.5" />
            ) : item.align === 'right' ? (
              <AlignRight className="h-3.5 w-3.5" />
            ) : (
              <AlignLeft className="h-3.5 w-3.5" />
            )}
          </button>

          <div className="flex items-center gap-0.5 px-1">
            {TEXT_COLORS.map((hex) => (
              <button
                key={hex}
                type="button"
                onClick={() => onUpdate({ color: hex })}
                className="h-3.5 w-3.5 rounded-full border border-white/25"
                style={{ backgroundColor: hex }}
              />
            ))}
          </div>

          <button
            type="button"
            onClick={() =>
              onUpdate({
                bgColor: item.bgColor === 'transparent' ? 'rgba(20, 20, 26, 0.78)' : 'transparent'
              })
            }
            title="Toggle card background"
            className="rounded px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
          >
            BG
          </button>

          <button
            type="button"
            onClick={onDelete}
            title="Delete Text Box"
            className="rounded p-1 text-rose-400 hover:bg-rose-500/15"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Editable Textarea (supports clean Enter newlines & RTL/LTR auto direction) */}
      <textarea
        dir="auto"
        value={item.text}
        placeholder="Type note..."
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
          minHeight: item.h * zoom
        }}
        className="block h-full w-full resize-none rounded-lg px-2 py-1.5 leading-snug outline-none placeholder:text-[var(--text-muted)]/60"
      />

      {/* 4 Intuitive Corner Scaling Handles (matching Noteastic v1.11!) */}
      {focused &&
        (['nw', 'ne', 'sw', 'se'] as const).map((corner) => (
          <div
            key={corner}
            onPointerDown={startDrag(corner)}
            className={`absolute h-2.5 w-2.5 rounded-full border border-[var(--bg-canvas)] bg-[var(--accent)] ${
              corner === 'nw'
                ? '-left-1.5 -top-1.5 cursor-nwse-resize'
                : corner === 'ne'
                  ? '-right-1.5 -top-1.5 cursor-nesw-resize'
                  : corner === 'sw'
                    ? '-bottom-1.5 -left-1.5 cursor-nesw-resize'
                    : '-bottom-1.5 -right-1.5 cursor-nwse-resize'
            }`}
          />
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
  onUpdate,
  onDelete
}: {
  item: MathBoxItem
  zoom: number
  onUpdate: (patch: Partial<MathBoxItem>) => void
  onDelete: () => void
}) {
  const [editing, setEditing] = useState(false)
  const dragRef = useRef<{ sx: number; sy: number; ox: number; oy: number } | null>(null)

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

  return (
    <div
      style={{
        left: item.x * zoom,
        top: item.y * zoom,
        zIndex: editing ? 45 : item.zIndex
      }}
      onPointerDown={(e) => {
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
        e.stopPropagation()
        setEditing(true)
      }}
      className="pointer-events-auto absolute"
    >
      <div
        onClick={() => setEditing(true)}
        style={{ color: item.color, fontSize: `${item.fontSize * zoom}px` }}
        className={`cursor-pointer rounded-xl px-3 py-1.5 transition-all ${
          editing
            ? 'bg-[var(--bg-glass)] ring-2 ring-[var(--accent)]'
            : 'hover:bg-[var(--bg-hover)] hover:ring-1 hover:ring-[var(--accent)]/60'
        }`}
        dangerouslySetInnerHTML={{ __html: html }}
      />

      {editing && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="notify-glass absolute left-0 top-full z-50 mt-2 w-80 rounded-2xl p-3.5 text-[12px]"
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
  onUpdate,
  onDelete
}: {
  item: StickyNoteItem
  zoom: number
  onUpdate: (patch: Partial<StickyNoteItem>) => void
  onDelete: () => void
}) {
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

  const startDrag = (mode: 'move' | 'resize') => (e: React.PointerEvent) => {
    e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId)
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

  if (item.collapsed) {
    return (
      <button
        type="button"
        style={{ left: item.x * zoom, top: item.y * zoom, backgroundColor: item.color, zIndex: item.zIndex }}
        onPointerDown={startDrag('move')}
        onPointerMove={onMove}
        onPointerUp={() => (dragRef.current = null)}
        onClick={(e) => {
          e.stopPropagation()
          onUpdate({ collapsed: false })
        }}
        title="Expand Sticky Note"
        className="pointer-events-auto absolute flex h-9 cursor-pointer items-center gap-1.5 rounded-full px-3 shadow-md ring-1 ring-black/15 transition-transform hover:scale-105"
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
      style={{
        left: item.x * zoom,
        top: item.y * zoom,
        width: Math.max(180, item.w) * zoom,
        height: Math.max(130, item.h) * zoom,
        backgroundColor: item.color,
        zIndex: item.zIndex
      }}
      onPointerDown={(e) => e.stopPropagation()}
      className="group/sticky pointer-events-auto absolute flex flex-col overflow-hidden rounded-2xl shadow-[0_10px_26px_-8px_rgba(0,0,0,0.28)] ring-1 ring-black/12"
    >
      {/* Minimal Header (color dots fade in cleanly on hover) */}
      <div
        onPointerDown={startDrag('move')}
        onPointerMove={onMove}
        onPointerUp={() => (dragRef.current = null)}
        className="flex h-8 shrink-0 cursor-grab items-center justify-between px-3 active:cursor-grabbing"
      >
        <div className="flex items-center gap-1.5 opacity-45 transition-opacity group-hover/sticky:opacity-100">
          {['#fef3c7', '#dcfce7', '#e0e7ff', '#fce7f3', '#e0f2fe', '#27272a'].map((hex) => (
            <button
              key={hex}
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => onUpdate({ color: hex })}
              className={`h-3.5 w-3.5 cursor-pointer rounded-full border border-black/20 transition-transform hover:scale-115 ${
                item.color === hex ? 'ring-1 ring-black/50 ring-offset-1' : ''
              }`}
              style={{ backgroundColor: hex }}
            />
          ))}
        </div>
        <div className="flex items-center gap-0.5 opacity-60 transition-opacity group-hover/sticky:opacity-100">
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => onUpdate({ collapsed: true })}
            title="Minimize to Pill"
            className={`cursor-pointer rounded-md p-1 hover:bg-black/10 ${isDarkNote ? 'text-white/85' : 'text-neutral-700'}`}
          >
            <Minimize2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={onDelete}
            title="Delete Note"
            className="cursor-pointer rounded-md p-1 text-rose-600 hover:bg-black/10"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <textarea
        dir="auto"
        value={item.text}
        onChange={(e) => onUpdate({ text: e.target.value })}
        placeholder="Write a quick note..."
        className={`min-h-0 flex-1 resize-none bg-transparent px-3.5 pb-4 pt-1 text-[13.5px] font-medium leading-relaxed outline-none ${
          isDarkNote
            ? 'text-zinc-100 placeholder:text-zinc-400'
            : 'text-neutral-900 placeholder:text-neutral-600/60'
        }`}
      />

      {/* Smooth Bottom-Right Corner Resize Handle */}
      <div
        onPointerDown={startDrag('resize')}
        onPointerMove={onMove}
        onPointerUp={() => (dragRef.current = null)}
        title="Drag to resize note"
        className="absolute bottom-0 right-0 flex h-5 w-5 cursor-nwse-resize items-end justify-end p-1 opacity-40 transition-opacity hover:opacity-100"
      >
        <span
          className={`h-2.5 w-2.5 rounded-br-sm border-b-2 border-r-2 ${
            isDarkNote ? 'border-white/70' : 'border-neutral-700/70'
          }`}
        />
      </div>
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
    setSelected(true)
    // Shift dock cleanly to Lasso when selecting an image so user can freely edit/undo/switch back to Pen!
    if (useToolStore.getState().activeTool !== 'lasso') {
      useToolStore.getState().setActiveToolSilent('lasso')
    }
  }

  const startDrag = (mode: 'move' | ResizeCorner) => (e: React.PointerEvent) => {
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
          zIndex: selected ? 45 : item.zIndex,
          opacity: ghostPos ? 0.18 : 1
        }}
        onPointerDown={startDrag('move')}
        onPointerMove={(e) => {
          const d = dragRef.current
          if (!d) return
          e.stopPropagation()
          const dxPx = e.clientX - d.sx
          const dyPx = e.clientY - d.sy
          if (Math.abs(dxPx) > 2 || Math.abs(dyPx) > 2) d.moved = true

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
        className={`pointer-events-auto absolute cursor-move select-none ${
          selected && !ghostPos
            ? 'ring-2 ring-[var(--accent)]'
            : !ghostPos
              ? 'hover:ring-1 hover:ring-[var(--accent)]/60'
              : ''
        }`}
      >
        <img
          src={url}
          alt="Embedded diagram"
          draggable={false}
          style={{ opacity: item.opacity, borderRadius: item.borderRadius }}
          className="h-full w-full object-contain"
        />

        {selected && !ghostPos && (
          <>
            {/* Screenshot-Exact Floating Action Pill: Cut | Copy | Duplicate | Delete */}
            <div
              onPointerDown={(e) => e.stopPropagation()}
              className="notify-material absolute -top-12 left-1/2 z-50 flex -translate-x-1/2 items-center gap-1 rounded-xl px-2 py-1.5"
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
                className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]"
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
                className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]"
              >
                <Copy className="h-4 w-4" strokeWidth={1.9} />
              </button>

              <button
                type="button"
                title="Duplicate Image"
                onClick={onDuplicate}
                className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]"
              >
                <CopyPlus className="h-4 w-4" strokeWidth={1.9} />
              </button>

              <span className="mx-0.5 h-4 w-px bg-[var(--border-strong)]" />

              <button
                type="button"
                title="Delete Image"
                onClick={onDelete}
                className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-rose-500 transition-colors hover:bg-rose-500/15"
              >
                <Trash2 className="h-4 w-4" strokeWidth={1.9} />
              </button>
            </div>

            {/* 4-Corner Smooth Resize Handles */}
            <div
              onPointerDown={startDrag('nw')}
              className="absolute -left-2 -top-2 h-4 w-4 cursor-nwse-resize rounded-full border-2 border-white bg-[var(--accent)] shadow-md"
            />
            <div
              onPointerDown={startDrag('ne')}
              className="absolute -right-2 -top-2 h-4 w-4 cursor-nesw-resize rounded-full border-2 border-white bg-[var(--accent)] shadow-md"
            />
            <div
              onPointerDown={startDrag('sw')}
              className="absolute -bottom-2 -left-2 h-4 w-4 cursor-nesw-resize rounded-full border-2 border-white bg-[var(--accent)] shadow-md"
            />
            <div
              onPointerDown={startDrag('se')}
              className="absolute -bottom-2 -right-2 h-4 w-4 cursor-nwse-resize rounded-full border-2 border-white bg-[var(--accent)] shadow-md"
            />
          </>
        )}
      </div>

      {/* Lifted Fixed-Position Portal Ghost — floats ABOVE ALL PAGES when dragging! */}
      {ghostPos &&
        createPortal(
          <div
            style={{
              position: 'fixed',
              left: ghostPos.left,
              top: ghostPos.top,
              width: wPx,
              height: hPx,
              zIndex: 9999,
              transform: 'scale(1.02) translateY(-4px)',
              pointerEvents: 'none',
              borderRadius: item.borderRadius,
              boxShadow: '0 24px 48px -12px rgba(0,0,0,0.42), 0 0 0 2px var(--accent)'
            }}
          >
            <img
              src={url}
              alt=""
              draggable={false}
              style={{ opacity: item.opacity, borderRadius: item.borderRadius }}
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

export function ObjectsLayer({ pageId, relDir, notebookId, zoom }: ObjectsLayerProps) {
  const pageData = useAnnotationStore((s) => s.pages[pageId])
  const mutatePage = useAnnotationStore((s) => s.mutatePage)
  const activeTool = useToolStore((s) => s.activeTool)
  const activeColor = useToolStore((s) => s.activeColor)
  const selectTool = useToolStore((s) => s.selectTool)

  // Clicking anywhere when Text tool is active creates a fresh editable TextBox right there!
  const handleCanvasClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (activeTool !== 'text') return
    const rect = e.currentTarget.getBoundingClientRect()
    const x = Math.round((e.clientX - rect.left) / zoom)
    const y = Math.round((e.clientY - rect.top) / zoom)
    const item: TextBoxItem = {
      id: `tb_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      x,
      y,
      w: 240,
      h: 56,
      text: '',
      fontFamily: '"Plus Jakarta Sans Variable", sans-serif',
      fontSize: 15,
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
    selectTool('pan')
  }

  return (
    <div
      onClick={handleCanvasClick}
      className={`absolute inset-0 z-15 ${
        activeTool === 'text' ? 'pointer-events-auto cursor-text' : 'pointer-events-none'
      }`}
    >
      {pageData?.images.map((img) => (
        <ImageNode
          key={img.id}
          item={img}
          pageId={pageId}
          relDir={relDir}
          notebookId={notebookId}
          zoom={zoom}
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

      {pageData?.textBoxes.map((tb) => (
        <TextBoxNode
          key={tb.id}
          item={tb}
          zoom={zoom}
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

      {pageData?.mathBoxes.map((mb) => (
        <MathBoxNode
          key={mb.id}
          item={mb}
          zoom={zoom}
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

      {pageData?.stickyNotes.map((sn) => (
        <StickyNoteNode
          key={sn.id}
          item={sn}
          zoom={zoom}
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

      {pageData?.audioPins.map((ap) => (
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
