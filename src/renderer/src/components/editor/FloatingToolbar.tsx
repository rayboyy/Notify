import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import {
  ArrowDownToLine,
  ArrowUpToLine,
  ChevronDown,
  Compass,
  Eraser,
  Hand,
  Highlighter,
  ImagePlus,
  Lasso,
  Mic,
  Minus,
  MoreHorizontal,
  PenTool,
  Pipette,
  Plus,
  Redo2,
  Ruler,
  Shapes,
  ShieldCheck,
  Sigma,
  Square,
  StickyNote,
  Trash2,
  Type,
  Undo2
} from 'lucide-react'
import { toast } from 'sonner'
import { PEN_PROFILES, type PenStyleId } from '@renderer/lib/inkEngine'
import { SHAPE_LIST } from '@renderer/lib/shapeEngine'
import {
  useToolStore,
  type ActiveToolId,
  type EraserModeId
} from '@renderer/stores/toolStore'
import { useAnnotationStore } from '@renderer/stores/annotationStore'
import { useEditorStore } from '@renderer/stores/editorStore'
import { getCopiedImage } from '@renderer/components/objects/ObjectsLayer'
import {
  CleanSwitch,
  PenStyleGlyph,
  PrecisionSlider,
  ShapeIconSvg
} from './StudioFlyoutControls'

const SPECTRUM_SWATCHES = [
  '#111116', '#333338', '#6b6b72', '#a1a1aa', '#e4e4e7', '#ffffff',
  '#fde047', '#f59e0b', '#ef4444', '#f472b6', '#c084fc', '#7e22ce',
  '#84cc16', '#22c55e', '#2d7a64', '#60a5fa', '#6366f1', '#3730a3',
  '#dc2626', '#2563eb', '#facc15', '#16a34a', '#ec4899', '#65a30d',
  '#06b6d4', '#a855f7', '#0284c7', '#0f172a', '#4f46e5', '#d97706',
  '#b91c1c', '#ea580c', '#15803d', '#a21caf', '#be185d', '#9d174d',
  '#831843', '#6b21a8', '#7c3aed', '#0d9488'
]

const PEN_SIZE_PRESETS = [1.5, 2.5, 4, 6.5, 11]
const ERASER_SIZE_PRESETS = [10, 18, 28, 40]
const HL_SIZE_PRESETS = [12, 18, 26, 36]
const LASER_COLORS = ['#ef4444', '#f43f5e', '#3b82f6', '#10b981', '#a855f7', '#f59e0b']

/** Custom presenter Laser Pointer wand + emitting beam icon (replaces generic Sparkles) */
function LaserPointerIcon({
  className = 'h-[18px] w-[18px]',
  strokeWidth = 1.9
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
      {/* Angled presenter wand */}
      <path d="M4.5 19.5 L13.5 10.5" />
      <path d="M6.5 17.5 L11.5 12.5" strokeWidth={strokeWidth + 0.8} />
      {/* Laser emitter dot */}
      <circle cx="16.5" cy="7.5" r="2" fill="currentColor" stroke="none" />
      {/* Focused laser rays */}
      <line x1="16.5" y1="2.5" x2="16.5" y2="4.2" />
      <line x1="21.5" y1="7.5" x2="19.8" y2="7.5" />
      <line x1="20.1" y1="3.9" x2="18.9" y2="5.1" />
      <line x1="20.1" y1="11.1" x2="18.9" y2="9.9" />
    </svg>
  )
}

const POPOVER_ANIM = {
  duration: 0.14,
  ease: [0.22, 1, 0.36, 1] as const
}

function isLightHex(hex: string): boolean {
  const clean = hex.replace('#', '')
  if (clean.length !== 6) return false
  const r = parseInt(clean.slice(0, 2), 16)
  const g = parseInt(clean.slice(2, 4), 16)
  const b = parseInt(clean.slice(4, 6), 16)
  return r * 0.299 + g * 0.587 + b * 0.114 > 186
}

declare global {
  interface Window {
    EyeDropper?: new () => { open: () => Promise<{ sRGBHex: string }> }
  }
}

export function FloatingToolbar() {
  const {
    activeTool,
    openFlyout,
    penStyle,
    penSize,
    penOpacity,
    penPressure,
    penDash,
    holdToShape,
    highlighterSize,
    highlighterOpacity,
    highlighterColor,
    highlighterStraightLine,
    eraserMode,
    eraserSize,
    erasePen,
    eraseHighlighter,
    eraseLines,
    eraseShapes,
    shapeType,
    shapeStrokeWidth,
    shapeFillEnabled,
    shapeDash,
    lassoMode,
    lassoPen,
    lassoHighlighter,
    lassoShapes,
    ruler,
    protractor,
    laserMode,
    laserColor,
    colorSwatches,
    activeColor,
    stylusOnly,
    toolbarDock,
    selectTool,
    setOpenFlyout,
    setPenStyle,
    setPenConfig,
    setHighlighterConfig,
    setEraserConfig,
    setShapeConfig,
    setLassoConfig,
    toggleRuler,
    toggleProtractor,
    setLaserConfig,
    selectColor,
    addColorSwatch,
    replaceColorSwatch,
    removeColorSwatch,
    toggleStylusOnly,
    setToolbarDock
  } = useToolStore()

  const undoStackLen = useAnnotationStore((s) => s.undoStack.length)
  const redoStackLen = useAnnotationStore((s) => s.redoStack.length)
  const saveStatus = useAnnotationStore((s) => s.saveStatus)
  const undo = useAnnotationStore((s) => s.undo)
  const redo = useAnnotationStore((s) => s.redo)
  const clearPage = useAnnotationStore((s) => s.clearPage)
  const mutatePage = useAnnotationStore((s) => s.mutatePage)
  const flushAllDirty = useAnnotationStore((s) => s.flushAllDirty)

  const activeDoc = useEditorStore((s) => s.activeDoc)
  const currentPageIndex = useEditorStore((s) => s.currentPageIndex)

  const dockRef = useRef<HTMLDivElement | null>(null)
  const [customHex, setCustomHex] = useState('#7c3aed')
  const [showCustomInput, setShowCustomInput] = useState(false)
  // null = adding a new pinned swatch via '+'; number = editing/replacing that exact pinned slot!
  const [editingSwatchIdx, setEditingSwatchIdx] = useState<number | null>(null)
  const [recording, setRecording] = useState(false)
  const [recordSec, setRecordSec] = useState(0)
  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const recordChunksRef = useRef<Blob[]>([])
  const recordTimerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const imageInputRef = useRef<HTMLInputElement | null>(null)

  const currentPage = activeDoc?.manifest.pages[currentPageIndex] ?? null

  // Close flyouts smoothly when clicking outside the dock
  useEffect(() => {
    if (!openFlyout) return
    const onDown = (e: PointerEvent) => {
      if (dockRef.current && !dockRef.current.contains(e.target as Node)) {
        setOpenFlyout(null)
      }
    }
    window.addEventListener('pointerdown', onDown, true)
    return () => window.removeEventListener('pointerdown', onDown, true)
  }, [openFlyout, setOpenFlyout])

  const handleSelectTool = (id: ActiveToolId) => {
    if (id !== 'lasso') {
      window.dispatchEvent(new CustomEvent('notify:deselect-objects'))
    }
    selectTool(id)
  }

  const handleToggleRuler = () => {
    const turningOn = !useToolStore.getState().ruler.visible
    toggleRuler()
    if (turningOn) {
      useToolStore.getState().setActiveToolSilent('lasso')
    }
    setOpenFlyout(null)
  }

  const handleToggleProtractor = () => {
    const turningOn = !useToolStore.getState().protractor.visible
    toggleProtractor()
    if (turningOn) {
      useToolStore.getState().setActiveToolSilent('lasso')
    }
    setOpenFlyout(null)
  }

  const insertTextBoxQuick = () => {
    if (!currentPage) return
    const isDarkBg =
      currentPage.kind === 'template' &&
      (currentPage.paperColor || '#1b1b22').toLowerCase() !== '#ffffff'
    const id = `tb_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`
    mutatePage(currentPage.id, (prev) => ({
      ...prev,
      textBoxes: [
        ...prev.textBoxes,
        {
          id,
          x: 72,
          y: 120 + (prev.textBoxes.length % 5) * 32,
          w: 300,
          h: 96,
          text: '',
          fontFamily: '"Plus Jakarta Sans Variable", "Segoe UI Variable", sans-serif',
          fontSize: 16,
          bold: false,
          italic: false,
          underline: false,
          align: 'left',
          color: isDarkBg ? '#f4f4f6' : '#18181b',
          bgColor: 'transparent',
          zIndex: 10
        }
      ]
    }))
    useToolStore.getState().setActiveToolSilent('lasso')
    setOpenFlyout(null)
    requestAnimationFrame(() => {
      window.dispatchEvent(new CustomEvent('notify:select-object', { detail: { id } }))
    })
  }

  const insertMathBoxQuick = () => {
    if (!currentPage) return
    const isDarkBg =
      currentPage.kind === 'template' &&
      (currentPage.paperColor || '#1b1b22').toLowerCase() !== '#ffffff'
    const id = `mb_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`
    mutatePage(currentPage.id, (prev) => ({
      ...prev,
      mathBoxes: [
        ...prev.mathBoxes,
        {
          id,
          x: 88,
          y: 150 + (prev.mathBoxes.length % 4) * 44,
          latex: '\\ce{Zn(s) + Cu^{2+}(aq) -> Zn^{2+}(aq) + Cu(s)}',
          fontSize: 18,
          color: isDarkBg ? '#f4f4f6' : '#18181b',
          displayMode: true,
          zIndex: 12
        }
      ]
    }))
    useToolStore.getState().setActiveToolSilent('lasso')
    setOpenFlyout(null)
    requestAnimationFrame(() => {
      window.dispatchEvent(new CustomEvent('notify:select-object', { detail: { id } }))
    })
    toast.success('Inserted Math & Chemistry equation (click to edit)')
  }

  const insertStickyQuick = () => {
    if (!currentPage) return
    const id = `sn_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`
    mutatePage(currentPage.id, (prev) => ({
      ...prev,
      stickyNotes: [
        ...prev.stickyNotes,
        {
          id,
          x: 280,
          y: 110 + (prev.stickyNotes.length % 4) * 36,
          w: 260,
          h: 200,
          text: '',
          color: '#fef3c7',
          collapsed: false,
          zIndex: 15
        }
      ]
    }))
    useToolStore.getState().setActiveToolSilent('lasso')
    setOpenFlyout(null)
    requestAnimationFrame(() => {
      window.dispatchEvent(new CustomEvent('notify:select-object', { detail: { id } }))
    })
  }

  const insertImageFile = async (file: File) => {
    if (!activeDoc || !currentPage) return
    if (!file.type.startsWith('image/')) {
      toast.error('Only PNG, JPEG, WebP, or SVG images can be inserted')
      return
    }
    try {
      const buf = await file.arrayBuffer()
      if (buf.byteLength === 0) throw new Error('Empty image file')
      let w = 300
      let h = 200
      try {
        const objUrl = URL.createObjectURL(file)
        const dim = await new Promise<{ nw: number; nh: number }>((resolve, reject) => {
          const im = new Image()
          im.onload = () => resolve({ nw: im.naturalWidth, nh: im.naturalHeight })
          im.onerror = reject
          im.src = objUrl
        })
        URL.revokeObjectURL(objUrl)
        if (dim.nw > 0 && dim.nh > 0) {
          const maxW = 360
          const scale = Math.min(1, maxW / dim.nw)
          w = Math.max(80, Math.round(dim.nw * scale))
          h = Math.max(60, Math.round(dim.nh * scale))
        }
      } catch {
        // Fallback size
      }
      const ext = file.type.split('/')[1]?.replace('svg+xml', 'svg') || 'png'
      const assetFileName = await window.notifyAPI.annotations.saveAsset(
        activeDoc.entry.relDir,
        activeDoc.entry.id,
        new Uint8Array(buf),
        ext
      )
      const id = `im_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`
      mutatePage(currentPage.id, (prev) => ({
        ...prev,
        images: [
          ...prev.images,
          {
            id,
            x: 96,
            y: 120,
            w,
            h,
            assetFileName,
            opacity: 1,
            borderRadius: 6,
            zIndex: 8
          }
        ]
      }))
      useToolStore.getState().setActiveToolSilent('lasso')
      requestAnimationFrame(() => {
        window.dispatchEvent(new CustomEvent('notify:select-object', { detail: { id } }))
      })
      toast.success('Image pasted onto page')
    } catch {
      toast.error('Could not insert image')
    }
  }

  const toggleVoiceRecording = async () => {
    if (!activeDoc || !currentPage) return
    if (recording && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop()
      setRecording(false)
      if (recordTimerRef.current) {
        clearInterval(recordTimerRef.current)
        recordTimerRef.current = null
      }
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const recorder = new MediaRecorder(stream)
      recordChunksRef.current = []
      const startedAt = Date.now()
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) recordChunksRef.current.push(e.data)
      }
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop())
        const blob = new Blob(recordChunksRef.current, { type: 'audio/webm' })
        const bytes = new Uint8Array(await blob.arrayBuffer())
        const durationSec = Math.max(1, Math.round((Date.now() - startedAt) / 1000))
        const audioFileName = await window.notifyAPI.annotations.saveAudio(
          activeDoc.entry.relDir,
          activeDoc.entry.id,
          bytes,
          'webm'
        )
        mutatePage(currentPage.id, (prev) => ({
          ...prev,
          audioPins: [
            ...prev.audioPins,
            {
              id: `au_${Date.now().toString(36)}`,
              x: 42,
              y: 88 + (prev.audioPins.length % 5) * 34,
              audioFileName,
              label: `Voice Note (${durationSec}s)`,
              durationSec,
              createdAt: new Date().toISOString()
            }
          ]
        }))
        toast.success('Voice note pinned to page')
      }
      mediaRecorderRef.current = recorder
      recorder.start()
      setRecordSec(0)
      setRecording(true)
      setOpenFlyout(null)
      recordTimerRef.current = setInterval(() => setRecordSec((s) => s + 1), 1000)
    } catch {
      toast.error('Microphone access unavailable')
    }
  }

  // Global Ctrl+V clipboard paste (OS image OR internal cut/copy image)
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      if (
        document.activeElement instanceof HTMLInputElement ||
        document.activeElement instanceof HTMLTextAreaElement
      ) {
        return
      }
      const items = e.clipboardData?.items
      if (items) {
        for (const item of Array.from(items)) {
          if (item.type.startsWith('image/')) {
            const file = item.getAsFile()
            if (file) {
              e.preventDefault()
              void insertImageFile(file)
              return
            }
          }
        }
      }
      const internalImg = getCopiedImage()
      if (internalImg && currentPage) {
        e.preventDefault()
        const id = `im_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`
        mutatePage(currentPage.id, (prev) => ({
          ...prev,
          images: [
            ...prev.images,
            {
              ...internalImg,
              id,
              x: internalImg.x + 20,
              y: internalImg.y + 20
            }
          ]
        }))
        useToolStore.getState().setActiveToolSilent('lasso')
        requestAnimationFrame(() => {
          window.dispatchEvent(new CustomEvent('notify:select-object', { detail: { id } }))
        })
        toast.success('Pasted image onto page')
      }
    }
    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeDoc, currentPageIndex])

  useEffect(() => {
    const onBeforeUnload = () => void flushAllDirty()
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [flushAllDirty])

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        document.activeElement instanceof HTMLInputElement ||
        document.activeElement instanceof HTMLTextAreaElement ||
        (document.activeElement as HTMLElement | null)?.isContentEditable
      ) {
        return
      }
      const key = e.key.toLowerCase()
      if ((e.ctrlKey || e.metaKey) && key === 'z') {
        e.preventDefault()
        if (e.shiftKey) redo()
        else undo()
      } else if ((e.ctrlKey || e.metaKey) && key === 'y') {
        e.preventDefault()
        redo()
      } else if (!e.ctrlKey && !e.metaKey && !e.altKey) {
        if (key === 'p') handleSelectTool('pen')
        else if (key === 'h') handleSelectTool('highlighter')
        else if (key === 'e') handleSelectTool('eraser')
        else if (key === 'l') handleSelectTool('line')
        else if (key === 's') handleSelectTool('shape')
        else if (key === 'a') handleSelectTool('lasso')
        else if (key === 't') handleSelectTool('text')
        else if (key === 'm') insertMathBoxQuick()
        else if (key === 'n') insertStickyQuick()
        else if (key === 'k') handleSelectTool('laser')
        else if (key === 'r') handleToggleRuler()
        else if (key === 'g') handleToggleProtractor()
        else if (key === 'v') handleSelectTool('pan')
        else if (key === 'escape') {
          setOpenFlyout(null)
          window.dispatchEvent(new CustomEvent('notify:deselect-objects'))
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [redo, selectTool, setOpenFlyout, toggleProtractor, toggleRuler, undo])

  const currentColor =
    activeTool === 'highlighter'
      ? highlighterColor
      : activeTool === 'laser'
        ? laserColor
        : activeColor

  const handleEyeDropper = async () => {
    if (!window.EyeDropper) {
      toast.info('Eyedropper unavailable on this display driver')
      return
    }
    try {
      const picker = new window.EyeDropper()
      const res = await picker.open()
      if (res?.sRGBHex) {
        addColorSwatch(res.sRGBHex)
        toast.success(`Picked ${res.sRGBHex}`)
      }
    } catch {
      // Cancelled
    }
  }

  const handleClearCurrentPage = (clearAll = false) => {
    const page = activeDoc?.manifest.pages[currentPageIndex]
    if (!page) return
    if (clearAll) {
      clearPage(page.id, { clearAll: true })
    } else {
      clearPage(page.id, {
        erasePen,
        eraseHighlighter,
        eraseLines,
        eraseShapes
      })
    }
    setOpenFlyout(null)
    toast.success(
      clearAll
        ? `Cleared everything on Page ${currentPageIndex + 1}`
        : `Cleared selected ink/shapes on Page ${currentPageIndex + 1}`,
      {
        action: { label: 'Undo', onClick: undo }
      }
    )
  }

  const primaryTools: Array<{
    id: ActiveToolId
    label: string
    shortcut: string
    Icon: typeof PenTool
    hasMenu?: boolean
  }> = [
    { id: 'pen', label: 'Pen', shortcut: 'P', Icon: PenTool, hasMenu: true },
    { id: 'highlighter', label: 'Highlighter', shortcut: 'H', Icon: Highlighter, hasMenu: true },
    { id: 'eraser', label: 'Eraser', shortcut: 'E', Icon: Eraser, hasMenu: true },
    { id: 'line', label: 'Line', shortcut: 'L', Icon: Minus },
    { id: 'shape', label: 'Shapes', shortcut: 'S', Icon: Shapes, hasMenu: true },
    { id: 'lasso', label: 'Select / Lasso', shortcut: 'A', Icon: Lasso, hasMenu: true },
    { id: 'laser', label: 'Laser Pointer', shortcut: 'K', Icon: LaserPointerIcon as unknown as typeof PenTool },
    { id: 'pan', label: 'Pan', shortcut: 'V', Icon: Hand }
  ]

  const isBottom = toolbarDock === 'bottom'
  const popPos = isBottom ? 'bottom-full mb-3' : 'top-full mt-3'

  return (
    <div
      ref={dockRef}
      className={`pointer-events-none absolute inset-x-0 z-40 flex justify-center cursor-default select-none ${
        isBottom ? 'bottom-5' : 'top-3.5'
      }`}
    >
      {/* BRAND-NEW MINIMALIST STUDIO MATERIAL DOCK */}
      <div className="notify-material pointer-events-auto relative flex h-[52px] items-center gap-1 rounded-[18px] px-2.5">
        {/* Undo / Redo */}
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            disabled={undoStackLen === 0}
            onClick={undo}
            title="Undo (Ctrl+Z)"
            aria-label="Undo"
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:cursor-default disabled:opacity-30"
          >
            <Undo2 className="h-[17px] w-[17px]" strokeWidth={1.85} />
          </button>
          <button
            type="button"
            disabled={redoStackLen === 0}
            onClick={redo}
            title="Redo (Ctrl+Y)"
            aria-label="Redo"
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:cursor-default disabled:opacity-30"
          >
            <Redo2 className="h-[17px] w-[17px]" strokeWidth={1.85} />
          </button>
        </div>

        <span className="mx-1.5 h-6 w-px bg-[var(--border-subtle)]" />

        {/* Core Tools */}
        <div className="flex items-center gap-1">
          {primaryTools.map(({ id, label, shortcut, Icon, hasMenu }) => {
            const active = activeTool === id
            return (
              <button
                key={id}
                type="button"
                onClick={() => handleSelectTool(id)}
                title={`${label} (${shortcut})${hasMenu ? ' — Click again for settings' : ''}`}
                aria-label={label}
                className={`relative flex h-9.5 w-9.5 cursor-pointer items-center justify-center rounded-xl transition-colors ${
                  active
                    ? 'bg-[var(--accent)] text-[var(--accent-fg)] shadow-sm'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Icon className="h-[18px] w-[18px]" strokeWidth={active ? 2.15 : 1.8} />
                {hasMenu && active && (
                  <span className="absolute bottom-[3px] h-[3px] w-3 rounded-full bg-current opacity-65" />
                )}
              </button>
            )
          })}
        </div>

        <span className="mx-1.5 h-6 w-px bg-[var(--border-subtle)]" />

        {/* Pinned Color Swatches Rack (Tap once to select; tap active '⌄' swatch again to change its color!) */}
        <div className="flex items-center gap-1.5">
          <div
            onWheel={(e) => {
              if (Math.abs(e.deltaY) > 0 && e.currentTarget.scrollWidth > e.currentTarget.clientWidth) {
                e.preventDefault()
                e.currentTarget.scrollLeft += e.deltaY
              }
            }}
            className="flex max-w-[320px] items-center gap-2 overflow-x-auto px-1.5 py-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {colorSwatches.map((hex, idx) => {
              const active = currentColor.toLowerCase() === hex.toLowerCase()
              const light = isLightHex(hex)
              return (
                <button
                  key={`${hex}-${idx}`}
                  type="button"
                  onClick={() => {
                    if (active) {
                      // 2nd tap on active pinned swatch opens palette to change THIS exact slot!
                      if (openFlyout === 'color' && editingSwatchIdx === idx) {
                        setOpenFlyout(null)
                        setEditingSwatchIdx(null)
                      } else {
                        setEditingSwatchIdx(idx)
                        setCustomHex(hex)
                        setOpenFlyout('color')
                      }
                    } else {
                      selectColor(hex)
                      if (openFlyout === 'color') {
                        setOpenFlyout(null)
                        setEditingSwatchIdx(null)
                      }
                    }
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault()
                    removeColorSwatch(hex)
                  }}
                  title={
                    active
                      ? `${hex} — Click again to change this pinned color (Right-click to remove)`
                      : `${hex} — Click to use (Right-click to remove)`
                  }
                  aria-label={`Pinned color ${idx + 1}: ${hex}`}
                  className={`relative flex h-[26px] w-[26px] shrink-0 cursor-pointer items-center justify-center rounded-full transition-shadow ${
                    active
                      ? 'ring-2 ring-[var(--accent)] ring-offset-2 ring-offset-[var(--bg-material)]'
                      : 'hover:ring-2 hover:ring-[var(--border-strong)] hover:ring-offset-1 hover:ring-offset-[var(--bg-material)]'
                  }`}
                  style={{
                    backgroundColor: hex,
                    boxShadow: light
                      ? 'inset 0 0 0 1.25px rgba(15, 23, 42, 0.28)'
                      : 'inset 0 0 0 1px rgba(255, 255, 255, 0.16)'
                  }}
                >
                  {active && (
                    <ChevronDown
                      className={`h-3.5 w-3.5 ${light ? 'text-neutral-900' : 'text-white'}`}
                      strokeWidth={2.75}
                    />
                  )}
                </button>
              )
            })}
          </div>

          <button
            type="button"
            onClick={() => {
              if (openFlyout === 'color' && editingSwatchIdx === null) {
                setOpenFlyout(null)
              } else {
                setEditingSwatchIdx(null)
                setOpenFlyout('color')
              }
            }}
            title="Pin a New Color to Dock"
            aria-label="Custom colors"
            className={`flex h-[26px] w-[26px] shrink-0 cursor-pointer items-center justify-center rounded-full border-2 border-dashed transition-colors ${
              openFlyout === 'color' && editingSwatchIdx === null
                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'border-[var(--border-strong)] text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--accent)]'
            }`}
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={2.5} />
          </button>
        </div>

        <span className="mx-1.5 h-6 w-px bg-[var(--border-subtle)]" />

        {/* Right Controls: Palm Rejection, Ruler quick button, Dock toggle, Insert/More */}
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={() => {
              toggleStylusOnly()
              toast.info(
                stylusOnly ? 'Touch & mouse drawing enabled' : 'Palm Rejection ON (Stylus Only)'
              )
            }}
            title={stylusOnly ? 'Palm Rejection: ON' : 'Palm Rejection: OFF'}
            aria-label="Toggle Palm Rejection"
            className={`flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl transition-colors ${
              stylusOnly
                ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
            }`}
          >
            <ShieldCheck className="h-[17px] w-[17px]" strokeWidth={1.85} />
          </button>

          <button
            type="button"
            onClick={() => setToolbarDock(isBottom ? 'top' : 'bottom')}
            title={isBottom ? 'Move Dock to Top' : 'Move Dock to Bottom'}
            aria-label="Toggle dock position"
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            {isBottom ? (
              <ArrowUpToLine className="h-[16px] w-[16px]" strokeWidth={1.85} />
            ) : (
              <ArrowDownToLine className="h-[16px] w-[16px]" strokeWidth={1.85} />
            )}
          </button>

          {recording && (
            <button
              type="button"
              onClick={() => void toggleVoiceRecording()}
              className="mx-1 flex h-8 cursor-pointer items-center gap-1.5 rounded-xl bg-rose-500/18 px-2.5 text-[12px] font-semibold text-rose-500 tabular-nums hover:bg-rose-500/25"
            >
              <Square className="h-3 w-3 fill-current" />
              {String(Math.floor(recordSec / 60)).padStart(2, '0')}:
              {String(recordSec % 60).padStart(2, '0')}
            </button>
          )}

          <button
            type="button"
            onClick={() => setOpenFlyout(openFlyout === 'more' ? null : 'more')}
            title="Tools & Insert (Ruler, Protractor, Sticky, Math, Image, Voice)"
            aria-label="More precision tools"
            className={`flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl transition-colors ${
              openFlyout === 'more' || ruler.visible || protractor.visible
                ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
            }`}
          >
            <MoreHorizontal className="h-[18px] w-[18px]" strokeWidth={2} />
          </button>

          {saveStatus !== 'idle' && (
            <span
              title={saveStatus === 'saving' ? 'Saving...' : 'Saved'}
              className={`ml-1 mr-1 h-2 w-2 rounded-full ${
                saveStatus === 'saving' ? 'animate-pulse bg-amber-500' : 'bg-emerald-500'
              }`}
            />
          )}
        </div>

        <input
          ref={imageInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/svg+xml"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) void insertImageFile(f)
            e.target.value = ''
          }}
        />

        {/* ====================================================================
            REBUILT CLEAN MATERIAL FLYOUTS
            ==================================================================== */}
        <AnimatePresence>
          {/* PEN FLYOUT */}
          {openFlyout === 'pen' && (
            <motion.div
              key="dock-pen"
              initial={{ opacity: 0, y: isBottom ? 6 : -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: isBottom ? 4 : -4 }}
              transition={POPOVER_ANIM}
              className={`notify-material absolute left-10 ${popPos} z-50 w-[308px] cursor-default rounded-2xl p-4`}
            >
              {/* Quick Physical Thickness Dot Presets */}
              <div className="mb-4 flex items-center justify-between gap-1.5 rounded-xl bg-[var(--bg-canvas)] p-1.5 ring-1 ring-[var(--border-subtle)]">
                {PEN_SIZE_PRESETS.map((sz) => {
                  const active = Math.abs(penSize - sz) < 0.4
                  const dotPx = Math.min(20, Math.max(5, sz * 1.8))
                  return (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => setPenConfig({ penSize: sz })}
                      title={`${sz} pt`}
                      className={`flex h-9 flex-1 cursor-pointer items-center justify-center rounded-lg transition-colors ${
                        active
                          ? 'bg-[var(--accent-soft)] ring-1 ring-[var(--accent)]'
                          : 'hover:bg-[var(--bg-hover)]'
                      }`}
                    >
                      <span
                        className="rounded-full"
                        style={{
                          width: dotPx,
                          height: dotPx,
                          backgroundColor: activeColor,
                          boxShadow: isLightHex(activeColor)
                            ? '0 0 0 1px rgba(15,23,42,0.35)'
                            : undefined
                        }}
                      />
                    </button>
                  )
                })}
              </div>

              {/* 2x3 Clean Pen Nib Grid */}
              <div className="grid grid-cols-3 gap-1.5">
                {(Object.keys(PEN_PROFILES) as PenStyleId[]).map((id) => {
                  const active = penStyle === id
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setPenStyle(id)}
                      className={`flex cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border px-2 py-2.5 transition-colors ${
                        active
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <PenStyleGlyph styleId={id} />
                      <span className="text-[11px] font-semibold text-[var(--text-primary)]">
                        {PEN_PROFILES[id].label}
                      </span>
                    </button>
                  )
                })}
              </div>

              <div className="mt-4 space-y-3">
                <PrecisionSlider
                  label="Stroke Size"
                  valueLabel={`${penSize.toFixed(1)} pt`}
                  min={0.5}
                  max={20}
                  step={0.5}
                  value={penSize}
                  onChange={(v) => setPenConfig({ penSize: v })}
                />
                <PrecisionSlider
                  label="Opacity"
                  valueLabel={`${Math.round(penOpacity * 100)}%`}
                  min={0.2}
                  max={1}
                  step={0.05}
                  value={penOpacity}
                  onChange={(v) => setPenConfig({ penOpacity: v })}
                />

                <div className="grid grid-cols-3 gap-1 rounded-xl bg-[var(--bg-canvas)] p-1 ring-1 ring-[var(--border-subtle)]">
                  {(['solid', 'dashed', 'dotted'] as const).map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setPenConfig({ penDash: d })}
                      className={`cursor-pointer rounded-lg py-1.5 text-[11.5px] font-semibold capitalize transition-colors ${
                        penDash === d
                          ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs ring-1 ring-[var(--border-subtle)]'
                          : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {d}
                    </button>
                  ))}
                </div>

                <div className="border-t border-[var(--border-subtle)] pt-1.5">
                  <CleanSwitch
                    label="Stylus Pressure"
                    checked={penPressure}
                    onChange={() => setPenConfig({ penPressure: !penPressure })}
                  />
                  <CleanSwitch
                    label="Hold-to-Shape Snap"
                    checked={holdToShape}
                    onChange={() => setPenConfig({ holdToShape: !holdToShape })}
                  />
                </div>
              </div>
            </motion.div>
          )}

          {/* HIGHLIGHTER FLYOUT */}
          {openFlyout === 'highlighter' && (
            <motion.div
              key="dock-hl"
              initial={{ opacity: 0, y: isBottom ? 6 : -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: isBottom ? 4 : -4 }}
              transition={POPOVER_ANIM}
              className={`notify-material absolute left-20 ${popPos} z-50 w-[280px] cursor-default rounded-2xl p-4`}
            >
              <div className="mb-4 flex items-center gap-1.5 rounded-xl bg-[var(--bg-canvas)] p-1.5 ring-1 ring-[var(--border-subtle)]">
                {HL_SIZE_PRESETS.map((sz) => {
                  const active = Math.abs(highlighterSize - sz) < 2
                  return (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => setHighlighterConfig({ highlighterSize: sz })}
                      className={`flex h-9 flex-1 cursor-pointer items-center justify-center rounded-lg text-[11.5px] font-semibold tabular-nums transition-colors ${
                        active
                          ? 'bg-[var(--accent-soft)] text-[var(--accent)] ring-1 ring-[var(--accent)]'
                          : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                      }`}
                    >
                      {sz}
                    </button>
                  )
                })}
              </div>

              <div className="space-y-3">
                <PrecisionSlider
                  label="Tip Width"
                  valueLabel={`${highlighterSize} pt`}
                  min={8}
                  max={44}
                  step={2}
                  value={highlighterSize}
                  onChange={(v) => setHighlighterConfig({ highlighterSize: v })}
                />
                <PrecisionSlider
                  label="Opacity"
                  valueLabel={`${Math.round(highlighterOpacity * 100)}%`}
                  min={0.18}
                  max={0.62}
                  step={0.02}
                  value={highlighterOpacity}
                  onChange={(v) => setHighlighterConfig({ highlighterOpacity: v })}
                />
                <div className="border-t border-[var(--border-subtle)] pt-1.5">
                  <CleanSwitch
                    label="Auto-Straight Line"
                    checked={highlighterStraightLine}
                    onChange={() =>
                      setHighlighterConfig({ highlighterStraightLine: !highlighterStraightLine })
                    }
                  />
                </div>
              </div>
            </motion.div>
          )}

          {/* ERASER FLYOUT */}
          {openFlyout === 'eraser' && (
            <motion.div
              key="dock-eraser"
              initial={{ opacity: 0, y: isBottom ? 6 : -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: isBottom ? 4 : -4 }}
              transition={POPOVER_ANIM}
              className={`notify-material absolute left-28 ${popPos} z-50 w-[292px] cursor-default rounded-2xl p-4`}
            >
              <div className="grid grid-cols-3 gap-1 rounded-xl bg-[var(--bg-canvas)] p-1 ring-1 ring-[var(--border-subtle)]">
                {(
                  [
                    { id: 'partial', label: 'Precision' },
                    { id: 'stroke', label: 'Stroke' },
                    { id: 'highlighter-only', label: 'Highlight' }
                  ] as Array<{ id: EraserModeId; label: string }>
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setEraserConfig({ eraserMode: m.id })}
                    className={`cursor-pointer rounded-lg py-1.5 text-[11.5px] font-semibold transition-colors ${
                      eraserMode === m.id
                        ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs ring-1 ring-[var(--border-subtle)]'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              {/* Quick Circle Size Presets */}
              <div className="mt-3.5 flex items-center gap-1.5 rounded-xl bg-[var(--bg-canvas)] p-1.5 ring-1 ring-[var(--border-subtle)]">
                {ERASER_SIZE_PRESETS.map((sz) => {
                  const active = Math.abs(eraserSize - sz) <= 2
                  const d = Math.min(24, Math.max(8, sz * 0.55))
                  return (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => setEraserConfig({ eraserSize: sz })}
                      title={`${sz} pt`}
                      className={`flex h-9 flex-1 cursor-pointer items-center justify-center rounded-lg transition-colors ${
                        active
                          ? 'bg-[var(--accent-soft)] ring-1 ring-[var(--accent)]'
                          : 'hover:bg-[var(--bg-hover)]'
                      }`}
                    >
                      <span
                        className="rounded-full border-2 border-[var(--text-primary)]"
                        style={{ width: d, height: d }}
                      />
                    </button>
                  )
                })}
              </div>

              <div className="mt-3.5">
                <PrecisionSlider
                  label="Eraser Diameter"
                  valueLabel={`${eraserSize} pt`}
                  min={6}
                  max={56}
                  step={2}
                  value={eraserSize}
                  onChange={(v) => setEraserConfig({ eraserSize: v })}
                />
              </div>

              <div className="mt-2 border-t border-[var(--border-subtle)] pt-1.5">
                <CleanSwitch
                  label="Pen Strokes"
                  checked={erasePen}
                  onChange={() => setEraserConfig({ erasePen: !erasePen })}
                />
                <CleanSwitch
                  label="Highlighter"
                  checked={eraseHighlighter}
                  onChange={() => setEraserConfig({ eraseHighlighter: !eraseHighlighter })}
                />
                <CleanSwitch
                  label="Lines & Arrows"
                  checked={eraseLines}
                  onChange={() => setEraserConfig({ eraseLines: !eraseLines })}
                />
                <CleanSwitch
                  label="Shapes"
                  checked={eraseShapes}
                  onChange={() => setEraserConfig({ eraseShapes: !eraseShapes })}
                />
              </div>

              <div className="mt-2.5 space-y-1.5 border-t border-[var(--border-subtle)] pt-2.5">
                <button
                  type="button"
                  onClick={() => handleClearCurrentPage(false)}
                  title="Clears only the checked items above (Pen, Highlighter, Lines, Shapes)"
                  className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/10 py-2 text-[12.5px] font-semibold text-rose-500 transition-colors hover:bg-rose-500/18"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Clear Page {currentPageIndex + 1}
                </button>
                <button
                  type="button"
                  onClick={() => handleClearCurrentPage(true)}
                  title="Clears everything on this page including text boxes, sticky notes, and images"
                  className="flex w-full cursor-pointer items-center justify-center rounded-lg py-1 text-[11px] font-medium text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-rose-500"
                >
                  Clear everything (incl. text &amp; images)
                </button>
              </div>
            </motion.div>
          )}

          {/* 16 GEOMETRIC SHAPES 4x4 ICON FLYOUT */}
          {openFlyout === 'shape' && (
            <motion.div
              key="dock-shape"
              initial={{ opacity: 0, y: isBottom ? 6 : -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: isBottom ? 4 : -4 }}
              transition={POPOVER_ANIM}
              className={`notify-material absolute left-28 ${popPos} z-50 w-[336px] cursor-default rounded-2xl p-4`}
            >
              <div className="grid grid-cols-4 gap-1.5">
                {SHAPE_LIST.map((sh) => {
                  const active = shapeType === sh.id
                  return (
                    <button
                      key={sh.id}
                      type="button"
                      title={sh.label}
                      onClick={() => setShapeConfig({ shapeType: sh.id })}
                      className={`flex cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border px-1 py-2.5 transition-colors ${
                        active
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <ShapeIconSvg shapeType={sh.id} />
                      <span className="w-full truncate text-center text-[10px] font-medium text-[var(--text-primary)]">
                        {sh.label
                          .replace(' / Oval', '')
                          .replace('Right Triangle', 'Right △')
                          .replace('Rounded Rect', 'Round')
                          .replace('Double Arrow', '2-Way')
                          .replace('Curved Arrow', 'Curved')}
                      </span>
                    </button>
                  )
                })}
              </div>

              <div className="mt-4 space-y-3 border-t border-[var(--border-subtle)] pt-3">
                <PrecisionSlider
                  label="Stroke Width"
                  valueLabel={`${shapeStrokeWidth} pt`}
                  min={1}
                  max={12}
                  step={0.5}
                  value={shapeStrokeWidth}
                  onChange={(v) => setShapeConfig({ shapeStrokeWidth: v })}
                />
                <div className="grid grid-cols-3 gap-1 rounded-xl bg-[var(--bg-canvas)] p-1 ring-1 ring-[var(--border-subtle)]">
                  {(['solid', 'dashed', 'dotted'] as const).map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setShapeConfig({ shapeDash: d })}
                      className={`cursor-pointer rounded-lg py-1.5 text-[11.5px] font-semibold capitalize transition-colors ${
                        shapeDash === d
                          ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs ring-1 ring-[var(--border-subtle)]'
                          : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {d}
                    </button>
                  ))}
                </div>
                <CleanSwitch
                  label="Soft Interior Fill"
                  checked={shapeFillEnabled}
                  onChange={() => setShapeConfig({ shapeFillEnabled: !shapeFillEnabled })}
                />
              </div>
            </motion.div>
          )}

          {/* LASSO FLYOUT */}
          {openFlyout === 'lasso' && (
            <motion.div
              key="dock-lasso"
              initial={{ opacity: 0, y: isBottom ? 6 : -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: isBottom ? 4 : -4 }}
              transition={POPOVER_ANIM}
              className={`notify-material absolute left-48 ${popPos} z-50 w-[256px] cursor-default rounded-2xl p-4`}
            >
              <div className="grid grid-cols-2 gap-1 rounded-xl bg-[var(--bg-canvas)] p-1 ring-1 ring-[var(--border-subtle)]">
                {(['freehand', 'rect'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setLassoConfig({ lassoMode: m })}
                    className={`cursor-pointer rounded-lg py-1.5 text-[12px] font-semibold transition-colors ${
                      lassoMode === m
                        ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs ring-1 ring-[var(--border-subtle)]'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {m === 'rect' ? 'Rectangle' : 'Freehand'}
                  </button>
                ))}
              </div>
              <div className="mt-2.5 border-t border-[var(--border-subtle)] pt-1.5">
                <CleanSwitch
                  label="Pen Strokes"
                  checked={lassoPen}
                  onChange={() => setLassoConfig({ lassoPen: !lassoPen })}
                />
                <CleanSwitch
                  label="Highlighter"
                  checked={lassoHighlighter}
                  onChange={() => setLassoConfig({ lassoHighlighter: !lassoHighlighter })}
                />
                <CleanSwitch
                  label="Shapes & Lines"
                  checked={lassoShapes}
                  onChange={() => setLassoConfig({ lassoShapes: !lassoShapes })}
                />
              </div>
            </motion.div>
          )}

          {/* MORE / PRECISION TOOLS & INSERT FLYOUT */}
          {openFlyout === 'more' && (
            <motion.div
              key="dock-more"
              initial={{ opacity: 0, y: isBottom ? 6 : -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: isBottom ? 4 : -4 }}
              transition={POPOVER_ANIM}
              className={`notify-material absolute right-0 ${popPos} z-50 w-[276px] cursor-default rounded-2xl p-2.5 text-[13px]`}
            >
              {/* Laser Mode Bar */}
              <div className="mb-2 rounded-xl bg-[var(--bg-canvas)] p-2.5 ring-1 ring-[var(--border-subtle)]">
                <div className="mb-2 flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-[12px] font-semibold text-[var(--text-primary)]">
                    <LaserPointerIcon className="h-4 w-4 text-rose-500" />
                    Laser Style
                  </span>
                  <div className="flex items-center gap-1">
                    {LASER_COLORS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => {
                          setLaserConfig({ laserColor: c })
                          handleSelectTool('laser')
                        }}
                        className={`h-4 w-4 cursor-pointer rounded-full ${
                          laserColor === c ? 'ring-2 ring-[var(--text-primary)] ring-offset-1 ring-offset-[var(--bg-canvas)]' : ''
                        }`}
                        style={{ backgroundColor: c }}
                      />
                    ))}
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {(['comet', 'dot', 'halo'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => {
                        setLaserConfig({ laserMode: m })
                        handleSelectTool('laser')
                      }}
                      className={`cursor-pointer rounded-lg py-1 text-[11px] font-semibold capitalize transition-colors ${
                        laserMode === m
                          ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                          : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-0.5">
                <button
                  type="button"
                  onClick={handleToggleRuler}
                  className={`flex w-full cursor-pointer items-center justify-between rounded-xl px-3 py-2 font-medium transition-colors ${
                    ruler.visible
                      ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Ruler className="h-4 w-4 text-[var(--accent)]" />
                    Ruler (Edge Snap)
                  </span>
                  <span className="text-[11px] text-[var(--text-muted)]">R</span>
                </button>

                <button
                  type="button"
                  onClick={handleToggleProtractor}
                  className={`flex w-full cursor-pointer items-center justify-between rounded-xl px-3 py-2 font-medium transition-colors ${
                    protractor.visible
                      ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Compass className="h-4 w-4 text-[var(--accent)]" />
                    Protractor (Arc Snap)
                  </span>
                  <span className="text-[11px] text-[var(--text-muted)]">G</span>
                </button>

                <div className="my-1.5 h-px bg-[var(--border-subtle)]" />

                <button
                  type="button"
                  onClick={insertTextBoxQuick}
                  className="flex w-full cursor-pointer items-center justify-between rounded-xl px-3 py-2 font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                >
                  <span className="flex items-center gap-2.5">
                    <Type className="h-4 w-4 text-[var(--accent)]" />
                    Text Box
                  </span>
                  <span className="text-[11px] text-[var(--text-muted)]">T</span>
                </button>

                <button
                  type="button"
                  onClick={insertMathBoxQuick}
                  className="flex w-full cursor-pointer items-center justify-between rounded-xl px-3 py-2 font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                >
                  <span className="flex items-center gap-2.5">
                    <Sigma className="h-4 w-4 text-[var(--accent)]" />
                    Math &amp; Chemistry
                  </span>
                  <span className="text-[11px] text-[var(--text-muted)]">M</span>
                </button>

                <button
                  type="button"
                  onClick={insertStickyQuick}
                  className="flex w-full cursor-pointer items-center justify-between rounded-xl px-3 py-2 font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                >
                  <span className="flex items-center gap-2.5">
                    <StickyNote className="h-4 w-4 text-amber-500" />
                    Sticky Note
                  </span>
                  <span className="text-[11px] text-[var(--text-muted)]">N</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setOpenFlyout(null)
                    imageInputRef.current?.click()
                  }}
                  className="flex w-full cursor-pointer items-center justify-between rounded-xl px-3 py-2 font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                >
                  <span className="flex items-center gap-2.5">
                    <ImagePlus className="h-4 w-4 text-sky-500" />
                    Insert Image (Ctrl+V)
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => void toggleVoiceRecording()}
                  className="flex w-full cursor-pointer items-center justify-between rounded-xl px-3 py-2 font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                >
                  <span className="flex items-center gap-2.5">
                    <Mic className={`h-4 w-4 ${recording ? 'text-rose-500' : 'text-emerald-500'}`} />
                    {recording ? 'Stop Recording' : 'Voice Note'}
                  </span>
                </button>
              </div>
            </motion.div>
          )}

          {/* 6-COLUMN LARGE CIRCULAR COLOR PALETTE FLYOUT (Edit Pinned Slot OR Pin New Color) */}
          {openFlyout === 'color' && (
            <motion.div
              key="dock-color"
              initial={{ opacity: 0, y: isBottom ? 6 : -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: isBottom ? 4 : -4 }}
              transition={POPOVER_ANIM}
              className={`notify-material absolute right-6 ${popPos} z-50 w-[296px] cursor-default rounded-2xl p-4`}
            >
              <div className="mb-3 flex items-center justify-between text-[11.5px] font-semibold text-[var(--text-secondary)]">
                <span>
                  {editingSwatchIdx !== null
                    ? `Change Pinned Color #${editingSwatchIdx + 1}`
                    : 'Pin New Color to Dock'}
                </span>
                {editingSwatchIdx !== null && colorSwatches.length > 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      removeColorSwatch(colorSwatches[editingSwatchIdx])
                      setEditingSwatchIdx(null)
                      setOpenFlyout(null)
                    }}
                    className="cursor-pointer text-[11px] font-semibold text-rose-500 hover:underline"
                  >
                    Unpin
                  </button>
                )}
              </div>

              <div className="grid grid-cols-6 gap-2.5">
                {SPECTRUM_SWATCHES.map((hex) => {
                  const selected = currentColor.toLowerCase() === hex.toLowerCase()
                  const light = isLightHex(hex)
                  return (
                    <button
                      key={hex}
                      type="button"
                      title={hex}
                      onClick={() => {
                        if (editingSwatchIdx !== null) {
                          replaceColorSwatch(editingSwatchIdx, hex)
                        } else {
                          addColorSwatch(hex)
                        }
                        setEditingSwatchIdx(null)
                        setOpenFlyout(null)
                      }}
                      className={`flex h-8 w-8 cursor-pointer items-center justify-center rounded-full transition-transform hover:scale-110 ${
                        selected
                          ? 'ring-2 ring-[var(--accent)] ring-offset-2 ring-offset-[var(--bg-material)]'
                          : ''
                      }`}
                      style={{
                        backgroundColor: hex,
                        boxShadow: light
                          ? 'inset 0 0 0 1.25px rgba(15, 23, 42, 0.25)'
                          : 'inset 0 0 0 1px rgba(255, 255, 255, 0.12)'
                      }}
                    >
                      {selected && (
                        <ChevronDown
                          className={`h-4 w-4 ${light ? 'text-neutral-900' : 'text-white'}`}
                          strokeWidth={2.75}
                        />
                      )}
                    </button>
                  )
                })}

                <button
                  type="button"
                  title="Custom Hex / Color Wheel"
                  onClick={() => setShowCustomInput((v) => !v)}
                  className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border-2 border-dashed border-[var(--accent)] text-[var(--accent)] transition-colors hover:bg-[var(--accent-soft)]"
                >
                  <Plus className="h-4 w-4" strokeWidth={2.5} />
                </button>
              </div>

              {showCustomInput && (
                <div className="mt-3 flex items-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] p-1.5">
                  <label
                    title="Open color wheel"
                    className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full border border-black/20"
                    style={{
                      backgroundColor: /^#[0-9a-fA-F]{6}$/.test(customHex) ? customHex : '#7c3aed'
                    }}
                  >
                    <input
                      type="color"
                      value={/^#[0-9a-fA-F]{6}$/.test(customHex) ? customHex : '#7c3aed'}
                      onChange={(e) => setCustomHex(e.target.value)}
                      className="sr-only"
                    />
                  </label>
                  <input
                    type="text"
                    value={customHex}
                    onChange={(e) => setCustomHex(e.target.value)}
                    placeholder="#7c3aed"
                    className="min-w-0 flex-1 bg-transparent px-1 text-[12.5px] font-semibold text-[var(--text-primary)] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (/^#[0-9a-fA-F]{6}$/.test(customHex)) {
                        if (editingSwatchIdx !== null) {
                          replaceColorSwatch(editingSwatchIdx, customHex)
                        } else {
                          addColorSwatch(customHex)
                        }
                        setShowCustomInput(false)
                        setEditingSwatchIdx(null)
                        setOpenFlyout(null)
                      }
                    }}
                    className="cursor-pointer rounded-lg bg-[var(--accent)] px-2.5 py-1 text-[11.5px] font-semibold text-[var(--accent-fg)]"
                  >
                    {editingSwatchIdx !== null ? 'Replace' : 'Pin'}
                  </button>
                </div>
              )}

              <div className="mt-4 flex items-center justify-between border-t border-[var(--border-subtle)] pt-3">
                <div className="flex items-center gap-3">
                  <span
                    className="h-8 w-8 rounded-full border border-[var(--border-strong)]"
                    style={{ backgroundColor: currentColor }}
                  />
                  <button
                    type="button"
                    onClick={() => void handleEyeDropper()}
                    title="Pick color from screen (Eyedropper)"
                    className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]"
                  >
                    <Pipette className="h-[18px] w-[18px]" strokeWidth={2} />
                  </button>
                </div>
                <span className="text-[12px] font-semibold uppercase text-[var(--text-muted)] tabular-nums">
                  {currentColor}
                </span>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}
