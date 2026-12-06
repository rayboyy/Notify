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
  Sparkles,
  Square,
  StickyNote,
  Trash2,
  Type,
  Undo2,
  X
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
import { SPRING_SNAPPY, TRANSITION_POPOVER } from '@renderer/lib/motion'
import { getCopiedImage } from '@renderer/components/objects/ObjectsLayer'
import {
  HighlighterLivePreview,
  PenLivePreview,
  ShapeIconSvg,
  StudioSlider,
  StudioToggle
} from './StudioFlyoutControls'

const SPECTRUM_SWATCHES = [
  '#1a080d', '#333336', '#6b6b70', '#a3a3a8', '#f5f5f5', '#ffffff',
  '#fde047', '#f59e0b', '#ef4444', '#f472b6', '#c084fc', '#7e22ce',
  '#84cc16', '#22c55e', '#2d7a64', '#60a5fa', '#6366f1', '#3730a3',
  '#dc2626', '#2563eb', '#facc15', '#00ff2a', '#ec4899', '#65e812',
  '#00f5d4', '#a855f7', '#38bdf8', '#0f172a', '#4f46e5', '#fbbf24',
  '#ff0000', '#ff6b00', '#16e600', '#a21caf', '#be185d', '#9d174d',
  '#831843', '#6b21a8', '#7c3aed', '#14b8a6'
]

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

  const [customHex, setCustomHex] = useState('#c4a7f7')
  const [showCustomColorInput, setShowCustomColorInput] = useState(false)
  const [recording, setRecording] = useState(false)
  const [recordSec, setRecordSec] = useState(0)
  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const recordChunksRef = useRef<Blob[]>([])
  const recordTimerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const imageInputRef = useRef<HTMLInputElement | null>(null)

  const currentPage = activeDoc?.manifest.pages[currentPageIndex] ?? null

  const insertTextBoxQuick = () => {
    if (!currentPage) return
    const isDarkBg =
      currentPage.kind === 'template' &&
      (currentPage.paperColor || '#1b1b22').toLowerCase() !== '#ffffff'
    mutatePage(currentPage.id, (prev) => ({
      ...prev,
      textBoxes: [
        ...prev.textBoxes,
        {
          id: `tb_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
          x: 72,
          y: 120 + (prev.textBoxes.length % 5) * 32,
          w: 250,
          h: 64,
          text: '',
          fontFamily: '"Plus Jakarta Sans Variable", sans-serif',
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
    setOpenFlyout(null)
  }

  const insertMathBoxQuick = () => {
    if (!currentPage) return
    const isDarkBg =
      currentPage.kind === 'template' &&
      (currentPage.paperColor || '#1b1b22').toLowerCase() !== '#ffffff'
    mutatePage(currentPage.id, (prev) => ({
      ...prev,
      mathBoxes: [
        ...prev.mathBoxes,
        {
          id: `mb_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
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
    setOpenFlyout(null)
    toast.success('Inserted Math & Chemistry equation (click to edit)')
  }

  const insertStickyQuick = () => {
    if (!currentPage) return
    mutatePage(currentPage.id, (prev) => ({
      ...prev,
      stickyNotes: [
        ...prev.stickyNotes,
        {
          id: `sn_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
          x: 340,
          y: 110 + (prev.stickyNotes.length % 4) * 36,
          w: 200,
          h: 150,
          text: '',
          color: '#fef08a',
          collapsed: false,
          zIndex: 15
        }
      ]
    }))
    setOpenFlyout(null)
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
      // Measure natural image dimensions so pasted images preserve their exact aspect ratio!
      let w = 280
      let h = 190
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
          const maxW = 340
          const scale = Math.min(1, maxW / dim.nw)
          w = Math.max(80, Math.round(dim.nw * scale))
          h = Math.max(60, Math.round(dim.nh * scale))
        }
      } catch {
        // fallback dimensions
      }
      const ext = file.type.split('/')[1]?.replace('svg+xml', 'svg') || 'png'
      const assetFileName = await window.notifyAPI.annotations.saveAsset(
        activeDoc.entry.relDir,
        activeDoc.entry.id,
        new Uint8Array(buf),
        ext
      )
      mutatePage(currentPage.id, (prev) => ({
        ...prev,
        images: [
          ...prev.images,
          {
            id: `im_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
            x: 110,
            y: 140,
            w,
            h,
            assetFileName,
            opacity: 1,
            borderRadius: 8,
            zIndex: 8
          }
        ]
      }))
      toast.success('Image pasted to page')
    } catch {
      toast.error('Could not insert image (file may be unreadable)')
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

  // Global Ctrl+V Windows Clipboard Image Paste (supports both OS clipboard & internal Cut/Copy image!)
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
      // Fallback: paste internally Cut/Copied image onto current page
      const internalImg = getCopiedImage()
      if (internalImg && currentPage) {
        e.preventDefault()
        mutatePage(currentPage.id, (prev) => ({
          ...prev,
          images: [
            ...prev.images,
            {
              ...internalImg,
              id: `im_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
              x: internalImg.x + 20,
              y: internalImg.y + 20
            }
          ]
        }))
        toast.success('Pasted image onto page')
      }
    }
    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeDoc, currentPageIndex])

  // Flush dirty pages on window close
  useEffect(() => {
    const onBeforeUnload = () => {
      void flushAllDirty()
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [flushAllDirty])

  // Global Ink & Undo/Redo keyboard shortcuts (including Noteastic 2nd-press flyout!)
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
        if (key === 'p') selectTool('pen')
        else if (key === 'h') selectTool('highlighter')
        else if (key === 'e') selectTool('eraser')
        else if (key === 'l') selectTool('line')
        else if (key === 's') selectTool('shape')
        else if (key === 'a') selectTool('lasso')
        else if (key === 't') selectTool('text')
        else if (key === 'm') insertMathBoxQuick()
        else if (key === 'n') insertStickyQuick()
        else if (key === 'k') selectTool('laser')
        else if (key === 'r') toggleRuler()
        else if (key === 'g') toggleProtractor()
        else if (key === 'v') selectTool('pan')
        else if (key === 'escape') setOpenFlyout(null)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [redo, selectTool, setOpenFlyout, toggleProtractor, toggleRuler, undo])

  const currentColor =
    activeTool === 'highlighter'
      ? highlighterColor
      : activeTool === 'laser'
        ? laserColor
        : activeColor

  const handleEyeDropper = async () => {
    if (!window.EyeDropper) {
      toast.info('Eyedropper is unavailable on this display driver')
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
      // User pressed Escape
    }
  }

  const handleClearCurrentPage = () => {
    const page = activeDoc?.manifest.pages[currentPageIndex]
    if (!page) return
    clearPage(page.id)
    setOpenFlyout(null)
    toast.success(`Cleared page ${currentPageIndex + 1}`, {
      action: { label: 'Undo', onClick: undo }
    })
  }

  const tools: Array<{ id: ActiveToolId; label: string; shortcut: string; Icon: typeof PenTool }> = [
    { id: 'pen', label: 'Pen', shortcut: 'P', Icon: PenTool },
    { id: 'highlighter', label: 'Highlighter', shortcut: 'H', Icon: Highlighter },
    { id: 'eraser', label: 'Eraser', shortcut: 'E', Icon: Eraser },
    { id: 'line', label: 'Line', shortcut: 'L', Icon: Minus },
    { id: 'shape', label: 'Shapes', shortcut: 'S', Icon: Shapes },
    { id: 'lasso', label: 'Lasso', shortcut: 'A', Icon: Lasso },
    { id: 'pan', label: 'Pan', shortcut: 'V', Icon: Hand }
  ]

  const isBottom = toolbarDock === 'bottom'
  const flyoutPositionClass = isBottom ? 'bottom-full mb-2.5' : 'top-full mt-2.5'

  return (
    <div
      className={`pointer-events-none absolute left-1/2 z-30 -translate-x-1/2 ${
        isBottom ? 'bottom-5' : 'top-3'
      }`}
    >
      <div className="pointer-events-auto relative flex items-center gap-1 rounded-[16px] px-2 py-1.5 notify-glass">
        {/* Undo / Redo */}
        <button
          type="button"
          disabled={undoStackLen === 0}
          onClick={undo}
          title="Undo (Ctrl+Z)"
          aria-label="Undo"
          className="flex h-8 w-8 items-center justify-center rounded-xl text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-30"
        >
          <Undo2 className="h-4 w-4" strokeWidth={1.75} />
        </button>

        <button
          type="button"
          disabled={redoStackLen === 0}
          onClick={redo}
          title="Redo (Ctrl+Y)"
          aria-label="Redo"
          className="flex h-8 w-8 items-center justify-center rounded-xl text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-30"
        >
          <Redo2 className="h-4 w-4" strokeWidth={1.75} />
        </button>

        <span className="mx-1 h-5 w-px bg-[var(--border-subtle)]" />

        {/* Core Drawing Tools with layoutId gliding pill */}
        {tools.map(({ id, label, shortcut, Icon }) => {
          const active = activeTool === id
          const hasFlyout =
            id === 'pen' || id === 'highlighter' || id === 'eraser' || id === 'shape' || id === 'lasso'
          return (
            <button
              key={id}
              type="button"
              onClick={() => selectTool(id)}
              title={`${label} (${shortcut})${hasFlyout ? ' · Tap again for options' : ''}`}
              aria-label={label}
              className={`relative flex h-9 w-9 flex-col items-center justify-center rounded-xl transition-colors ${
                active
                  ? 'text-[var(--accent-fg)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="active-tool-pill"
                  transition={SPRING_SNAPPY}
                  className="absolute inset-0 rounded-xl bg-[var(--accent)]"
                />
              )}
              <Icon className="relative z-10 h-4 w-4" strokeWidth={1.9} />
              {hasFlyout && active && (
                <ChevronDown
                  className="relative z-10 -mt-0.5 h-2.5 w-2.5 opacity-75"
                  strokeWidth={2.5}
                />
              )}
            </button>
          )
        })}

        <span className="mx-1 h-5 w-px bg-[var(--border-subtle)]" />

        {/* Unlimited Color Swatches Rack + Dashed '+' Picker */}
        <div className="flex max-w-[270px] items-center gap-1.5 overflow-x-auto px-1 py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {colorSwatches.map((hex) => {
            const active = currentColor.toLowerCase() === hex.toLowerCase()
            return (
              <button
                key={hex}
                type="button"
                onClick={() => selectColor(hex)}
                onContextMenu={(e) => {
                  e.preventDefault()
                  removeColorSwatch(hex)
                }}
                title={`${hex} (Right-click to remove)`}
                aria-label={`Color ${hex}`}
                className={`relative flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-white/25 transition-transform hover:scale-110 ${
                  active ? 'ring-2 ring-[var(--accent)] ring-offset-2 ring-offset-[var(--bg-surface)]' : ''
                }`}
                style={{ backgroundColor: hex }}
              >
                {active && <span className="h-1.5 w-1.5 rounded-full bg-white shadow-xs" />}
              </button>
            )
          })}

          <button
            type="button"
            onClick={() => setOpenFlyout(openFlyout === 'color' ? null : 'color')}
            title="Add Custom Color or Pick from Canvas"
            aria-label="Custom colors"
            className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-dashed transition-colors ${
              openFlyout === 'color'
                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'border-[var(--accent)]/60 text-[var(--accent)] hover:border-[var(--accent)] hover:bg-[var(--accent-soft)]'
            }`}
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={2.25} />
          </button>
        </div>

        <span className="mx-1 h-5 w-px bg-[var(--border-subtle)]" />

        {/* Palm Rejection (Stylus Only) + Dock Position + Save Status */}
        <button
          type="button"
          onClick={() => {
            toggleStylusOnly()
            toast.info(
              stylusOnly ? 'Touch & mouse drawing enabled' : 'Palm Rejection On (Stylus Only)'
            )
          }}
          title={stylusOnly ? 'Palm Rejection: ON (Stylus Only)' : 'Palm Rejection: OFF'}
          aria-label="Toggle Palm Rejection"
          className={`flex h-8 w-8 items-center justify-center rounded-xl transition-colors ${
            stylusOnly
              ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
              : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
          }`}
        >
          <ShieldCheck className="h-4 w-4" strokeWidth={1.75} />
        </button>

        <button
          type="button"
          onClick={() => setToolbarDock(isBottom ? 'top' : 'bottom')}
          title={isBottom ? 'Dock Toolbar to Top' : 'Dock Toolbar to Bottom'}
          aria-label="Toggle toolbar dock position"
          className="flex h-8 w-8 items-center justify-center rounded-xl text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
        >
          {isBottom ? (
            <ArrowUpToLine className="h-3.5 w-3.5" strokeWidth={1.75} />
          ) : (
            <ArrowDownToLine className="h-3.5 w-3.5" strokeWidth={1.75} />
          )}
        </button>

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

        {recording && (
          <button
            type="button"
            onClick={() => void toggleVoiceRecording()}
            className="flex h-8 items-center gap-1.5 rounded-xl bg-rose-500/20 px-2.5 font-mono text-[11px] font-semibold text-rose-400 tabular-nums hover:bg-rose-500/30"
          >
            <Square className="h-3 w-3 fill-rose-400" />
            {String(Math.floor(recordSec / 60)).padStart(2, '0')}:
            {String(recordSec % 60).padStart(2, '0')}
          </button>
        )}

        {/* More Precision Tools Menu (Laser, Ruler, Protractor, Text, Math, Sticky, Image, Audio) */}
        <button
          type="button"
          onClick={() => setOpenFlyout(openFlyout === 'more' ? null : 'more')}
          title="More Tools: Laser Pointer (K), Ruler (R), Protractor (G)"
          aria-label="More precision tools"
          className={`flex h-8 w-8 items-center justify-center rounded-xl transition-colors ${
            openFlyout === 'more' || activeTool === 'laser' || ruler.visible || protractor.visible
              ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
              : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
          }`}
        >
          <MoreHorizontal className="h-4 w-4" strokeWidth={1.9} />
        </button>

        {saveStatus !== 'idle' && (
          <span
            title={saveStatus === 'saving' ? 'Saving annotations...' : 'All annotations saved'}
            className={`ml-0.5 h-2 w-2 rounded-full transition-colors ${
              saveStatus === 'saving' ? 'animate-pulse bg-amber-400' : 'bg-emerald-400'
            }`}
          />
        )}

        {/* ====================================================================
            STUDIO SPRING FLYOUTS (Pen / Highlighter / Eraser / Shapes / Lasso / Color)
            ==================================================================== */}
        <AnimatePresence>
          {openFlyout === 'pen' && (
            <motion.div
              key="flyout-pen"
              initial={{ opacity: 0, scale: 0.96, y: isBottom ? 6 : -6 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: isBottom ? 6 : -6 }}
              transition={TRANSITION_POPOVER}
              className={`notify-glass absolute left-8 ${flyoutPositionClass} z-50 w-[312px] rounded-2xl p-4 text-[12px]`}
            >
              <div className="mb-2.5 flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Pen Engine
                </span>
                <button
                  type="button"
                  onClick={() => setOpenFlyout(null)}
                  aria-label="Close pen options"
                  className="rounded-lg p-1 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              <PenLivePreview
                color={activeColor}
                size={penSize}
                opacity={penOpacity}
                dash={penDash}
              />

              <div className="grid grid-cols-3 gap-1.5">
                {(Object.keys(PEN_PROFILES) as PenStyleId[]).map((id) => {
                  const active = penStyle === id
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setPenStyle(id)}
                      className={`rounded-xl border py-1.5 text-[11px] font-medium transition-all ${
                        active
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)] shadow-xs'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {PEN_PROFILES[id].label}
                    </button>
                  )
                })}
              </div>

              <div className="mt-4 space-y-3.5">
                <StudioSlider
                  label="Thickness"
                  valueLabel={`${penSize.toFixed(1)} pt`}
                  min={1}
                  max={20}
                  step={0.5}
                  value={penSize}
                  onChange={(v) => setPenConfig({ penSize: v })}
                />

                <StudioSlider
                  label="Opacity"
                  valueLabel={`${Math.round(penOpacity * 100)}%`}
                  min={0.2}
                  max={1}
                  step={0.05}
                  value={penOpacity}
                  onChange={(v) => setPenConfig({ penOpacity: v })}
                />

                <div className="grid grid-cols-3 gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/80 p-1">
                  {(['solid', 'dashed', 'dotted'] as const).map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setPenConfig({ penDash: d })}
                      className={`rounded-lg py-1.5 text-[11px] font-medium capitalize transition-colors ${
                        penDash === d
                          ? 'bg-[var(--accent-soft)] text-[var(--text-primary)] shadow-xs'
                          : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {d}
                    </button>
                  ))}
                </div>

                <div className="space-y-1 border-t border-[var(--border-subtle)] pt-2.5">
                  <StudioToggle
                    label="Stylus Pressure"
                    description="Dynamic stroke width from pen force"
                    checked={penPressure}
                    onChange={() => setPenConfig({ penPressure: !penPressure })}
                  />
                  <StudioToggle
                    label="Hold-to-Shape Snap"
                    description="Pause briefly to snap lines & circles"
                    checked={holdToShape}
                    onChange={() => setPenConfig({ holdToShape: !holdToShape })}
                  />
                </div>
              </div>
            </motion.div>
          )}

          {openFlyout === 'highlighter' && (
            <motion.div
              key="flyout-highlighter"
              initial={{ opacity: 0, scale: 0.96, y: isBottom ? 6 : -6 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: isBottom ? 6 : -6 }}
              transition={TRANSITION_POPOVER}
              className={`notify-glass absolute left-16 ${flyoutPositionClass} z-50 w-[286px] rounded-2xl p-4 text-[12px]`}
            >
              <div className="mb-2.5 flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Highlighter
                </span>
                <button
                  type="button"
                  onClick={() => setOpenFlyout(null)}
                  aria-label="Close highlighter options"
                  className="rounded-lg p-1 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              <HighlighterLivePreview
                color={highlighterColor}
                size={highlighterSize}
                opacity={highlighterOpacity}
              />

              <div className="space-y-3.5">
                <StudioSlider
                  label="Tip Width"
                  valueLabel={`${highlighterSize} pt`}
                  min={8}
                  max={42}
                  step={2}
                  value={highlighterSize}
                  onChange={(v) => setHighlighterConfig({ highlighterSize: v })}
                />
                <StudioSlider
                  label="Opacity"
                  valueLabel={`${Math.round(highlighterOpacity * 100)}%`}
                  min={0.18}
                  max={0.6}
                  step={0.04}
                  value={highlighterOpacity}
                  onChange={(v) => setHighlighterConfig({ highlighterOpacity: v })}
                />
                <div className="border-t border-[var(--border-subtle)] pt-2">
                  <StudioToggle
                    label="Auto-Straight Line"
                    description="Snap highlights neatly along text lines"
                    checked={highlighterStraightLine}
                    onChange={() =>
                      setHighlighterConfig({ highlighterStraightLine: !highlighterStraightLine })
                    }
                  />
                </div>
              </div>
            </motion.div>
          )}

          {openFlyout === 'eraser' && (
            <motion.div
              key="flyout-eraser"
              initial={{ opacity: 0, scale: 0.96, y: isBottom ? 6 : -6 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: isBottom ? 6 : -6 }}
              transition={TRANSITION_POPOVER}
              className={`notify-glass absolute left-24 ${flyoutPositionClass} z-50 w-[304px] rounded-2xl p-4 text-[12px]`}
            >
              <div className="mb-2.5 flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Eraser Engine
                </span>
                <button
                  type="button"
                  onClick={() => setOpenFlyout(null)}
                  aria-label="Close eraser options"
                  className="rounded-lg p-1 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="grid grid-cols-3 gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/80 p-1">
                {(
                  [
                    { id: 'partial', label: 'Split' },
                    { id: 'stroke', label: 'Stroke' },
                    { id: 'highlighter-only', label: 'Highlight' }
                  ] as Array<{ id: EraserModeId; label: string }>
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setEraserConfig({ eraserMode: m.id })}
                    className={`rounded-lg py-1.5 text-[11px] font-semibold transition-colors ${
                      eraserMode === m.id
                        ? 'bg-[var(--accent-soft)] text-[var(--text-primary)] shadow-xs'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              <div className="mt-3.5 flex items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/80">
                  <span
                    className="rounded-full border-2 border-[var(--accent)] bg-[var(--accent-soft)] transition-all duration-150"
                    style={{
                      width: `${Math.min(34, Math.max(8, eraserSize * 0.72))}px`,
                      height: `${Math.min(34, Math.max(8, eraserSize * 0.72))}px`
                    }}
                  />
                </div>
                <div className="flex-1">
                  <StudioSlider
                    label="Eraser Diameter"
                    valueLabel={`${eraserSize} pt`}
                    min={6}
                    max={48}
                    step={2}
                    value={eraserSize}
                    onChange={(v) => setEraserConfig({ eraserSize: v })}
                  />
                </div>
              </div>

              <div className="mt-3.5 space-y-0.5 border-t border-[var(--border-subtle)] pt-2.5">
                <p className="mb-1.5 px-2.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Selective Erase Filter
                </p>
                <StudioToggle
                  label="Pen Strokes"
                  checked={erasePen}
                  onChange={() => setEraserConfig({ erasePen: !erasePen })}
                />
                <StudioToggle
                  label="Highlighter"
                  checked={eraseHighlighter}
                  onChange={() => setEraserConfig({ eraseHighlighter: !eraseHighlighter })}
                />
                <StudioToggle
                  label="Lines & Arrows"
                  checked={eraseLines}
                  onChange={() => setEraserConfig({ eraseLines: !eraseLines })}
                />
                <StudioToggle
                  label="Shapes"
                  checked={eraseShapes}
                  onChange={() => setEraserConfig({ eraseShapes: !eraseShapes })}
                />
              </div>

              <button
                type="button"
                onClick={handleClearCurrentPage}
                className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/12 py-2 text-[12px] font-semibold text-rose-400 transition-colors hover:bg-rose-500/20"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Clear Page {currentPageIndex + 1}
              </button>
            </motion.div>
          )}

          {openFlyout === 'shape' && (
            <motion.div
              key="flyout-shape"
              initial={{ opacity: 0, scale: 0.96, y: isBottom ? 6 : -6 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: isBottom ? 6 : -6 }}
              transition={TRANSITION_POPOVER}
              className={`notify-glass absolute left-20 ${flyoutPositionClass} z-50 w-[348px] rounded-2xl p-4 text-[12px]`}
            >
              <div className="mb-2.5 flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  16 Geometric Shapes &amp; Vectors
                </span>
                <button
                  type="button"
                  onClick={() => setOpenFlyout(null)}
                  aria-label="Close shape options"
                  className="rounded-lg p-1 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              {/* Crisp 4x4 Visual Icon Grid — all 16 shapes visible with zero scrolling */}
              <div className="grid grid-cols-4 gap-1.5">
                {SHAPE_LIST.map((sh) => {
                  const active = shapeType === sh.id
                  return (
                    <button
                      key={sh.id}
                      type="button"
                      title={sh.label}
                      onClick={() => setShapeConfig({ shapeType: sh.id })}
                      className={`group flex flex-col items-center justify-center gap-1 rounded-xl border px-1 py-2 transition-all ${
                        active
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] shadow-xs'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <ShapeIconSvg shapeType={sh.id} />
                      <span className="w-full truncate text-center text-[9.5px] font-medium leading-tight">
                        {sh.label.replace(' / Oval', '').replace('Right Triangle', 'Right △').replace('Rounded Rect', 'Round Rect').replace('Double Arrow', '2-Way').replace('Curved Arrow', 'Curved')}
                      </span>
                    </button>
                  )
                })}
              </div>

              <div className="mt-3.5 space-y-3 border-t border-[var(--border-subtle)] pt-3">
                <StudioSlider
                  label="Stroke Width"
                  valueLabel={`${shapeStrokeWidth} pt`}
                  min={1}
                  max={12}
                  step={0.5}
                  value={shapeStrokeWidth}
                  onChange={(v) => setShapeConfig({ shapeStrokeWidth: v })}
                />

                <div className="grid grid-cols-3 gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/80 p-1">
                  {(['solid', 'dashed', 'dotted'] as const).map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setShapeConfig({ shapeDash: d })}
                      className={`rounded-lg py-1.5 text-[11px] font-medium capitalize transition-colors ${
                        shapeDash === d
                          ? 'bg-[var(--accent-soft)] text-[var(--text-primary)] shadow-xs'
                          : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {d}
                    </button>
                  ))}
                </div>

                <StudioToggle
                  label="Translucent Fill"
                  description="Soft 15% interior tint matching stroke color"
                  checked={shapeFillEnabled}
                  onChange={() => setShapeConfig({ shapeFillEnabled: !shapeFillEnabled })}
                />
              </div>
            </motion.div>
          )}

          {openFlyout === 'lasso' && (
            <motion.div
              key="flyout-lasso"
              initial={{ opacity: 0, scale: 0.96, y: isBottom ? 6 : -6 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: isBottom ? 6 : -6 }}
              transition={TRANSITION_POPOVER}
              className={`notify-glass absolute left-44 ${flyoutPositionClass} z-50 w-64 rounded-2xl p-4 text-[12px]`}
            >
              <div className="mb-2.5 flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Lasso Selection
                </span>
                <button
                  type="button"
                  onClick={() => setOpenFlyout(null)}
                  aria-label="Close lasso options"
                  className="rounded-lg p-1 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/80 p-1">
                {(['freehand', 'rect'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setLassoConfig({ lassoMode: m })}
                    className={`rounded-lg py-1.5 text-[11px] font-semibold transition-colors ${
                      lassoMode === m
                        ? 'bg-[var(--accent-soft)] text-[var(--text-primary)] shadow-xs'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {m === 'rect' ? 'Rectangle' : 'Freehand'}
                  </button>
                ))}
              </div>

              <div className="mt-3 space-y-0.5 border-t border-[var(--border-subtle)] pt-2.5">
                <p className="mb-1 px-2.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Include in Selection
                </p>
                <StudioToggle
                  label="Pen Strokes"
                  checked={lassoPen}
                  onChange={() => setLassoConfig({ lassoPen: !lassoPen })}
                />
                <StudioToggle
                  label="Highlighter"
                  checked={lassoHighlighter}
                  onChange={() => setLassoConfig({ lassoHighlighter: !lassoHighlighter })}
                />
                <StudioToggle
                  label="Shapes & Lines"
                  checked={lassoShapes}
                  onChange={() => setLassoConfig({ lassoShapes: !lassoShapes })}
                />
              </div>
            </motion.div>
          )}

          {openFlyout === 'more' && (
            <motion.div
              key="flyout-more"
              initial={{ opacity: 0, scale: 0.96, y: isBottom ? 6 : -6 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: isBottom ? 6 : -6 }}
              transition={TRANSITION_POPOVER}
              className={`notify-glass absolute right-0 ${flyoutPositionClass} z-50 w-64 rounded-2xl p-3 text-[12px]`}
            >
              <p className="mb-2 px-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Precision Tools
              </p>

              <div className="space-y-1">
                <button
                  type="button"
                  onClick={() => {
                    selectTool(activeTool === 'laser' ? 'pen' : 'laser')
                    setOpenFlyout(null)
                  }}
                  className={`flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left font-medium transition-colors ${
                    activeTool === 'laser'
                      ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-rose-400" />
                    Laser Pointer
                  </span>
                  <kbd className="font-mono text-[10px] text-[var(--text-muted)]">K</kbd>
                </button>

                {activeTool === 'laser' && (
                  <div className="grid grid-cols-3 gap-1 px-2 pb-1">
                    {(['comet', 'dot', 'halo'] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setLaserConfig({ laserMode: m })}
                        className={`rounded-md border py-1 text-[10px] capitalize ${
                          laserMode === m
                            ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                            : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                )}

                <button
                  type="button"
                  onClick={toggleRuler}
                  className={`flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left font-medium transition-colors ${
                    ruler.visible
                      ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <Ruler className="h-4 w-4 text-[var(--accent)]" />
                    Ruler (Edge Snap)
                  </span>
                  <kbd className="font-mono text-[10px] text-[var(--text-muted)]">R</kbd>
                </button>

                <button
                  type="button"
                  onClick={toggleProtractor}
                  className={`flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left font-medium transition-colors ${
                    protractor.visible
                      ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <Compass className="h-4 w-4 text-[var(--accent)]" />
                    Protractor (Arc Snap)
                  </span>
                  <kbd className="font-mono text-[10px] text-[var(--text-muted)]">G</kbd>
                </button>

                <div className="my-1.5 h-px bg-[var(--border-subtle)]" />
                <p className="px-1.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Insert on Page
                </p>

                <button
                  type="button"
                  onClick={insertTextBoxQuick}
                  className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                >
                  <span className="flex items-center gap-2">
                    <Type className="h-4 w-4 text-[var(--accent)]" />
                    Text Box
                  </span>
                  <kbd className="font-mono text-[10px] text-[var(--text-muted)]">T</kbd>
                </button>

                <button
                  type="button"
                  onClick={insertMathBoxQuick}
                  className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                >
                  <span className="flex items-center gap-2">
                    <Sigma className="h-4 w-4 text-[var(--accent)]" />
                    Math / Chemistry (LaTeX)
                  </span>
                  <kbd className="font-mono text-[10px] text-[var(--text-muted)]">M</kbd>
                </button>

                <button
                  type="button"
                  onClick={insertStickyQuick}
                  className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                >
                  <span className="flex items-center gap-2">
                    <StickyNote className="h-4 w-4 text-amber-400" />
                    Sticky Note
                  </span>
                  <kbd className="font-mono text-[10px] text-[var(--text-muted)]">N</kbd>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setOpenFlyout(null)
                    imageInputRef.current?.click()
                  }}
                  className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                >
                  <span className="flex items-center gap-2">
                    <ImagePlus className="h-4 w-4 text-sky-400" />
                    Insert Image (or Ctrl+V)
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => void toggleVoiceRecording()}
                  className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                >
                  <span className="flex items-center gap-2">
                    <Mic className={`h-4 w-4 ${recording ? 'text-rose-400' : 'text-emerald-400'}`} />
                    {recording ? 'Stop Voice Recording' : 'Record Voice Note'}
                  </span>
                </button>
              </div>
            </motion.div>
          )}

          {openFlyout === 'color' && (
            <motion.div
              key="flyout-color"
              initial={{ opacity: 0, scale: 0.96, y: isBottom ? 6 : -6 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: isBottom ? 6 : -6 }}
              transition={TRANSITION_POPOVER}
              className={`notify-material absolute right-4 ${flyoutPositionClass} z-50 w-[296px] rounded-2xl p-4 text-[12px]`}
            >
              {/* Screenshot-Exact 6-Column Large Circular Color Grid + Dashed '+' Button */}
              <div className="grid grid-cols-6 gap-2.5">
                {SPECTRUM_SWATCHES.map((hex) => {
                  const selected = currentColor.toLowerCase() === hex.toLowerCase()
                  const isLight =
                    hex === '#ffffff' ||
                    hex === '#f5f5f5' ||
                    hex === '#fde047' ||
                    hex === '#facc15' ||
                    hex === '#00f5d4'
                  return (
                    <button
                      key={hex}
                      type="button"
                      title={hex}
                      onClick={() => {
                        selectColor(hex)
                        setOpenFlyout(null)
                      }}
                      className={`flex h-8 w-8 items-center justify-center rounded-full border border-black/15 shadow-xs transition-transform hover:scale-110 ${
                        selected
                          ? 'ring-2 ring-[var(--accent)] ring-offset-2 ring-offset-[var(--bg-material)]'
                          : ''
                      }`}
                      style={{ backgroundColor: hex }}
                    >
                      {selected && (
                        <ChevronDown
                          className={`h-4 w-4 ${isLight ? 'text-black/85' : 'text-white'}`}
                          strokeWidth={2.75}
                        />
                      )}
                    </button>
                  )
                })}

                {/* Dashed '+' circle right inside the 6-column grid */}
                <button
                  type="button"
                  title="Custom Hex / Color Wheel"
                  onClick={() => setShowCustomColorInput((v) => !v)}
                  className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-dashed border-[var(--accent)] text-[var(--accent)] transition-colors hover:bg-[var(--accent-soft)]"
                >
                  <Plus className="h-4 w-4" strokeWidth={2.5} />
                </button>
              </div>

              {/* Expandable Custom Hex + Wheel Picker when '+' is clicked */}
              {showCustomColorInput && (
                <div className="mt-3 flex items-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] p-1.5">
                  <label
                    title="Open color wheel"
                    className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full border border-black/20"
                    style={{
                      backgroundColor: /^#[0-9a-fA-F]{6}$/.test(customHex) ? customHex : '#c4a7f7'
                    }}
                  >
                    <input
                      type="color"
                      value={/^#[0-9a-fA-F]{6}$/.test(customHex) ? customHex : '#c4a7f7'}
                      onChange={(e) => setCustomHex(e.target.value)}
                      className="sr-only"
                    />
                  </label>
                  <input
                    type="text"
                    value={customHex}
                    onChange={(e) => setCustomHex(e.target.value)}
                    placeholder="#c4a7f7"
                    className="min-w-0 flex-1 bg-transparent px-1 text-[12px] font-semibold text-[var(--text-primary)] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (/^#[0-9a-fA-F]{6}$/.test(customHex)) {
                        addColorSwatch(customHex)
                        setShowCustomColorInput(false)
                        setOpenFlyout(null)
                      }
                    }}
                    className="rounded-lg bg-[var(--accent)] px-2.5 py-1 text-[11px] font-semibold text-[var(--accent-fg)]"
                  >
                    Add
                  </button>
                </div>
              )}

              {/* Bottom Divider Row: Active Color Circle + Eyedropper */}
              <div className="mt-4 flex items-center justify-between border-t border-[var(--border-subtle)] pt-3">
                <div className="flex items-center gap-3">
                  <span
                    className="h-8 w-8 rounded-full border border-[var(--border-strong)] shadow-xs"
                    style={{ backgroundColor: currentColor }}
                    title={`Active color: ${currentColor}`}
                  />
                  <button
                    type="button"
                    onClick={() => void handleEyeDropper()}
                    title="Pick color from screen (Eyedropper)"
                    className="flex h-8 w-8 items-center justify-center rounded-xl text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]"
                  >
                    <Pipette className="h-4.5 w-4.5" strokeWidth={2} />
                  </button>
                </div>
                <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)] tabular-nums">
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
