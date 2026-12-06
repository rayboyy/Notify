import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import {
  ArrowDownToLine,
  ArrowUpToLine,
  Check,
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
  CURATED_INK_PALETTES,
  useToolStore,
  type ActiveToolId,
  type EraserModeId
} from '@renderer/stores/toolStore'
import { useAnnotationStore } from '@renderer/stores/annotationStore'
import { useEditorStore } from '@renderer/stores/editorStore'
import { SPRING_SNAPPY, TRANSITION_POPOVER } from '@renderer/lib/motion'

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
            w: 280,
            h: 190,
            assetFileName,
            opacity: 1,
            borderRadius: 8,
            zIndex: 8
          }
        ]
      }))
      toast.success('Image added to page')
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

  // Global Ctrl+V Windows Clipboard Image Paste
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      if (
        document.activeElement instanceof HTMLInputElement ||
        document.activeElement instanceof HTMLTextAreaElement
      ) {
        return
      }
      const items = e.clipboardData?.items
      if (!items) return
      for (const item of Array.from(items)) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile()
          if (file) {
            e.preventDefault()
            void insertImageFile(file)
            break
          }
        }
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
      className={`pointer-events-none fixed left-1/2 z-30 -translate-x-1/2 ${
        isBottom ? 'bottom-5' : 'top-[96px]'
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
            SPRING FLYOUTS (Pen / Highlighter / Eraser / Color Picker)
            ==================================================================== */}
        <AnimatePresence>
          {openFlyout === 'pen' && (
            <motion.div
              key="flyout-pen"
              initial={{ opacity: 0, scale: 0.96, y: isBottom ? 6 : -6 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: isBottom ? 6 : -6 }}
              transition={TRANSITION_POPOVER}
              className={`notify-glass absolute left-10 ${flyoutPositionClass} z-50 w-76 rounded-2xl p-4 text-[12px]`}
            >
              <div className="mb-2.5 flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Pen Engine
                </span>
                <button
                  type="button"
                  onClick={() => setOpenFlyout(null)}
                  className="rounded p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {(Object.keys(PEN_PROFILES) as PenStyleId[]).map((id) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setPenStyle(id)}
                    className={`rounded-lg border py-1.5 text-[11px] font-medium transition-colors ${
                      penStyle === id
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                    }`}
                  >
                    {PEN_PROFILES[id].label}
                  </button>
                ))}
              </div>

              <div className="mt-3.5 space-y-2.5">
                <div>
                  <div className="mb-1 flex justify-between text-[11px] text-[var(--text-secondary)]">
                    <span>Thickness</span>
                    <span className="font-mono tabular-nums">{penSize.toFixed(1)} pt</span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={20}
                    step={0.5}
                    value={penSize}
                    onChange={(e) => setPenConfig({ penSize: Number(e.target.value) })}
                    className="w-full accent-[var(--accent)]"
                  />
                </div>

                <div>
                  <div className="mb-1 flex justify-between text-[11px] text-[var(--text-secondary)]">
                    <span>Opacity</span>
                    <span className="font-mono tabular-nums">{Math.round(penOpacity * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0.2}
                    max={1}
                    step={0.05}
                    value={penOpacity}
                    onChange={(e) => setPenConfig({ penOpacity: Number(e.target.value) })}
                    className="w-full accent-[var(--accent)]"
                  />
                </div>

                <div className="grid grid-cols-3 gap-1">
                  {(['solid', 'dashed', 'dotted'] as const).map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setPenConfig({ penDash: d })}
                      className={`rounded-lg border py-1 text-[11px] capitalize ${
                        penDash === d
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                          : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {d}
                    </button>
                  ))}
                </div>

                <div className="space-y-1.5 border-t border-[var(--border-subtle)] pt-2.5">
                  <button
                    type="button"
                    onClick={() => setPenConfig({ penPressure: !penPressure })}
                    className="flex w-full items-center justify-between rounded-lg px-2 py-1 hover:bg-[var(--bg-hover)]"
                  >
                    <span className="text-[var(--text-secondary)]">Stylus Pressure Sensitivity</span>
                    <span
                      className={`flex h-4 w-4 items-center justify-center rounded ${
                        penPressure
                          ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                          : 'border border-[var(--border-strong)]'
                      }`}
                    >
                      {penPressure && <Check className="h-3 w-3" strokeWidth={2.5} />}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPenConfig({ holdToShape: !holdToShape })}
                    className="flex w-full items-center justify-between rounded-lg px-2 py-1 hover:bg-[var(--bg-hover)]"
                  >
                    <span className="text-[var(--text-secondary)]">Hold-to-Shape Auto Snap</span>
                    <span
                      className={`flex h-4 w-4 items-center justify-center rounded ${
                        holdToShape
                          ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                          : 'border border-[var(--border-strong)]'
                      }`}
                    >
                      {holdToShape && <Check className="h-3 w-3" strokeWidth={2.5} />}
                    </span>
                  </button>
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
              className={`notify-glass absolute left-20 ${flyoutPositionClass} z-50 w-64 rounded-2xl p-4 text-[12px]`}
            >
              <p className="mb-2.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Highlighter
              </p>
              <div className="space-y-3">
                <div>
                  <div className="mb-1 flex justify-between text-[11px] text-[var(--text-secondary)]">
                    <span>Width</span>
                    <span className="font-mono tabular-nums">{highlighterSize} pt</span>
                  </div>
                  <input
                    type="range"
                    min={8}
                    max={42}
                    step={2}
                    value={highlighterSize}
                    onChange={(e) => setHighlighterConfig({ highlighterSize: Number(e.target.value) })}
                    className="w-full accent-[var(--accent)]"
                  />
                </div>
                <div>
                  <div className="mb-1 flex justify-between text-[11px] text-[var(--text-secondary)]">
                    <span>Opacity</span>
                    <span className="font-mono tabular-nums">
                      {Math.round(highlighterOpacity * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.18}
                    max={0.6}
                    step={0.04}
                    value={highlighterOpacity}
                    onChange={(e) =>
                      setHighlighterConfig({ highlighterOpacity: Number(e.target.value) })
                    }
                    className="w-full accent-[var(--accent)]"
                  />
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setHighlighterConfig({ highlighterStraightLine: !highlighterStraightLine })
                  }
                  className="flex w-full items-center justify-between rounded-lg px-2 py-1.5 hover:bg-[var(--bg-hover)]"
                >
                  <span className="text-[var(--text-secondary)]">Auto-Straight Line</span>
                  <span
                    className={`flex h-4 w-4 items-center justify-center rounded ${
                      highlighterStraightLine
                        ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                        : 'border border-[var(--border-strong)]'
                    }`}
                  >
                    {highlighterStraightLine && <Check className="h-3 w-3" strokeWidth={2.5} />}
                  </span>
                </button>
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
              className={`notify-glass absolute left-28 ${flyoutPositionClass} z-50 w-68 rounded-2xl p-4 text-[12px]`}
            >
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Eraser Mode
              </p>
              <div className="grid grid-cols-3 gap-1">
                {(
                  [
                    { id: 'partial', label: 'Partial Split' },
                    { id: 'stroke', label: 'Whole Stroke' },
                    { id: 'highlighter-only', label: 'Highlight' }
                  ] as Array<{ id: EraserModeId; label: string }>
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setEraserConfig({ eraserMode: m.id })}
                    className={`rounded-lg border py-1.5 text-[11px] font-medium ${
                      eraserMode === m.id
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                        : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              <div className="mt-3">
                <div className="mb-1 flex justify-between text-[11px] text-[var(--text-secondary)]">
                  <span>Eraser Size</span>
                  <span className="font-mono tabular-nums">{eraserSize} pt</span>
                </div>
                <input
                  type="range"
                  min={6}
                  max={48}
                  step={2}
                  value={eraserSize}
                  onChange={(e) => setEraserConfig({ eraserSize: Number(e.target.value) })}
                  className="w-full accent-[var(--accent)]"
                />
              </div>

              <div className="mt-3 space-y-1 border-t border-[var(--border-subtle)] pt-2.5">
                <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Selective Erase Filter
                </p>
                <button
                  type="button"
                  onClick={() => setEraserConfig({ erasePen: !erasePen })}
                  className="flex w-full items-center justify-between rounded-lg px-2 py-1 hover:bg-[var(--bg-hover)]"
                >
                  <span className="text-[var(--text-secondary)]">Pen Strokes</span>
                  <span
                    className={`flex h-4 w-4 items-center justify-center rounded ${
                      erasePen
                        ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                        : 'border border-[var(--border-strong)]'
                    }`}
                  >
                    {erasePen && <Check className="h-3 w-3" strokeWidth={2.5} />}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setEraserConfig({ eraseHighlighter: !eraseHighlighter })}
                  className="flex w-full items-center justify-between rounded-lg px-2 py-1 hover:bg-[var(--bg-hover)]"
                >
                  <span className="text-[var(--text-secondary)]">Highlighter</span>
                  <span
                    className={`flex h-4 w-4 items-center justify-center rounded ${
                      eraseHighlighter
                        ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                        : 'border border-[var(--border-strong)]'
                    }`}
                  >
                    {eraseHighlighter && <Check className="h-3 w-3" strokeWidth={2.5} />}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setEraserConfig({ eraseLines: !eraseLines })}
                  className="flex w-full items-center justify-between rounded-lg px-2 py-1 hover:bg-[var(--bg-hover)]"
                >
                  <span className="text-[var(--text-secondary)]">Lines &amp; Arrows</span>
                  <span
                    className={`flex h-4 w-4 items-center justify-center rounded ${
                      eraseLines
                        ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                        : 'border border-[var(--border-strong)]'
                    }`}
                  >
                    {eraseLines && <Check className="h-3 w-3" strokeWidth={2.5} />}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setEraserConfig({ eraseShapes: !eraseShapes })}
                  className="flex w-full items-center justify-between rounded-lg px-2 py-1 hover:bg-[var(--bg-hover)]"
                >
                  <span className="text-[var(--text-secondary)]">Shapes</span>
                  <span
                    className={`flex h-4 w-4 items-center justify-center rounded ${
                      eraseShapes
                        ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                        : 'border border-[var(--border-strong)]'
                    }`}
                  >
                    {eraseShapes && <Check className="h-3 w-3" strokeWidth={2.5} />}
                  </span>
                </button>
              </div>

              <button
                type="button"
                onClick={handleClearCurrentPage}
                className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 py-1.5 text-[12px] font-semibold text-rose-400 hover:bg-rose-500/20"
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
              className={`notify-glass absolute left-36 ${flyoutPositionClass} z-50 w-80 rounded-2xl p-4 text-[12px]`}
            >
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                16 Geometric Shapes &amp; Vectors
              </p>
              <div className="grid max-h-44 grid-cols-2 gap-1 overflow-y-auto pr-1">
                {SHAPE_LIST.map((sh) => (
                  <button
                    key={sh.id}
                    type="button"
                    onClick={() => setShapeConfig({ shapeType: sh.id })}
                    className={`rounded-lg border px-2 py-1.5 text-left text-[11px] font-medium transition-colors ${
                      shapeType === sh.id
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                    }`}
                  >
                    {sh.label}
                  </button>
                ))}
              </div>

              <div className="mt-3 space-y-2.5 border-t border-[var(--border-subtle)] pt-3">
                <div>
                  <div className="mb-1 flex justify-between text-[11px] text-[var(--text-secondary)]">
                    <span>Stroke Width</span>
                    <span className="font-mono tabular-nums">{shapeStrokeWidth} pt</span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={12}
                    step={0.5}
                    value={shapeStrokeWidth}
                    onChange={(e) => setShapeConfig({ shapeStrokeWidth: Number(e.target.value) })}
                    className="w-full accent-[var(--accent)]"
                  />
                </div>

                <div className="grid grid-cols-3 gap-1">
                  {(['solid', 'dashed', 'dotted'] as const).map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setShapeConfig({ shapeDash: d })}
                      className={`rounded-lg border py-1 text-[11px] capitalize ${
                        shapeDash === d
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                          : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {d}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => setShapeConfig({ shapeFillEnabled: !shapeFillEnabled })}
                  className="flex w-full items-center justify-between rounded-lg px-2 py-1 hover:bg-[var(--bg-hover)]"
                >
                  <span className="text-[var(--text-secondary)]">Translucent Fill</span>
                  <span
                    className={`flex h-4 w-4 items-center justify-center rounded ${
                      shapeFillEnabled
                        ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                        : 'border border-[var(--border-strong)]'
                    }`}
                  >
                    {shapeFillEnabled && <Check className="h-3 w-3" strokeWidth={2.5} />}
                  </span>
                </button>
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
              className={`notify-glass absolute left-48 ${flyoutPositionClass} z-50 w-60 rounded-2xl p-4 text-[12px]`}
            >
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Lasso Mode
              </p>
              <div className="grid grid-cols-2 gap-1.5">
                {(['freehand', 'rect'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setLassoConfig({ lassoMode: m })}
                    className={`rounded-lg border py-1.5 text-[11px] font-medium capitalize ${
                      lassoMode === m
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                        : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {m === 'rect' ? 'Rectangle' : 'Freehand'}
                  </button>
                ))}
              </div>

              <div className="mt-3 space-y-1 border-t border-[var(--border-subtle)] pt-2.5">
                <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Include in Selection
                </p>
                {[
                  { label: 'Pen Strokes', val: lassoPen, toggle: () => setLassoConfig({ lassoPen: !lassoPen }) },
                  {
                    label: 'Highlighter',
                    val: lassoHighlighter,
                    toggle: () => setLassoConfig({ lassoHighlighter: !lassoHighlighter })
                  },
                  {
                    label: 'Shapes & Lines',
                    val: lassoShapes,
                    toggle: () => setLassoConfig({ lassoShapes: !lassoShapes })
                  }
                ].map((row) => (
                  <button
                    key={row.label}
                    type="button"
                    onClick={row.toggle}
                    className="flex w-full items-center justify-between rounded-lg px-2 py-1 hover:bg-[var(--bg-hover)]"
                  >
                    <span className="text-[var(--text-secondary)]">{row.label}</span>
                    <span
                      className={`flex h-4 w-4 items-center justify-center rounded ${
                        row.val
                          ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                          : 'border border-[var(--border-strong)]'
                      }`}
                    >
                      {row.val && <Check className="h-3 w-3" strokeWidth={2.5} />}
                    </span>
                  </button>
                ))}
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
              className={`notify-glass absolute right-4 ${flyoutPositionClass} z-50 w-72 rounded-2xl p-4 text-[12px]`}
            >
              <div className="mb-2.5 flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Custom Color &amp; Palettes
                </span>
                <button
                  type="button"
                  onClick={() => void handleEyeDropper()}
                  className="flex items-center gap-1 rounded-lg bg-[var(--bg-elevated)] px-2 py-1 text-[11px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-active)]"
                >
                  <Pipette className="h-3 w-3 text-[var(--accent)]" />
                  Eyedropper
                </button>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={customHex}
                  onChange={(e) => setCustomHex(e.target.value)}
                  className="h-8 w-10 cursor-pointer rounded-lg border border-[var(--border-strong)] bg-transparent"
                />
                <input
                  type="text"
                  value={customHex}
                  onChange={(e) => setCustomHex(e.target.value)}
                  className="flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 font-mono text-[12px] text-[var(--text-primary)]"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (/^#[0-9a-fA-F]{6}$/.test(customHex)) {
                      addColorSwatch(customHex)
                      setOpenFlyout(null)
                    }
                  }}
                  className="rounded-lg bg-[var(--accent)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--accent-fg)]"
                >
                  Add
                </button>
              </div>

              <div className="mt-3.5 space-y-2.5">
                {Object.entries(CURATED_INK_PALETTES).map(([name, colors]) => (
                  <div key={name}>
                    <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      {name}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {colors.map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          onClick={() => {
                            selectColor(hex)
                            setOpenFlyout(null)
                          }}
                          className="h-5.5 w-5.5 rounded-full border border-white/20 transition-transform hover:scale-110"
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}
