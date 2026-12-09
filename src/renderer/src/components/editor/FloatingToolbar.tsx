import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import {
  ArrowDownToLine,
  ArrowUpToLine,
  ChevronDown,
  Compass,
  Eraser,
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
import { SHAPE_LIST } from '@renderer/lib/shapeEngine'
import {
  MAX_PINNED_COLORS,
  useToolStore,
  type ActiveToolId,
  type EraserModeId
} from '@renderer/stores/toolStore'
import { useAnnotationStore } from '@renderer/stores/annotationStore'
import { useEditorStore } from '@renderer/stores/editorStore'
import { getCopiedImage } from '@renderer/components/objects/ObjectsLayer'
import { EASE_OUT_EXPO } from '@renderer/lib/motion'
import {
  CleanSwitch,
  LaserToolIcon,
  LassoToolIcon,
  LiveStrokePreview,
  PanHandIcon,
  PenInstrumentTray,
  PrecisionSlider,
  ShapeIconSvg
} from './StudioFlyoutControls'
import { StudioColorPicker } from './StudioColorPicker'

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

const POPOVER_ENTER = {
  duration: 0.16,
  ease: EASE_OUT_EXPO
} as const

const POPOVER_EXIT = {
  duration: 0.1,
  ease: [0.4, 0, 1, 1] as const
} as const

const SHAPE_PRESETS = [
  { size: 1.5, dot: 7, label: 'Thin (1.5 pt)' },
  { size: 3, dot: 10.5, label: 'Medium (3 pt)' },
  { size: 6, dot: 14, label: 'Bold (6 pt)' }
] as const

const CHECKERBOARD_BG =
  'repeating-conic-gradient(rgba(148,163,184,0.38) 0% 25%, rgba(255,255,255,0.9) 0% 50%) 50% / 8px 8px'

function isLightHex(hex: string): boolean {
  const clean = hex.replace('#', '')
  if (clean.length !== 6) return false
  const r = parseInt(clean.slice(0, 2), 16)
  const g = parseInt(clean.slice(2, 4), 16)
  const b = parseInt(clean.slice(4, 6), 16)
  return r * 0.299 + g * 0.587 + b * 0.114 > 186
}

function isDarkHex(hex: string): boolean {
  const clean = hex.replace('#', '')
  if (clean.length !== 6) return false
  const r = parseInt(clean.slice(0, 2), 16)
  const g = parseInt(clean.slice(2, 4), 16)
  const b = parseInt(clean.slice(4, 6), 16)
  return r * 0.299 + g * 0.587 + b * 0.114 < 58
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
    shapeBorderEnabled,
    shapeFillEnabled,
    shapeFillColor,
    shapeFillOpacity,
    shapeDash,
    lassoMode,
    lassoPen,
    lassoHighlighter,
    lassoShapes,
    ruler,
    protractor,
    laserColor,
    colorSwatches,
    customPaletteColors,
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
    selectColor,
    addColorSwatch,
    replaceColorSwatch,
    removeColorSwatch,
    addCustomPaletteColor,
    updateCustomPaletteColor,
    removeCustomPaletteColor,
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
  // null = adding a new pinned swatch via '+'; number = editing/replacing that exact pinned slot!
  const [editingSwatchIdx, setEditingSwatchIdx] = useState<number | null>(null)
  const [editingCustomIdx, setEditingCustomIdx] = useState<number | null>(null)
  const [shapeColorTab, setShapeColorTab] = useState<'border' | 'fill'>('border')

  useEffect(() => {
    if (openFlyout !== 'color') {
      setEditingCustomIdx(null)
    }
  }, [openFlyout])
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
      const rotated = currentPage.rotation === 90 || currentPage.rotation === 270
      const pageW = rotated ? currentPage.height : currentPage.width
      const pageH = rotated ? currentPage.width : currentPage.height
      const centeredX = Math.max(16, Math.round((pageW - w) / 2))
      const centeredY = Math.max(16, Math.round((pageH - h) / 2))
      mutatePage(currentPage.id, (prev) => ({
        ...prev,
        images: [
          ...prev.images,
          {
            id,
            x: centeredX,
            y: centeredY,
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
              label: 'Voice Note',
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

  // Stop any active microphone stream & timer cleanly on unmount
  useEffect(() => {
    return () => {
      if (recordTimerRef.current) {
        clearInterval(recordTimerRef.current)
        recordTimerRef.current = null
      }
      const rec = mediaRecorderRef.current
      if (rec) {
        rec.onstop = null
        try {
          if (rec.state !== 'inactive') rec.stop()
        } catch {
          // ignore
        }
        rec.stream.getTracks().forEach((t) => t.stop())
        mediaRecorderRef.current = null
      }
    }
  }, [])

  useEffect(() => {
    const onBeforeUnload = () => void flushAllDirty()
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') void flushAllDirty()
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [flushAllDirty])

  // Always read latest handlers in keyboard shortcuts (eliminates stale closures on M / N after page/tab switches)
  const shortcutHandlersRef = useRef({
    handleSelectTool,
    insertMathBoxQuick,
    insertStickyQuick,
    handleToggleRuler,
    handleToggleProtractor
  })
  shortcutHandlersRef.current = {
    handleSelectTool,
    insertMathBoxQuick,
    insertStickyQuick,
    handleToggleRuler,
    handleToggleProtractor
  }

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
      const h = shortcutHandlersRef.current
      const key = e.key.toLowerCase()
      if ((e.ctrlKey || e.metaKey) && key === 'z') {
        e.preventDefault()
        if (e.shiftKey) redo()
        else undo()
      } else if ((e.ctrlKey || e.metaKey) && key === 'y') {
        e.preventDefault()
        redo()
      } else if (!e.ctrlKey && !e.metaKey && !e.altKey) {
        if (key === 'p') h.handleSelectTool('pen')
        else if (key === 'h') h.handleSelectTool('highlighter')
        else if (key === 'e') h.handleSelectTool('eraser')
        else if (key === 'l') h.handleSelectTool('line')
        else if (key === 's') h.handleSelectTool('shape')
        else if (key === 'a') h.handleSelectTool('lasso')
        else if (key === 't') h.handleSelectTool('text')
        else if (key === 'm') h.insertMathBoxQuick()
        else if (key === 'n') h.insertStickyQuick()
        else if (key === 'k') h.handleSelectTool('laser')
        else if (key === 'r') h.handleToggleRuler()
        else if (key === 'g') h.handleToggleProtractor()
        else if (key === 'v') h.handleSelectTool('pan')
        else if (key === 'escape') {
          setOpenFlyout(null)
          window.dispatchEvent(new CustomEvent('notify:deselect-objects'))
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [redo, setOpenFlyout, undo])

  const currentColor =
    activeTool === 'highlighter'
      ? highlighterColor
      : activeTool === 'laser'
        ? laserColor
        : activeColor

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
    { id: 'laser', label: 'Laser Pointer', shortcut: 'K', Icon: LaserToolIcon as unknown as typeof PenTool },
    { id: 'pan', label: 'Pan', shortcut: 'V', Icon: PanHandIcon as unknown as typeof PenTool }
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
      <div className="notify-material pointer-events-auto relative flex h-[52px] max-w-[calc(100%-24px)] items-center gap-1 rounded-[18px] px-2.5">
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

        {/* Core Tools (Pure GPU translate3d Sliding Active Pill — zero layoutId wobble) */}
        <div className="relative flex items-center gap-1">
          {(() => {
            const activeToolIdx = primaryTools.findIndex((t) => t.id === activeTool)
            if (activeToolIdx < 0) return null
            return (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-0 left-0 h-[38px] w-[38px] rounded-xl bg-[var(--accent)] shadow-sm transition-transform duration-[210ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
                style={{
                  transform: `translateX(${activeToolIdx * 42}px)`
                }}
              />
            )
          })()}
          {primaryTools.map(({ id, label, shortcut, Icon, hasMenu }) => {
            const active = activeTool === id
            return (
              <button
                key={id}
                type="button"
                onClick={() => handleSelectTool(id)}
                title={`${label} (${shortcut})${hasMenu ? ' — Click again for settings' : ''}`}
                aria-label={label}
                aria-pressed={active}
                className={`relative z-10 flex h-[38px] w-[38px] cursor-pointer items-center justify-center rounded-xl transition-colors duration-150 ${
                  active
                    ? 'text-[var(--accent-fg)]'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                }`}
              >
                {id === 'shape' ? (
                  <ShapeIconSvg
                    shapeType={shapeType}
                    dash={shapeDash}
                    filled={shapeFillEnabled}
                    fillOpacity={shapeFillOpacity}
                    className="h-[18px] w-[18px]"
                  />
                ) : id === 'lasso' ? (
                  <LassoToolIcon
                    mode={lassoMode}
                    className="h-[18px] w-[18px]"
                    strokeWidth={1.85}
                  />
                ) : (
                  <Icon className="h-[18px] w-[18px]" strokeWidth={1.85} />
                )}
                {hasMenu && (
                  <span
                    className={`pointer-events-none absolute bottom-[3px] h-[3px] w-3 rounded-full bg-current transition-opacity duration-150 ${
                      active ? 'opacity-65' : 'opacity-0'
                    }`}
                  />
                )}
              </button>
            )
          })}
        </div>

        {/* Active Text Placement Indicator (when user presses T) */}
        {activeTool === 'text' && (
          <button
            type="button"
            onClick={() => handleSelectTool('pen')}
            title="Text placement mode active — click page to place text, or click here to return to Pen"
            className="ml-0.5 flex h-8 shrink-0 cursor-pointer items-center gap-1 rounded-xl bg-[var(--accent)] px-2 text-[11.5px] font-semibold text-[var(--accent-fg)] shadow-xs"
          >
            <Type className="h-3.5 w-3.5" strokeWidth={2.2} />
            <span>Text</span>
          </button>
        )}

        <span className="mx-1.5 h-6 w-px shrink-0 bg-[var(--border-subtle)]" />

        {/* Pinned Color Swatches Rack (Rounded checkerboard-framed squares for Shapes; circles for Pen/HL) */}
        <div className="flex min-w-0 items-center gap-2 overflow-x-auto px-1">
          {colorSwatches.slice(0, MAX_PINNED_COLORS).map((hex, idx) => {
            const active = currentColor.toLowerCase() === hex.toLowerCase()
            const light = isLightHex(hex)
            const dark = isDarkHex(hex)
            const isShapeMode = activeTool === 'shape'
            const showFillTint = isShapeMode && active && shapeFillEnabled && shapeFillOpacity > 0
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
                    ? `${hex} — Click again for ${isShapeMode ? 'Border & Fill color' : 'pinned color'} (Right-click to unpin)`
                    : `${hex} — Click to use (Right-click to unpin)`
                }
                aria-label={`Pinned color ${idx + 1}: ${hex}`}
                className="relative flex h-[26px] w-[26px] shrink-0 cursor-pointer items-center justify-center overflow-hidden transition-[border-radius,transform] duration-[240ms] ease-[cubic-bezier(0.16,1,0.3,1)] hover:scale-[1.08]"
                style={{
                  borderRadius: isShapeMode ? '7px' : '9999px',
                  boxShadow: isShapeMode
                    ? '0 1px 2px rgba(0, 0, 0, 0.12)'
                    : light
                      ? '0 1px 2px rgba(0, 0, 0, 0.14), inset 0 0 0 1px rgba(15, 23, 42, 0.24)'
                      : dark
                        ? '0 1px 2px rgba(0, 0, 0, 0.25), inset 0 0 0 1.5px rgba(255, 255, 255, 0.32)'
                        : '0 1px 2px rgba(0, 0, 0, 0.2), inset 0 1px 0 rgba(255, 255, 255, 0.22), inset 0 0 0 1px rgba(255, 255, 255, 0.14)'
                }}
              >
                {/* Layer 1: Checkerboard Transparency Base (fades in smoothly for Shapes) */}
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 transition-opacity duration-[220ms] ease-out"
                  style={{
                    background: CHECKERBOARD_BG,
                    opacity: isShapeMode ? 1 : 0
                  }}
                />
                {/* Layer 2: Solid Swatch Fill (fades out smoothly when switching Pen -> Shapes) */}
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 transition-opacity duration-[220ms] ease-out"
                  style={{
                    backgroundColor: hex,
                    opacity: isShapeMode ? 0 : 1
                  }}
                />
                {/* Layer 3: Live Shape Interior Fill Tint */}
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 transition-opacity duration-[200ms] ease-out"
                  style={{
                    backgroundColor: shapeFillColor || hex,
                    opacity: showFillTint ? shapeFillOpacity : 0
                  }}
                />
                {/* Layer 4: Crisp Shape Border Frame (inset box-shadow = zero border-width layout shift!) */}
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 transition-[opacity,border-radius] duration-[220ms] ease-[cubic-bezier(0.16,1,0.3,1)]"
                  style={{
                    borderRadius: isShapeMode ? '7px' : '9999px',
                    opacity: isShapeMode ? 1 : 0,
                    boxShadow:
                      active && !shapeBorderEnabled
                        ? 'inset 0 0 0 1.75px rgba(148, 163, 184, 0.7)'
                        : `inset 0 0 0 2.5px ${hex}`
                  }}
                />
                {active && (
                  <ChevronDown
                    className={`relative z-10 h-3.5 w-3.5 transition-colors duration-150 ${
                      isShapeMode
                        ? 'text-neutral-900 drop-shadow-[0_0_2px_rgba(255,255,255,0.95)]'
                        : light
                          ? 'text-neutral-900'
                          : 'text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.35)]'
                    }`}
                    strokeWidth={2.75}
                  />
                )}
              </button>
            )
          })}

          {colorSwatches.length < MAX_PINNED_COLORS && (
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
              title={`Pin a New Color (${colorSwatches.length}/${MAX_PINNED_COLORS})`}
              aria-label="Pin a new color"
              className={`flex h-[26px] w-[26px] shrink-0 cursor-pointer items-center justify-center rounded-full border-2 border-dashed transition-colors ${
                openFlyout === 'color' && editingSwatchIdx === null
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'border-[var(--border-strong)] text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--accent)]'
              }`}
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={2.5} />
            </button>
          )}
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
          {/* PEN FLYOUT — Studio Physical Instrument Panel */}
          {openFlyout === 'pen' && (
            <motion.div
              key="dock-pen"
              initial={{ opacity: 0, y: isBottom ? 5 : -5 }}
              animate={{ opacity: 1, y: 0, transition: POPOVER_ENTER }}
              exit={{ opacity: 0, y: isBottom ? 4 : -4, transition: POPOVER_EXIT }}
              className={`notify-material absolute left-10 ${popPos} z-50 max-h-[calc(100vh-140px)] w-[324px] cursor-default overflow-y-auto rounded-[22px] p-4 shadow-[var(--shadow-float),inset_0_1px_0_rgba(255,255,255,0.12)]`}
            >
              {/* Recessed Physical Pen Instrument Tray */}
              <PenInstrumentTray
                activeStyle={penStyle}
                inkColor={activeColor}
                onSelect={setPenStyle}
              />

              {/* Live Ink Stroke Preview */}
              <div className="mt-3">
                <LiveStrokePreview
                  styleId={penStyle}
                  size={penSize}
                  opacity={penOpacity}
                  dash={penDash}
                  inkColor={activeColor}
                />
              </div>

              {/* Quick Thickness Dot Presets */}
              <div className="mt-3 flex items-center justify-between gap-1 rounded-xl bg-[var(--bg-canvas)] p-1 ring-1 ring-inset ring-[var(--border-subtle)]">
                {PEN_SIZE_PRESETS.map((sz) => {
                  const active = Math.abs(penSize - sz) < 0.4
                  const dotPx = Math.min(18, Math.max(4.5, sz * 1.65))
                  return (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => setPenConfig({ penSize: sz })}
                      title={`${sz} pt`}
                      aria-label={`Stroke size ${sz} pt`}
                      aria-pressed={active}
                      className={`relative flex h-8 flex-1 cursor-pointer items-center justify-center rounded-[9px] transition-[background-color,transform] duration-150 active:scale-95 ${
                        active
                          ? 'bg-[var(--bg-surface)] shadow-[0_1px_3px_rgba(0,0,0,0.14)] ring-1 ring-[var(--border-subtle)]'
                          : 'hover:bg-[var(--bg-hover)]'
                      }`}
                    >
                      <span
                        className="rounded-full transition-transform duration-150"
                        style={{
                          width: dotPx,
                          height: dotPx,
                          backgroundColor: activeColor,
                          opacity: Math.max(0.35, penOpacity),
                          boxShadow: isLightHex(activeColor)
                            ? '0 0 0 1px rgba(15,23,42,0.35)'
                            : undefined
                        }}
                      />
                    </button>
                  )
                })}
              </div>

              {/* Precision Size & Opacity Sliders + Live Checkerboard Tip Swatch */}
              <div className="mt-3.5 space-y-3">
                <PrecisionSlider
                  label="Stroke Size"
                  valueLabel={`${penSize.toFixed(1)} pt`}
                  min={0.5}
                  max={20}
                  step={0.5}
                  value={penSize}
                  onChange={(v) => setPenConfig({ penSize: v })}
                  trailingPreview={
                    <div
                      title={`${penSize.toFixed(1)} pt · ${Math.round(penOpacity * 100)}% opacity`}
                      className="studio-checkerboard flex h-9 w-9 items-center justify-center rounded-full ring-1 ring-inset ring-[var(--border-subtle)] shadow-[inset_0_1px_2px_rgba(0,0,0,0.14)]"
                    >
                      <span
                        className="rounded-full transition-[width,height,opacity] duration-100"
                        style={{
                          width: `${Math.min(26, Math.max(4, penSize * 1.3))}px`,
                          height: `${Math.min(26, Math.max(4, penSize * 1.3))}px`,
                          backgroundColor: activeColor,
                          opacity: penOpacity,
                          boxShadow: isLightHex(activeColor)
                            ? '0 0 0 1px rgba(15,23,42,0.32)'
                            : undefined
                        }}
                      />
                    </div>
                  }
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

                {/* Visual Stroke Pattern Segmented Control (Pure GPU translate3d pill) */}
                <div
                  role="radiogroup"
                  aria-label="Stroke pattern"
                  className="relative grid grid-cols-3 rounded-xl bg-[var(--bg-canvas)] p-1 ring-1 ring-inset ring-[var(--border-subtle)]"
                >
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute top-1 bottom-1 left-1 w-[calc((100%-8px)/3)] rounded-[9px] bg-[var(--bg-surface)] shadow-[0_1px_3px_rgba(0,0,0,0.14)] ring-1 ring-[var(--border-subtle)] transition-transform duration-[190ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
                    style={{
                      transform: `translateX(${
                        penDash === 'solid' ? 0 : penDash === 'dashed' ? 100 : 200
                      }%)`
                    }}
                  />
                  {(
                    [
                      { id: 'solid', label: 'Solid', dashArray: undefined },
                      { id: 'dashed', label: 'Dashed', dashArray: '4.5 3' },
                      { id: 'dotted', label: 'Dotted', dashArray: '0.1 4.2' }
                    ] as const
                  ).map((item) => {
                    const active = penDash === item.id
                    return (
                      <button
                        key={item.id}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => setPenConfig({ penDash: item.id })}
                        className={`relative z-10 flex cursor-pointer items-center justify-center gap-1.5 rounded-[9px] py-1.5 text-[11.5px] font-semibold transition-colors duration-150 ${
                          active
                            ? 'text-[var(--text-primary)]'
                            : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        <svg
                          viewBox="0 0 18 6"
                          className="h-1.5 w-[18px] shrink-0"
                          aria-hidden="true"
                        >
                          <line
                            x1="1.5"
                            y1="3"
                            x2="16.5"
                            y2="3"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeDasharray={item.dashArray}
                          />
                        </svg>
                        <span>{item.label}</span>
                      </button>
                    )
                  })}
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
              initial={{ opacity: 0, y: isBottom ? 5 : -5 }}
              animate={{ opacity: 1, y: 0, transition: POPOVER_ENTER }}
              exit={{ opacity: 0, y: isBottom ? 4 : -4, transition: POPOVER_EXIT }}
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
              initial={{ opacity: 0, y: isBottom ? 5 : -5 }}
              animate={{ opacity: 1, y: 0, transition: POPOVER_ENTER }}
              exit={{ opacity: 0, y: isBottom ? 4 : -4, transition: POPOVER_EXIT }}
              className={`notify-material absolute left-28 ${popPos} z-50 max-h-[calc(100vh-140px)] w-[292px] cursor-default overflow-y-auto rounded-2xl p-4`}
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

          {/* SLEEK MINIMALIST STUDIO SHAPE SELECTOR FLYOUT (Pure GPU translate3d pills = ZERO open/close jitter!) */}
          {openFlyout === 'shape' && (() => {
            const presetIdx = SHAPE_PRESETS.findIndex((p) => Math.abs(shapeStrokeWidth - p.size) < 0.75)
            const activeShapeIdx = Math.max(0, SHAPE_LIST.findIndex((s) => s.id === shapeType))
            const shapeCol = activeShapeIdx % 4
            const shapeRow = Math.floor(activeShapeIdx / 4)
            const dashIdx = shapeDash === 'solid' ? 0 : shapeDash === 'dashed' ? 1 : 2

            return (
            <motion.div
              key="dock-shape"
              initial={{ opacity: 0, y: isBottom ? 5 : -5 }}
              animate={{ opacity: 1, y: 0, transition: POPOVER_ENTER }}
              exit={{ opacity: 0, y: isBottom ? 4 : -4, transition: POPOVER_EXIT }}
              className={`notify-material absolute left-28 ${popPos} z-50 w-[264px] cursor-default rounded-2xl p-3.5`}
            >
              {/* Top: 3 Circular Stroke-Width Presets with Pure GPU Sliding Pill */}
              <div className="flex justify-center">
                <div className="relative flex items-center gap-3">
                  {presetIdx >= 0 && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute left-0 top-0 h-10 w-10 rounded-full bg-[var(--accent)] shadow-sm transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)]"
                      style={{ transform: `translate3d(${presetIdx * 52}px, 0, 0)` }}
                    />
                  )}
                  {SHAPE_PRESETS.map((preset, idx) => {
                    const active = idx === presetIdx
                    return (
                      <button
                        key={preset.size}
                        type="button"
                        title={preset.label}
                        aria-label={preset.label}
                        onClick={() => setShapeConfig({ shapeStrokeWidth: preset.size })}
                        className={`relative z-10 flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border transition-colors duration-150 ${
                          active
                            ? 'border-transparent text-[var(--accent-fg)]'
                            : 'border-[var(--border-strong)] bg-[var(--bg-canvas)]/70 text-[var(--text-primary)] hover:border-[var(--accent)]/60 hover:bg-[var(--bg-hover)]'
                        }`}
                      >
                        <span
                          className="rounded-full bg-current"
                          style={{ width: preset.dot, height: preset.dot }}
                        />
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Compact Tactile Stroke-Width Slider */}
              <div className="mt-3 flex items-center gap-2.5 px-1">
                <div className="flex-1">
                  <PrecisionSlider
                    label="Stroke Width"
                    min={1}
                    max={12}
                    step={0.5}
                    value={shapeStrokeWidth}
                    onChange={(v) => setShapeConfig({ shapeStrokeWidth: v })}
                    compact
                  />
                </div>
                <span className="w-9 text-right text-[11px] font-semibold text-[var(--text-muted)] tabular-nums">
                  {shapeStrokeWidth}pt
                </span>
              </div>

              <div className="my-3 h-px bg-[var(--border-subtle)]" />

              {/* Bottom Split: Compact Live-Dashed Shape Grid | Vertical Line-Style & Fill Rail */}
              <div className="flex items-stretch gap-2.5">
                <div className="relative grid w-[156px] shrink-0 grid-cols-4 gap-1">
                  {/* Pure GPU Sliding Active Shape Pill (zero Framer layoutId projection wobble!) */}
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute left-0 top-0 h-9 w-9 rounded-xl bg-[var(--accent)] shadow-sm transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)]"
                    style={{ transform: `translate3d(${shapeCol * 40}px, ${shapeRow * 40}px, 0)` }}
                  />
                  {SHAPE_LIST.map((sh) => {
                    const active = shapeType === sh.id
                    return (
                      <button
                        key={sh.id}
                        type="button"
                        title={sh.label}
                        aria-label={sh.label}
                        onClick={() => setShapeConfig({ shapeType: sh.id })}
                        className={`relative z-10 flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl transition-colors duration-150 ${
                          active
                            ? 'text-[var(--accent-fg)]'
                            : 'text-[var(--text-primary)]/80 hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        <ShapeIconSvg
                          shapeType={sh.id}
                          dash={shapeDash}
                          filled={shapeFillEnabled}
                          fillOpacity={shapeFillOpacity}
                          className="h-[19px] w-[19px]"
                        />
                      </button>
                    )
                  })}
                </div>

                <div className="my-1 w-px shrink-0 bg-[var(--border-subtle)]" />

                {/* Right Vertical Rail: Solid / Dashed / Dotted + Soft Interior Fill */}
                <div className="relative flex flex-col justify-between gap-1">
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute left-0 top-0 h-9 w-10 rounded-xl bg-[var(--accent)] shadow-sm transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)]"
                    style={{ transform: `translate3d(0, ${dashIdx * 40}px, 0)` }}
                  />
                  <button
                    type="button"
                    title="Solid Stroke"
                    aria-label="Solid stroke"
                    onClick={() => setShapeConfig({ shapeDash: 'solid' })}
                    className={`relative z-10 flex h-9 w-10 cursor-pointer items-center justify-center rounded-xl transition-colors duration-150 ${
                      shapeDash === 'solid'
                        ? 'text-[var(--accent-fg)]'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <svg viewBox="0 0 24 12" className="h-3 w-5" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round">
                      <line x1="3" y1="6" x2="21" y2="6" />
                    </svg>
                  </button>

                  <button
                    type="button"
                    title="Dashed Stroke"
                    aria-label="Dashed stroke"
                    onClick={() => setShapeConfig({ shapeDash: 'dashed' })}
                    className={`relative z-10 flex h-9 w-10 cursor-pointer items-center justify-center rounded-xl transition-colors duration-150 ${
                      shapeDash === 'dashed'
                        ? 'text-[var(--accent-fg)]'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <svg viewBox="0 0 24 12" className="h-3 w-5" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round">
                      <line x1="2.5" y1="6" x2="7" y2="6" />
                      <line x1="10" y1="6" x2="14" y2="6" />
                      <line x1="17" y1="6" x2="21.5" y2="6" />
                    </svg>
                  </button>

                  <button
                    type="button"
                    title="Dotted Stroke"
                    aria-label="Dotted stroke"
                    onClick={() => setShapeConfig({ shapeDash: 'dotted' })}
                    className={`relative z-10 flex h-9 w-10 cursor-pointer items-center justify-center rounded-xl transition-colors duration-150 ${
                      shapeDash === 'dotted'
                        ? 'text-[var(--accent-fg)]'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <svg viewBox="0 0 24 12" className="h-3 w-5" fill="currentColor">
                      <circle cx="4" cy="6" r="1.4" />
                      <circle cx="9.3" cy="6" r="1.4" />
                      <circle cx="14.7" cy="6" r="1.4" />
                      <circle cx="20" cy="6" r="1.4" />
                    </svg>
                  </button>

                  <button
                    type="button"
                    title={shapeFillEnabled ? 'Soft Interior Fill: On' : 'Soft Interior Fill: Off'}
                    aria-label="Toggle soft interior fill"
                    aria-pressed={shapeFillEnabled}
                    onClick={() => setShapeConfig({ shapeFillEnabled: !shapeFillEnabled })}
                    className={`relative z-10 flex h-9 w-10 cursor-pointer items-center justify-center rounded-xl transition-colors duration-150 ${
                      shapeFillEnabled
                        ? 'bg-[var(--accent-soft)] text-[var(--accent)] ring-1 ring-inset ring-[var(--accent)]/45'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinejoin="round">
                      <rect
                        x="5"
                        y="5"
                        width="14"
                        height="14"
                        rx="3"
                        fill={shapeFillEnabled ? 'currentColor' : 'none'}
                        fillOpacity={shapeFillEnabled ? Math.min(0.65, Math.max(0.18, shapeFillOpacity * 0.65)) : 0}
                      />
                    </svg>
                  </button>
                </div>
              </div>
            </motion.div>
            )
          })()}

          {/* LASSO FLYOUT */}
          {openFlyout === 'lasso' && (
            <motion.div
              key="dock-lasso"
              initial={{ opacity: 0, y: isBottom ? 5 : -5 }}
              animate={{ opacity: 1, y: 0, transition: POPOVER_ENTER }}
              exit={{ opacity: 0, y: isBottom ? 4 : -4, transition: POPOVER_EXIT }}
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
              initial={{ opacity: 0, y: isBottom ? 5 : -5 }}
              animate={{ opacity: 1, y: 0, transition: POPOVER_ENTER }}
              exit={{ opacity: 0, y: isBottom ? 4 : -4, transition: POPOVER_EXIT }}
              className={`notify-material absolute right-0 ${popPos} z-50 w-[264px] cursor-default rounded-2xl p-2 text-[13px]`}
            >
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

          {/* 6-COLUMN LARGE CIRCULAR COLOR PALETTE FLYOUT (Includes Border/Fill Studio Controls for Shapes!) */}
          {openFlyout === 'color' && (() => {
            const isShapeColor = activeTool === 'shape'
            const isFillTab = isShapeColor && shapeColorTab === 'fill'
            const activePaletteHex = isFillTab ? shapeFillColor || currentColor : currentColor
            const applyColorLive = (hex: string) => {
              if (isFillTab) {
                setShapeConfig({
                  shapeFillColor: hex,
                  shapeFillEnabled: true,
                  shapeFillOpacity: shapeFillOpacity > 0 ? shapeFillOpacity : 0.25
                })
              } else if (editingSwatchIdx !== null) {
                replaceColorSwatch(editingSwatchIdx, hex)
              } else {
                const targetIdx = Math.min(colorSwatches.length, MAX_PINNED_COLORS - 1)
                addColorSwatch(hex)
                setEditingSwatchIdx(targetIdx)
              }
            }
            const handlePickerEyeDropper = async () => {
              if (!window.EyeDropper) {
                toast.info('Eyedropper unavailable on this display driver')
                return
              }
              try {
                const picker = new window.EyeDropper()
                const res = await picker.open()
                if (res?.sRGBHex) {
                  const picked = res.sRGBHex.toUpperCase()
                  if (editingCustomIdx !== null) {
                    updateCustomPaletteColor(editingCustomIdx, picked)
                  }
                  applyColorLive(picked)
                  toast.success(`Picked ${picked}`)
                }
              } catch {
                // Cancelled
              }
            }
            return (
            <motion.div
              key="dock-color"
              initial={{ opacity: 0, y: isBottom ? 5 : -5 }}
              animate={{ opacity: 1, y: 0, transition: POPOVER_ENTER }}
              exit={{ opacity: 0, y: isBottom ? 4 : -4, transition: POPOVER_EXIT }}
              className={`notify-material absolute right-6 ${popPos} z-50 max-h-[calc(100vh-140px)] w-[304px] cursor-default overflow-y-auto rounded-2xl p-4`}
            >
              <AnimatePresence mode="wait" initial={false}>
              {editingCustomIdx !== null ? (
                <motion.div
                  key="dock-color-spectrum"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.14 }}
                >
                  <StudioColorPicker
                    value={customPaletteColors[editingCustomIdx] ?? activePaletteHex}
                    onChange={(hex) => {
                      updateCustomPaletteColor(editingCustomIdx, hex)
                      applyColorLive(hex)
                    }}
                    onEyeDropper={() => void handlePickerEyeDropper()}
                    onBack={() => setEditingCustomIdx(null)}
                  />
                </motion.div>
              ) : (
                <motion.div
                  key="dock-color-grid"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.14 }}
                >
              {isShapeColor ? (
                <div className="mb-3.5 flex items-center gap-2.5 border-b border-[var(--border-subtle)] pb-3">
                  {/* Border / Fill Mode Tabs with Pure GPU Sliding Pill */}
                  <div className="relative flex items-center gap-1">
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute left-0 top-0 h-9 w-9 rounded-xl bg-[var(--accent)] shadow-sm transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)]"
                      style={{ transform: `translate3d(${isFillTab ? 40 : 0}px, 0, 0)` }}
                    />
                    <button
                      type="button"
                      title="Shape Border Color"
                      aria-label="Shape border color"
                      onClick={() => setShapeColorTab('border')}
                      className={`relative z-10 flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl transition-colors duration-150 ${
                        !isFillTab
                          ? 'text-[var(--accent-fg)]'
                          : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <svg viewBox="0 0 24 24" className="h-[19px] w-[19px]" fill="none" stroke="currentColor" strokeWidth={2.1} strokeLinejoin="round">
                        <rect x="4.5" y="4.5" width="15" height="15" rx="2.5" />
                      </svg>
                    </button>

                    <button
                      type="button"
                      title="Shape Fill Color & Opacity"
                      aria-label="Shape fill color and opacity"
                      onClick={() => setShapeColorTab('fill')}
                      className={`relative z-10 flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl transition-colors duration-150 ${
                        isFillTab
                          ? 'text-[var(--accent-fg)]'
                          : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <svg viewBox="0 0 24 24" className="h-[19px] w-[19px]" fill="currentColor">
                        <rect x="4.5" y="4.5" width="15" height="15" rx="2.5" />
                      </svg>
                    </button>
                  </div>

                  <span className="h-5 w-px shrink-0 bg-[var(--border-subtle)]" />

                  {/* Right Control: Smooth crossfade between Border Toggle & 0–100% Fill Opacity Bar */}
                  <div className="flex h-9 min-w-0 flex-1 items-center">
                    <AnimatePresence mode="wait" initial={false}>
                      {!isFillTab ? (
                        <motion.div
                          key="shape-hdr-border"
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          exit={{ opacity: 0 }}
                          transition={{ duration: 0.12 }}
                          className="flex w-full items-center justify-end gap-2.5"
                        >
                          <span className="text-[12.5px] font-medium text-[var(--text-primary)]">
                            Border
                          </span>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={shapeBorderEnabled}
                            aria-label="Toggle shape border"
                            onClick={() => setShapeConfig({ shapeBorderEnabled: !shapeBorderEnabled })}
                            className={`relative inline-flex h-[22px] w-[40px] shrink-0 cursor-pointer items-center rounded-full p-[2px] transition-colors duration-150 ${
                              shapeBorderEnabled
                                ? 'bg-[var(--accent)]'
                                : 'bg-[var(--bg-elevated)] ring-1 ring-inset ring-[var(--border-strong)]'
                            }`}
                          >
                            <span
                              className={`h-[18px] w-[18px] rounded-full shadow-sm transition-transform duration-150 ${
                                shapeBorderEnabled
                                  ? 'translate-x-[18px] bg-[var(--accent-fg)]'
                                  : 'translate-x-0 bg-white'
                              }`}
                            />
                          </button>
                        </motion.div>
                      ) : (
                        <motion.div
                          key="shape-hdr-fill"
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          exit={{ opacity: 0 }}
                          transition={{ duration: 0.12 }}
                          className="flex w-full items-center gap-2"
                        >
                          {/* Checkerboard Opacity Icon */}
                          <svg viewBox="0 0 16 16" className="h-4 w-4 shrink-0 text-[var(--text-secondary)]" fill="currentColor">
                            <rect x="0" y="0" width="3" height="3" />
                            <rect x="6" y="0" width="3" height="3" opacity="0.7" />
                            <rect x="12" y="0" width="3" height="3" opacity="0.35" />
                            <rect x="3" y="3" width="3" height="3" />
                            <rect x="9" y="3" width="3" height="3" opacity="0.55" />
                            <rect x="0" y="6" width="3" height="3" />
                            <rect x="6" y="6" width="3" height="3" opacity="0.7" />
                            <rect x="12" y="6" width="3" height="3" opacity="0.35" />
                            <rect x="3" y="9" width="3" height="3" />
                            <rect x="9" y="9" width="3" height="3" opacity="0.55" />
                            <rect x="0" y="12" width="3" height="3" />
                            <rect x="6" y="12" width="3" height="3" opacity="0.7" />
                            <rect x="12" y="12" width="3" height="3" opacity="0.35" />
                          </svg>
                          <div className="relative flex-1">
                            {/* Subtle Precision Tick Marks above & below rail */}
                            <div className="pointer-events-none absolute inset-x-1 top-0 flex justify-between opacity-35">
                              {[0, 1, 2, 3, 4, 5].map((i) => (
                                <span key={i} className="h-1 w-px bg-[var(--text-muted)]" />
                              ))}
                            </div>
                            <div className="pointer-events-none absolute inset-x-1 bottom-0 flex justify-between opacity-35">
                              {[0, 1, 2, 3, 4, 5].map((i) => (
                                <span key={i} className="h-1 w-px bg-[var(--text-muted)]" />
                              ))}
                            </div>
                            <PrecisionSlider
                              label="Fill Opacity"
                              min={0}
                              max={1}
                              step={0.05}
                              value={shapeFillEnabled ? shapeFillOpacity : 0}
                              onChange={(v) =>
                                setShapeConfig({
                                  shapeFillEnabled: v > 0,
                                  shapeFillOpacity: v
                                })
                              }
                              compact
                            />
                          </div>
                          <span className="w-8 shrink-0 text-right text-[11px] font-semibold text-[var(--text-muted)] tabular-nums">
                            {Math.round((shapeFillEnabled ? shapeFillOpacity : 0) * 100)}%
                          </span>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                </div>
              ) : (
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
              )}

              <div className="grid grid-cols-6 gap-2.5">
                {SPECTRUM_SWATCHES.map((hex) => {
                  const selected = activePaletteHex.toLowerCase() === hex.toLowerCase()
                  const light = isLightHex(hex)
                  return (
                    <button
                      key={hex}
                      type="button"
                      title={hex}
                      onClick={() => {
                        if (isFillTab) {
                          setShapeConfig({
                            shapeFillColor: hex,
                            shapeFillEnabled: true,
                            shapeFillOpacity: shapeFillOpacity > 0 ? shapeFillOpacity : 0.25
                          })
                        } else if (editingSwatchIdx !== null) {
                          replaceColorSwatch(editingSwatchIdx, hex)
                          setEditingSwatchIdx(null)
                          if (!isShapeColor) setOpenFlyout(null)
                        } else {
                          addColorSwatch(hex)
                          setEditingSwatchIdx(null)
                          if (!isShapeColor) setOpenFlyout(null)
                        }
                      }}
                      className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full transition-transform duration-150 ease-out hover:scale-110"
                      style={{
                        backgroundColor: hex,
                        boxShadow: light
                          ? '0 1px 2px rgba(0, 0, 0, 0.14), inset 0 0 0 1.25px rgba(15, 23, 42, 0.24)'
                          : '0 1px 2px rgba(0, 0, 0, 0.22), inset 0 1px 0 rgba(255, 255, 255, 0.22), inset 0 0 0 1px rgba(255, 255, 255, 0.14)'
                      }}
                    >
                      {selected && (
                        <ChevronDown
                          className={`h-4 w-4 ${light ? 'text-neutral-900' : 'text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.35)]'}`}
                          strokeWidth={2.75}
                        />
                      )}
                    </button>
                  )
                })}

                {customPaletteColors.map((hex, cIdx) => {
                  const selected = activePaletteHex.toLowerCase() === hex.toLowerCase()
                  const light = isLightHex(hex)
                  return (
                    <button
                      key={`custom-${hex}-${cIdx}`}
                      type="button"
                      title={`${hex} — Click to use (Click again to edit, Right-click to remove)`}
                      onClick={() => {
                        if (selected) {
                          setEditingCustomIdx(cIdx)
                        } else {
                          applyColorLive(hex)
                        }
                      }}
                      onContextMenu={(e) => {
                        e.preventDefault()
                        removeCustomPaletteColor(cIdx)
                      }}
                      className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full transition-transform duration-150 ease-out hover:scale-110"
                      style={{
                        backgroundColor: hex,
                        boxShadow: light
                          ? '0 1px 2px rgba(0, 0, 0, 0.14), inset 0 0 0 1.25px rgba(15, 23, 42, 0.24)'
                          : '0 1px 2px rgba(0, 0, 0, 0.22), inset 0 1px 0 rgba(255, 255, 255, 0.22), inset 0 0 0 1px rgba(255, 255, 255, 0.14)'
                      }}
                    >
                      {selected && (
                        <ChevronDown
                          className={`h-4 w-4 ${light ? 'text-neutral-900' : 'text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.35)]'}`}
                          strokeWidth={2.75}
                        />
                      )}
                    </button>
                  )
                })}

                <button
                  type="button"
                  title="Add Custom Color"
                  aria-label="Add custom color"
                  onClick={() => {
                    const seedHex = '#AFF5FF'
                    const newIdx = addCustomPaletteColor(seedHex)
                    applyColorLive(seedHex)
                    setEditingCustomIdx(newIdx)
                  }}
                  className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border-2 border-dashed border-[var(--accent)] text-[var(--accent)] transition-colors hover:bg-[var(--accent-soft)]"
                >
                  <Plus className="h-4 w-4" strokeWidth={2.5} />
                </button>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-[var(--border-subtle)] pt-3">
                <div className="flex items-center gap-3">
                  <span
                    className="h-8 w-8 rounded-full border border-[var(--border-strong)]"
                    style={{ backgroundColor: activePaletteHex }}
                  />
                  <button
                    type="button"
                    onClick={() => void handlePickerEyeDropper()}
                    title="Pick color from screen (Eyedropper)"
                    className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]"
                  >
                    <Pipette className="h-[18px] w-[18px]" strokeWidth={2} />
                  </button>
                </div>
                <div className="flex items-center gap-2.5">
                  {isShapeColor && editingSwatchIdx !== null && colorSwatches.length > 1 && (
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
                  <span className="text-[12px] font-semibold uppercase text-[var(--text-muted)] tabular-nums">
                    {activePaletteHex}
                  </span>
                </div>
              </div>
                </motion.div>
              )}
              </AnimatePresence>
            </motion.div>
            )
          })()}
        </AnimatePresence>
      </div>
    </div>
  )
}
