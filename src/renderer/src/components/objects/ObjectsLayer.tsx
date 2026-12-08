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
  GripVertical,
  Italic,
  Minimize2,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  RotateCw,
  Scissors,
  StickyNote,
  Trash2,
  Underline,
  Volume2,
  X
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
   1. TEXT BOX NODE (Zero-Shift Floating Drag Tab, Color-Matched Borders & Cross-Page Drag)
   ============================================================================ */

function isLightHexColor(hex: string): boolean {
  const clean = hex.trim().replace(/^#/, '')
  if (clean.length !== 6) return false
  const r = Number.parseInt(clean.slice(0, 2), 16)
  const g = Number.parseInt(clean.slice(2, 4), 16)
  const b = Number.parseInt(clean.slice(4, 6), 16)
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return false
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255
  return luminance > 0.72
}

function TextBoxNode({
  item,
  pageId,
  zoom,
  interactive,
  onUpdate,
  onDuplicate,
  onTransferToPage,
  onDelete
}: {
  item: TextBoxItem
  pageId: string
  zoom: number
  interactive: boolean
  onUpdate: (patch: Partial<TextBoxItem>) => void
  onDuplicate: () => void
  onTransferToPage: (targetPageId: string, nextX: number, nextY: number) => void
  onDelete: () => void
}) {
  const [selected, setSelected] = useState(false)
  const [hovered, setHovered] = useState(false)
  const [localFonts, setLocalFonts] = useState<string[]>([])
  const [ghostPos, setGhostPos] = useState<{ left: number; top: number } | null>(null)
  const [toolbarPos, setToolbarPos] = useState<{ left: number; top: number } | null>(null)

  const nodeRef = useRef<HTMLDivElement | null>(null)
  const toolbarRef = useRef<HTMLDivElement | null>(null)
  const textareaRef = useRef<HTMLTextAreaElement | null>(null)
  const resizeRef = useRef<{
    mode: 'nw' | 'ne' | 'sw' | 'se'
    sx: number
    sy: number
    ox: number
    oy: number
    ow: number
    oh: number
  } | null>(null)
  const moveCleanupRef = useRef<(() => void) | null>(null)

  const isLightText = isLightHexColor(item.color)
  const showControls = interactive && selected && !ghostPos

  // Clean up any active global move listeners on unmount
  useEffect(() => {
    return () => {
      moveCleanupRef.current?.()
      moveCleanupRef.current = null
    }
  }, [])

  // Immediately deselect & lock whenever leaving Select/Lasso mode (e.g. clicking Pen)
  useEffect(() => {
    if (!interactive) {
      setSelected(false)
      setHovered(false)
      setGhostPos(null)
      moveCleanupRef.current?.()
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

  // Auto-deselect on Escape, tool change, or clicking outside BOTH the TextBox and its portaled toolbar
  useEffect(() => {
    if (!selected) return
    const onDeselect = () => {
      setSelected(false)
      textareaRef.current?.blur()
    }
    const onWindowDown = (e: PointerEvent) => {
      const target = e.target as Node | null
      if (
        target &&
        !nodeRef.current?.contains(target) &&
        !toolbarRef.current?.contains(target)
      ) {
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

  // Keep portaled formatting toolbar anchored cleanly above the text box (never clipped by page overflow!)
  useEffect(() => {
    if (!showControls) {
      setToolbarPos(null)
      return
    }

    const updateToolbarPos = () => {
      const rect = nodeRef.current?.getBoundingClientRect()
      if (!rect) return
      const margin = 12
      const barWidth = toolbarRef.current?.offsetWidth || 620
      const barHeight = toolbarRef.current?.offsetHeight || 46
      const topClearance = 34 // leaves clean room for the floating top drag pill
      const fitsAbove = rect.top - topClearance - barHeight >= margin
      const top = fitsAbove
        ? rect.top - topClearance - barHeight
        : Math.min(window.innerHeight - barHeight - margin, rect.bottom + 14)
      const left = Math.max(
        margin,
        Math.min(window.innerWidth - barWidth - margin, rect.left)
      )
      setToolbarPos({ left, top })
    }

    updateToolbarPos()
    const rafId = requestAnimationFrame(updateToolbarPos)
    window.addEventListener('scroll', updateToolbarPos, true)
    window.addEventListener('resize', updateToolbarPos)
    return () => {
      cancelAnimationFrame(rafId)
      window.removeEventListener('scroll', updateToolbarPos, true)
      window.removeEventListener('resize', updateToolbarPos)
    }
  }, [showControls, item.x, item.y, item.w, item.h, zoom, localFonts.length])

  // Cross-page lifted portal move drag (matching ImageNode & AudioPinNode!)
  const startMoveDrag = (source: 'tab' | 'toolbar') => (e: React.PointerEvent) => {
    if (!interactive || e.button !== 0) return
    e.stopPropagation()
    e.preventDefault()
    setSelected(true)
    moveCleanupRef.current?.()

    const boxRect = nodeRef.current?.getBoundingClientRect()
    const boxW = boxRect?.width ?? item.w * zoom
    const boxH = boxRect?.height ?? item.h * zoom
    const grabOffsetX =
      source === 'tab' && boxRect ? e.clientX - boxRect.left : boxW / 2
    const grabOffsetY =
      source === 'tab' && boxRect ? Math.max(0, e.clientY - boxRect.top) : Math.min(24, boxH / 2)

    const pointerId = e.pointerId
    const startX = e.clientX
    const startY = e.clientY
    let moved = false
    let lastClientY = e.clientY
    let autoScrollRaf: number | null = null

    const runAutoScroll = () => {
      const scrollEl = document.querySelector<HTMLElement>('[data-doc-scroll="true"]')
      if (scrollEl && moved) {
        const sr = scrollEl.getBoundingClientRect()
        const edge = 72
        if (lastClientY < sr.top + edge) {
          const factor = Math.max(0.15, (sr.top + edge - lastClientY) / edge)
          scrollEl.scrollTop -= Math.round(14 * factor)
        } else if (lastClientY > sr.bottom - edge) {
          const factor = Math.max(0.15, (lastClientY - (sr.bottom - edge)) / edge)
          scrollEl.scrollTop += Math.round(14 * factor)
        }
      }
      autoScrollRaf = requestAnimationFrame(runAutoScroll)
    }

    const cleanup = () => {
      if (autoScrollRaf !== null) {
        cancelAnimationFrame(autoScrollRaf)
        autoScrollRaf = null
      }
      window.removeEventListener('pointermove', onWinMove, true)
      window.removeEventListener('pointerup', onWinUp, true)
      window.removeEventListener('pointercancel', onWinCancel, true)
      moveCleanupRef.current = null
    }

    const onWinMove = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return
      lastClientY = ev.clientY
      const dxPx = ev.clientX - startX
      const dyPx = ev.clientY - startY
      if (!moved && Math.hypot(dxPx, dyPx) > 4) {
        moved = true
        autoScrollRaf = requestAnimationFrame(runAutoScroll)
      }
      if (moved) {
        setGhostPos({
          left: ev.clientX - grabOffsetX,
          top: ev.clientY - grabOffsetY
        })
      }
    }

    const onWinUp = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return
      cleanup()
      setGhostPos(null)
      if (!moved) return

      const dropLeftPx = ev.clientX - grabOffsetX
      const dropTopPx = ev.clientY - grabOffsetY
      const pageEl = findDropPageElement(ev.clientX, ev.clientY)
      const targetPageId = pageEl?.dataset.pageId

      if (pageEl && targetPageId) {
        const rect = pageEl.getBoundingClientRect()
        const exactX = Math.round((dropLeftPx - rect.left) / zoom)
        const exactY = Math.round((dropTopPx - rect.top) / zoom)

        if (targetPageId !== pageId) {
          setSelected(false)
          onTransferToPage(targetPageId, exactX, exactY)
        } else {
          onUpdate({ x: exactX, y: exactY })
        }
      } else {
        onUpdate({
          x: Math.round(item.x + (ev.clientX - startX) / zoom),
          y: Math.round(item.y + (ev.clientY - startY) / zoom)
        })
      }
    }

    const onWinCancel = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return
      cleanup()
      setGhostPos(null)
    }

    moveCleanupRef.current = cleanup
    window.addEventListener('pointermove', onWinMove, true)
    window.addEventListener('pointerup', onWinUp, true)
    window.addEventListener('pointercancel', onWinCancel, true)
  }

  const startResize = (mode: 'nw' | 'ne' | 'sw' | 'se') => (e: React.PointerEvent) => {
    if (!interactive) return
    e.stopPropagation()
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    setSelected(true)
    resizeRef.current = {
      mode,
      sx: e.clientX,
      sy: e.clientY,
      ox: item.x,
      oy: item.y,
      ow: item.w,
      oh: item.h
    }
  }

  const onResizeMove = (e: React.PointerEvent) => {
    const d = resizeRef.current
    if (!d) return
    e.stopPropagation()
    const dx = (e.clientX - d.sx) / zoom
    const dy = (e.clientY - d.sy) / zoom

    if (d.mode === 'se') {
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

  const endResize = (e: React.PointerEvent) => {
    if (!resizeRef.current) return
    e.stopPropagation()
    resizeRef.current = null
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

  // Color-matched crisp borders & handles so black text gets crisp black borders on white paper, etc.
  const frameShadow = showControls
    ? isLightText
      ? `0 0 0 1.75px ${item.color}, 0 0 0 3px rgba(15, 23, 42, 0.24), 0 10px 26px -12px rgba(0, 0, 0, 0.3)`
      : `0 0 0 1.75px color-mix(in srgb, ${item.color} 82%, transparent), 0 10px 26px -12px rgba(0, 0, 0, 0.22)`
    : interactive && hovered && !ghostPos
      ? isLightText
        ? `0 0 0 1.25px color-mix(in srgb, ${item.color} 70%, transparent), 0 0 0 2.25px rgba(15, 23, 42, 0.18)`
        : `0 0 0 1.25px color-mix(in srgb, ${item.color} 45%, transparent)`
      : item.bgColor !== 'transparent'
        ? `0 0 0 1px color-mix(in srgb, ${item.color} 22%, transparent)`
        : undefined

  const dragTabBelow = item.y * zoom < 28

  return (
    <>
      <div
        ref={nodeRef}
        style={{
          left: item.x * zoom,
          top: item.y * zoom,
          width: item.w * zoom,
          minHeight: item.h * zoom,
          zIndex: showControls ? 45 : item.zIndex,
          opacity: ghostPos ? 0.18 : 1,
          boxShadow: frameShadow
        }}
        onPointerEnter={() => {
          if (interactive) setHovered(true)
        }}
        onPointerLeave={() => setHovered(false)}
        onPointerDown={(e) => {
          if (!interactive) return
          e.stopPropagation()
          setSelected(true)
        }}
        onPointerMove={onResizeMove}
        onPointerUp={endResize}
        onPointerCancel={endResize}
        className={`absolute rounded-xl transition-shadow ${
          interactive ? 'pointer-events-auto' : 'pointer-events-none'
        }`}
      >
        {/* Floating Drag Handle Pill — positioned OUTSIDE the box so closing/switching to Pen causes ZERO text shift! */}
        {showControls && (
          <div
            onContextMenu={(e) => e.preventDefault()}
            onPointerDown={startMoveDrag('tab')}
            style={{
              touchAction: 'none',
              backgroundColor: item.color,
              color: isLightText ? '#18181b' : '#ffffff',
              boxShadow: isLightText
                ? '0 2px 8px rgba(0,0,0,0.22), 0 0 0 1px rgba(15,23,42,0.25)'
                : '0 2px 8px rgba(0,0,0,0.22), 0 0 0 1px rgba(255,255,255,0.45)'
            }}
            title="Drag to move Text Box anywhere or across pages"
            className={`absolute left-1/2 z-30 flex h-[22px] -translate-x-1/2 cursor-grab items-center gap-1 rounded-full px-3 select-none active:cursor-grabbing ${
              dragTabBelow ? '-bottom-[26px]' : '-top-[26px]'
            }`}
          >
            <GripHorizontal className="h-3.5 w-3.5" strokeWidth={2.3} />
          </div>
        )}

        {/* Editable Textarea — ALWAYS starts at top: 0 with identical geometry whether selected or unselected! */}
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
            minHeight: Math.max(40, item.h * zoom)
          }}
          className="block h-full w-full resize-none rounded-xl px-2.5 py-2 leading-snug outline-none placeholder:text-[var(--text-muted)]/60"
        />

        {/* Large Stylus-Friendly 4-Corner Resize Handles — color-matched to text color with contrasting ring! */}
        {showControls &&
          (['nw', 'ne', 'sw', 'se'] as const).map((corner) => (
            <div
              key={corner}
              onContextMenu={(e) => e.preventDefault()}
              onPointerDown={startResize(corner)}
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
              <span
                style={{
                  backgroundColor: item.color,
                  borderColor: isLightText ? '#18181b' : '#ffffff'
                }}
                className="h-3.5 w-3.5 rounded-full border-2 shadow-md"
              />
            </div>
          ))}
      </div>

      {/* Unclipped Portaled Formatting Toolbar (never cut off by page edges!) */}
      {showControls &&
        toolbarPos &&
        createPortal(
          <div
            ref={toolbarRef}
            onPointerDown={(e) => e.stopPropagation()}
            onMouseDown={(e) => {
              if (!(e.target instanceof HTMLSelectElement) && !(e.target instanceof HTMLOptionElement)) {
                e.preventDefault()
              }
            }}
            style={{
              position: 'fixed',
              left: toolbarPos.left,
              top: toolbarPos.top,
              zIndex: 9500,
              touchAction: 'none'
            }}
            className="notify-material flex items-center gap-1.5 rounded-2xl px-2.5 py-1.5 whitespace-nowrap shadow-xl"
          >
            {/* Toolbar Drag Handle (lets you move text box right from the bar too!) */}
            <div
              onPointerDown={startMoveDrag('toolbar')}
              title="Drag to move Text Box anywhere or across pages"
              className="flex h-8 w-6 cursor-grab items-center justify-center rounded-lg text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] active:cursor-grabbing"
            >
              <GripHorizontal className="h-4 w-4" strokeWidth={2} />
            </div>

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
                  bgColor:
                    item.bgColor === 'transparent'
                      ? isLightText
                        ? 'rgba(20, 20, 26, 0.84)'
                        : 'rgba(255, 255, 255, 0.92)'
                      : 'transparent'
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
              onClick={onDuplicate}
              title="Duplicate Text Box"
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              <CopyPlus className="h-4 w-4" strokeWidth={1.9} />
            </button>

            <button
              type="button"
              onClick={onDelete}
              title="Delete Text Box"
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-rose-500 transition-colors hover:bg-rose-500/15"
            >
              <Trash2 className="h-4 w-4" strokeWidth={2} />
            </button>
          </div>,
          document.body
        )}

      {/* Lifted Fixed-Position Portal Ghost — floats smoothly over all pages & across page boundaries! */}
      {ghostPos &&
        createPortal(
          <div
            style={{
              position: 'fixed',
              left: ghostPos.left,
              top: ghostPos.top,
              width: item.w * zoom,
              minHeight: item.h * zoom,
              zIndex: 9999,
              transform: 'scale(1.015) translateY(-4px)',
              pointerEvents: 'none',
              borderRadius: 12,
              border: `2px dashed ${item.color}`,
              backgroundColor:
                item.bgColor !== 'transparent'
                  ? item.bgColor
                  : isLightText
                    ? 'rgba(20, 20, 26, 0.55)'
                    : 'rgba(255, 255, 255, 0.72)',
              boxShadow: '0 22px 44px -12px rgba(0, 0, 0, 0.34)',
              fontFamily: item.fontFamily,
              fontSize: `${item.fontSize * zoom}px`,
              fontWeight: item.bold ? 700 : 400,
              fontStyle: item.italic ? 'italic' : 'normal',
              textDecoration: item.underline ? 'underline' : 'none',
              textAlign: item.align,
              color: item.color
            }}
            className="overflow-hidden whitespace-pre-wrap break-words px-2.5 py-2 leading-snug"
          >
            {item.text || 'Text Box'}
          </div>,
          document.body
        )}
    </>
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
   5. PAGE-ANCHORED VOICE NOTE PIN (Movable Across Pages + Floating Player Card)
   ============================================================================ */

const VOICE_SPEEDS = [0.75, 1, 1.25, 1.5, 2] as const
const VOICE_CARD_WIDTH = 300
const VOICE_CARD_EST_HEIGHT = 188

function formatAudioTime(seconds: number): string {
  const safe = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0
  const mins = Math.floor(safe / 60)
  const secs = safe % 60
  return `${mins}:${secs.toString().padStart(2, '0')}`
}

function buildWaveformBars(seed: string, count = 28): number[] {
  let hash = 2166136261
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  const bars: number[] = []
  for (let i = 0; i < count; i++) {
    hash ^= hash << 13
    hash ^= hash >>> 17
    hash ^= hash << 5
    const norm = ((hash >>> 0) % 1000) / 1000
    // Gentle envelope so edges taper slightly like a real voice clip
    const env = 0.55 + 0.45 * Math.sin(((i + 1) / (count + 1)) * Math.PI)
    bars.push(Math.max(0.2, Math.min(1, (0.24 + norm * 0.76) * env)))
  }
  return bars
}

function findDropPageElement(clientX: number, clientY: number): HTMLElement | null {
  const stack = document.elementsFromPoint(clientX, clientY)
  const direct = stack.find((el) => el instanceof HTMLElement && el.dataset.pageId) as
    | HTMLElement
    | undefined
  if (direct) return direct

  // Fallback: if dropped in a page gap or outside margin, snap to nearest visible page
  const pages = Array.from(document.querySelectorAll<HTMLElement>('[data-page-id]'))
  let closest: HTMLElement | null = null
  let bestDist = Infinity
  for (const el of pages) {
    const r = el.getBoundingClientRect()
    const dx = clientX < r.left ? r.left - clientX : clientX > r.right ? clientX - r.right : 0
    const dy = clientY < r.top ? r.top - clientY : clientY > r.bottom ? clientY - r.bottom : 0
    const dist = Math.hypot(dx, dy)
    if (dist < bestDist) {
      bestDist = dist
      closest = el
    }
  }
  return closest
}

function AudioPinNode({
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
  item: AudioPinItem
  pageId: string
  relDir: string
  notebookId: string
  zoom: number
  onUpdate: (patch: Partial<AudioPinItem>) => void
  onDuplicate: () => void
  onTransferToPage: (targetPageId: string, nextX: number, nextY: number) => void
  onDelete: () => void
}) {
  const [open, setOpen] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState<number>(1)
  const [currentTime, setCurrentTime] = useState(0)
  const [audioDuration, setAudioDuration] = useState<number>(item.durationSec || 0)
  const [ghostPos, setGhostPos] = useState<{ left: number; top: number } | null>(null)
  const [popoverPos, setPopoverPos] = useState<{ left: number; top: number } | null>(null)

  const pillRef = useRef<HTMLDivElement | null>(null)
  const popoverRef = useRef<HTMLDivElement | null>(null)
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const dragCleanupRef = useRef<(() => void) | null>(null)

  const url = buildAssetUrl(relDir, notebookId, 'audio', item.audioFileName)
  const waveformBars = useMemo(() => buildWaveformBars(item.id, 28), [item.id])

  const effectiveDuration =
    Number.isFinite(audioDuration) && audioDuration > 0
      ? audioDuration
      : Math.max(1, item.durationSec || 1)
  const progress = Math.max(0, Math.min(1, currentTime / effectiveDuration))

  // Clean up any active global drag listeners on unmount
  useEffect(() => {
    return () => {
      dragCleanupRef.current?.()
      dragCleanupRef.current = null
    }
  }, [])

  // Position portaled player card once on open (or after moving the pin) and keep it fixed in place while scrolling
  useEffect(() => {
    if (!open || ghostPos) {
      setPopoverPos(null)
      return
    }

    const computeInitialPosition = () => {
      const rect = pillRef.current?.getBoundingClientRect()
      if (!rect) return
      const margin = 12
      const gap = 8
      const cardHeight = popoverRef.current?.offsetHeight || VOICE_CARD_EST_HEIGHT
      const fitsBelow = rect.bottom + gap + cardHeight <= window.innerHeight - margin
      const top = fitsBelow
        ? rect.bottom + gap
        : Math.max(margin, rect.top - gap - cardHeight)
      const left = Math.max(
        margin,
        Math.min(window.innerWidth - VOICE_CARD_WIDTH - margin, rect.left)
      )
      setPopoverPos({ left, top })
    }

    const clampToViewport = () => {
      setPopoverPos((prev) => {
        if (!prev) return prev
        const margin = 12
        const cardHeight = popoverRef.current?.offsetHeight || VOICE_CARD_EST_HEIGHT
        return {
          left: Math.max(margin, Math.min(window.innerWidth - VOICE_CARD_WIDTH - margin, prev.left)),
          top: Math.max(margin, Math.min(window.innerHeight - cardHeight - margin, prev.top))
        }
      })
    }

    computeInitialPosition()
    const rafId = requestAnimationFrame(computeInitialPosition)
    window.addEventListener('resize', clampToViewport)
    return () => {
      cancelAnimationFrame(rafId)
      window.removeEventListener('resize', clampToViewport)
    }
  }, [open, ghostPos, item.x, item.y])

  // Dismiss expanded card on Escape or outside click (playback continues in mini-pill!)
  useEffect(() => {
    if (!open) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    const onWindowDown = (e: PointerEvent) => {
      const target = e.target as Node | null
      if (
        target &&
        !pillRef.current?.contains(target) &&
        !popoverRef.current?.contains(target)
      ) {
        setOpen(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('pointerdown', onWindowDown, true)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('pointerdown', onWindowDown, true)
    }
  }, [open])

  const togglePlay = () => {
    const el = audioRef.current
    if (!el) return
    if (playing) {
      el.pause()
      setPlaying(false)
    } else {
      el.playbackRate = speed
      void el.play().then(
        () => setPlaying(true),
        () => {
          setPlaying(false)
          toast.error('Could not play voice note')
        }
      )
    }
  }

  const seekTo = (nextTime: number) => {
    const clamped = Math.max(0, Math.min(effectiveDuration, nextTime))
    setCurrentTime(clamped)
    if (audioRef.current) {
      audioRef.current.currentTime = clamped
    }
  }

  const cycleSpeed = () => {
    const idx = VOICE_SPEEDS.indexOf(speed as (typeof VOICE_SPEEDS)[number])
    const next = VOICE_SPEEDS[(idx + 1) % VOICE_SPEEDS.length]
    setSpeed(next)
    if (audioRef.current) audioRef.current.playbackRate = next
  }

  const startVoiceDrag = (source: 'pill' | 'card') => (e: React.PointerEvent) => {
    if (e.button !== 0) return
    e.stopPropagation()
    e.preventDefault()

    dragCleanupRef.current?.()

    const pillRect = pillRef.current?.getBoundingClientRect()
    const grabOffsetX =
      source === 'pill' && pillRect
        ? e.clientX - pillRect.left
        : (pillRect?.width ?? 148) / 2
    const grabOffsetY =
      source === 'pill' && pillRect
        ? e.clientY - pillRect.top
        : (pillRect?.height ?? 34) / 2

    const pointerId = e.pointerId
    const startX = e.clientX
    const startY = e.clientY
    let moved = false
    let lastClientY = e.clientY
    let autoScrollRaf: number | null = null

    const runAutoScroll = () => {
      const scrollEl = document.querySelector<HTMLElement>('[data-doc-scroll="true"]')
      if (scrollEl && moved) {
        const sr = scrollEl.getBoundingClientRect()
        const edge = 72
        if (lastClientY < sr.top + edge) {
          const factor = Math.max(0.15, (sr.top + edge - lastClientY) / edge)
          scrollEl.scrollTop -= Math.round(14 * factor)
        } else if (lastClientY > sr.bottom - edge) {
          const factor = Math.max(0.15, (lastClientY - (sr.bottom - edge)) / edge)
          scrollEl.scrollTop += Math.round(14 * factor)
        }
      }
      autoScrollRaf = requestAnimationFrame(runAutoScroll)
    }

    const cleanup = () => {
      if (autoScrollRaf !== null) {
        cancelAnimationFrame(autoScrollRaf)
        autoScrollRaf = null
      }
      window.removeEventListener('pointermove', onWinMove, true)
      window.removeEventListener('pointerup', onWinUp, true)
      window.removeEventListener('pointercancel', onWinCancel, true)
      dragCleanupRef.current = null
    }

    const onWinMove = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return
      lastClientY = ev.clientY
      const dxPx = ev.clientX - startX
      const dyPx = ev.clientY - startY
      if (!moved && Math.hypot(dxPx, dyPx) > 4) {
        moved = true
        autoScrollRaf = requestAnimationFrame(runAutoScroll)
      }
      if (moved) {
        setGhostPos({
          left: ev.clientX - grabOffsetX,
          top: ev.clientY - grabOffsetY
        })
      }
    }

    const onWinUp = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return
      cleanup()
      setGhostPos(null)

      if (!moved) {
        if (source === 'pill') {
          setOpen((v) => !v)
        }
        return
      }

      const dropLeftPx = ev.clientX - grabOffsetX
      const dropTopPx = ev.clientY - grabOffsetY
      const pageEl = findDropPageElement(ev.clientX, ev.clientY)
      const targetPageId = pageEl?.dataset.pageId

      if (pageEl && targetPageId) {
        const rect = pageEl.getBoundingClientRect()
        const pillW = (pillRef.current?.offsetWidth ?? 148) / zoom
        const pillH = (pillRef.current?.offsetHeight ?? 34) / zoom
        const maxX = Math.max(4, Math.round(rect.width / zoom - Math.min(pillW, 130) - 4))
        const maxY = Math.max(4, Math.round(rect.height / zoom - Math.min(pillH, 36) - 4))
        const exactX = Math.max(4, Math.min(maxX, Math.round((dropLeftPx - rect.left) / zoom)))
        const exactY = Math.max(4, Math.min(maxY, Math.round((dropTopPx - rect.top) / zoom)))

        if (targetPageId !== pageId) {
          setOpen(false)
          onTransferToPage(targetPageId, exactX, exactY)
        } else {
          onUpdate({ x: exactX, y: exactY })
        }
      } else {
        onUpdate({
          x: Math.max(4, Math.round(item.x + (ev.clientX - startX) / zoom)),
          y: Math.max(4, Math.round(item.y + (ev.clientY - startY) / zoom))
        })
      }
    }

    const onWinCancel = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return
      cleanup()
      setGhostPos(null)
    }

    dragCleanupRef.current = cleanup
    window.addEventListener('pointermove', onWinMove, true)
    window.addEventListener('pointerup', onWinUp, true)
    window.addEventListener('pointercancel', onWinCancel, true)
  }

  const displayLabel = item.label.trim() || 'Voice Note'
  const pillDurationText = playing
    ? formatAudioTime(currentTime)
    : formatAudioTime(effectiveDuration)

  return (
    <>
      {/* Persistent audio element stays mounted even when collapsed so playback never cuts off */}
      <audio
        ref={audioRef}
        src={url}
        preload="metadata"
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration
          if (Number.isFinite(d) && d > 0) setAudioDuration(d)
        }}
        onDurationChange={(e) => {
          const d = e.currentTarget.duration
          if (Number.isFinite(d) && d > 0) setAudioDuration(d)
        }}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onEnded={() => {
          setPlaying(false)
          setCurrentTime(0)
        }}
        className="hidden"
      />

      {/* Compact Movable Voice Note Pill */}
      <div
        ref={pillRef}
        style={{
          left: item.x * zoom,
          top: item.y * zoom,
          zIndex: open || playing ? 44 : 30,
          opacity: ghostPos ? 0.18 : 1,
          touchAction: 'none'
        }}
        onContextMenu={(e) => e.preventDefault()}
        onPointerDown={startVoiceDrag('pill')}
        title="Click to open voice note • Drag anywhere or across pages to move"
        className={`group/voice pointer-events-auto absolute flex cursor-grab items-center gap-1.5 rounded-full py-1 pl-1.5 pr-2.5 select-none transition-shadow active:cursor-grabbing ${
          open || playing
            ? 'notify-material ring-1 ring-[var(--accent)]/60'
            : 'notify-material hover:border-[var(--accent)]/70'
        }`}
      >
        {/* Subtle drag handle grip */}
        <GripVertical
          className="h-3 w-3 shrink-0 text-[var(--text-muted)] opacity-55 transition-opacity group-hover/voice:opacity-100"
          strokeWidth={2}
        />

        {/* Quick Play/Pause Button right inside the pill */}
        <button
          type="button"
          aria-label={playing ? 'Pause voice note' : 'Play voice note'}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation()
            togglePlay()
          }}
          className={`flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-full transition-transform active:scale-95 ${
            playing
              ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
              : 'bg-[var(--accent-soft)] text-[var(--accent)] hover:bg-[var(--accent)] hover:text-[var(--accent-fg)]'
          }`}
        >
          {playing ? (
            <Pause className="h-3 w-3 fill-current" strokeWidth={2.2} />
          ) : (
            <Play className="ml-0.5 h-3 w-3 fill-current" strokeWidth={2.2} />
          )}
        </button>

        {/* Animated equalizer bars when playing */}
        {playing && (
          <span aria-hidden="true" className="flex h-3 items-end gap-[2px] px-0.5">
            <span
              className="notify-eq-bar h-full w-[2px] rounded-full bg-[var(--accent)]"
              style={{ animationDelay: '0ms' }}
            />
            <span
              className="notify-eq-bar h-full w-[2px] rounded-full bg-[var(--accent)]"
              style={{ animationDelay: '180ms' }}
            />
            <span
              className="notify-eq-bar h-full w-[2px] rounded-full bg-[var(--accent)]"
              style={{ animationDelay: '340ms' }}
            />
          </span>
        )}

        <span className="max-w-[120px] truncate text-[12px] font-semibold text-[var(--text-primary)]">
          {displayLabel}
        </span>

        <span className="rounded-full bg-[var(--bg-hover)] px-1.5 py-0.5 text-[10.5px] font-medium text-[var(--text-secondary)] tabular-nums">
          {pillDurationText}
        </span>
      </div>

      {/* Unclipped Portaled Floating Voice Note Player Card */}
      {open &&
        !ghostPos &&
        popoverPos &&
        createPortal(
          <div
            ref={popoverRef}
            style={{
              position: 'fixed',
              left: popoverPos.left,
              top: popoverPos.top,
              width: VOICE_CARD_WIDTH,
              zIndex: 9500
            }}
            onPointerDown={(e) => e.stopPropagation()}
            className="notify-material rounded-2xl p-3 text-[12px] text-[var(--text-primary)] shadow-2xl"
          >
            {/* Top Drag Bar + Editable Title + Actions */}
            <div className="flex items-center gap-1.5">
              <div
                onPointerDown={startVoiceDrag('card')}
                style={{ touchAction: 'none' }}
                title="Drag to move voice note anywhere or to another page"
                className="flex h-7 w-6 shrink-0 cursor-grab items-center justify-center rounded-lg text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] active:cursor-grabbing"
              >
                <GripHorizontal className="h-4 w-4" strokeWidth={2} />
              </div>

              <input
                type="text"
                aria-label="Voice note title"
                value={item.label}
                placeholder="Voice Note"
                onChange={(e) => onUpdate({ label: e.target.value })}
                className="min-w-0 flex-1 rounded-lg bg-transparent px-1.5 py-1 text-[13px] font-semibold text-[var(--text-primary)] outline-none transition-colors hover:bg-[var(--bg-hover)] focus:bg-[var(--bg-canvas)] focus:ring-1 focus:ring-[var(--accent)]"
              />

              <button
                type="button"
                title="Duplicate voice note"
                onClick={onDuplicate}
                className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              >
                <CopyPlus className="h-3.5 w-3.5" strokeWidth={1.9} />
              </button>

              <button
                type="button"
                title="Delete voice note"
                onClick={() => {
                  audioRef.current?.pause()
                  setPlaying(false)
                  setOpen(false)
                  onDelete()
                }}
                className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg text-rose-500 transition-colors hover:bg-rose-500/15"
              >
                <Trash2 className="h-3.5 w-3.5" strokeWidth={1.9} />
              </button>

              <button
                type="button"
                title="Collapse"
                onClick={() => setOpen(false)}
                className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              >
                <X className="h-3.5 w-3.5" strokeWidth={2} />
              </button>
            </div>

            {/* Interactive Waveform Scrubber Timeline */}
            <div className="mt-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 px-2.5 pb-2 pt-2.5">
              <div className="relative flex h-8 items-center gap-[3px]">
                {waveformBars.map((height, idx) => {
                  const barRatio = (idx + 0.5) / waveformBars.length
                  const filled = barRatio <= progress
                  return (
                    <span
                      key={idx}
                      aria-hidden="true"
                      style={{ height: `${Math.round(height * 100)}%` }}
                      className={`flex-1 rounded-full transition-colors duration-100 ${
                        filled ? 'bg-[var(--accent)]' : 'bg-[var(--text-muted)]/30'
                      }`}
                    />
                  )
                })}
                {/* Accessible range scrubber overlaid on the waveform */}
                <input
                  type="range"
                  aria-label="Seek voice note"
                  min={0}
                  max={effectiveDuration}
                  step={0.1}
                  value={Math.min(currentTime, effectiveDuration)}
                  onChange={(e) => seekTo(Number(e.target.value))}
                  className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                />
              </div>

              <div className="mt-1.5 flex items-center justify-between text-[11px] font-medium text-[var(--text-muted)] tabular-nums">
                <span>{formatAudioTime(currentTime)}</span>
                <span>{formatAudioTime(effectiveDuration)}</span>
              </div>
            </div>

            {/* Transport & Speed Controls */}
            <div className="mt-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  title="Rewind 5 seconds"
                  onClick={() => seekTo(currentTime - 5)}
                  className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] active:scale-95"
                >
                  <RotateCcw className="h-3.5 w-3.5" strokeWidth={2} />
                </button>

                <button
                  type="button"
                  onClick={togglePlay}
                  className="flex h-9 cursor-pointer items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 text-[12px] font-semibold text-[var(--accent-fg)] shadow-sm transition-transform hover:brightness-105 active:scale-95"
                >
                  {playing ? (
                    <Pause className="h-3.5 w-3.5 fill-current" strokeWidth={2} />
                  ) : (
                    <Play className="h-3.5 w-3.5 fill-current" strokeWidth={2} />
                  )}
                  <span>{playing ? 'Pause' : 'Play'}</span>
                </button>

                <button
                  type="button"
                  title="Forward 5 seconds"
                  onClick={() => seekTo(currentTime + 5)}
                  className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] active:scale-95"
                >
                  <RotateCw className="h-3.5 w-3.5" strokeWidth={2} />
                </button>
              </div>

              <button
                type="button"
                title="Change playback speed"
                onClick={cycleSpeed}
                className={`h-8 min-w-[44px] cursor-pointer rounded-lg border px-2 text-[11.5px] font-semibold tabular-nums transition-colors ${
                  speed !== 1
                    ? 'border-[var(--accent)]/50 bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)]/60 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                }`}
              >
                {speed}x
              </button>
            </div>
          </div>,
          document.body
        )}

      {/* Lifted Fixed-Position Portal Ghost — floats freely over all pages & across page boundaries! */}
      {ghostPos &&
        createPortal(
          <div
            style={{
              position: 'fixed',
              left: ghostPos.left,
              top: ghostPos.top,
              zIndex: 9999,
              transform: 'scale(1.04) translateY(-4px)',
              pointerEvents: 'none',
              border: '2px dashed var(--accent)',
              boxShadow: '0 20px 40px -10px rgba(0, 0, 0, 0.42)'
            }}
            className="notify-material flex items-center gap-2 rounded-full py-1.5 pl-2.5 pr-3 text-[12px] font-semibold text-[var(--text-primary)]"
          >
            <Volume2 className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={2.2} />
            <span className="max-w-[140px] truncate">{displayLabel}</span>
            <span className="rounded-full bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10.5px] font-semibold text-[var(--accent)] tabular-nums">
              {pillDurationText}
            </span>
          </div>,
          document.body
        )}
    </>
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
          pageId={pageId}
          zoom={zoom}
          interactive={isSelectMode}
          onUpdate={(patch) =>
            mutatePage(pageId, (prev) => ({
              ...prev,
              textBoxes: prev.textBoxes.map((x) => (x.id === tb.id ? { ...x, ...patch } : x))
            }))
          }
          onDuplicate={() =>
            mutatePage(pageId, (prev) => ({
              ...prev,
              textBoxes: [
                ...prev.textBoxes,
                {
                  ...tb,
                  id: `tb_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
                  x: tb.x + 24,
                  y: tb.y + 24
                }
              ]
            }))
          }
          onTransferToPage={(targetPageId, nextX, nextY) => {
            mutatePage(pageId, (prev) => ({
              ...prev,
              textBoxes: prev.textBoxes.filter((x) => x.id !== tb.id)
            }))
            mutatePage(targetPageId, (prev) => ({
              ...prev,
              textBoxes: [
                ...prev.textBoxes,
                {
                  ...tb,
                  id: `tb_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
                  x: nextX,
                  y: nextY
                }
              ]
            }))
            toast.success('Moved text box to target page')
          }}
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
          pageId={pageId}
          relDir={relDir}
          notebookId={notebookId}
          zoom={zoom}
          onUpdate={(patch) =>
            mutatePage(pageId, (prev) => ({
              ...prev,
              audioPins: prev.audioPins.map((x) => (x.id === ap.id ? { ...x, ...patch } : x))
            }))
          }
          onDuplicate={() =>
            mutatePage(pageId, (prev) => ({
              ...prev,
              audioPins: [
                ...prev.audioPins,
                {
                  ...ap,
                  id: `au_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
                  x: ap.x + 24,
                  y: ap.y + 24,
                  createdAt: new Date().toISOString()
                }
              ]
            }))
          }
          onTransferToPage={(targetPageId, nextX, nextY) => {
            mutatePage(pageId, (prev) => ({
              ...prev,
              audioPins: prev.audioPins.filter((x) => x.id !== ap.id)
            }))
            mutatePage(targetPageId, (prev) => ({
              ...prev,
              audioPins: [
                ...prev.audioPins,
                {
                  ...ap,
                  id: `au_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
                  x: nextX,
                  y: nextY
                }
              ]
            }))
            toast.success('Moved voice note to target page')
          }}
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
