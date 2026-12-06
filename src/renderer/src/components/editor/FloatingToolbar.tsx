import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import {
  ArrowDownToLine,
  ArrowUpToLine,
  Check,
  ChevronDown,
  Eraser,
  Hand,
  Highlighter,
  PenTool,
  Pipette,
  Plus,
  Redo2,
  ShieldCheck,
  Trash2,
  Undo2,
  X
} from 'lucide-react'
import { toast } from 'sonner'
import { PEN_PROFILES, type PenStyleId } from '@renderer/lib/inkEngine'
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
  const flushAllDirty = useAnnotationStore((s) => s.flushAllDirty)

  const activeDoc = useEditorStore((s) => s.activeDoc)
  const currentPageIndex = useEditorStore((s) => s.currentPageIndex)

  const [customHex, setCustomHex] = useState('#c4a7f7')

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
        else if (key === 'v') selectTool('pan')
        else if (key === 'escape') setOpenFlyout(null)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [redo, selectTool, setOpenFlyout, undo])

  const currentColor = activeTool === 'highlighter' ? highlighterColor : activeColor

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
          const hasFlyout = id === 'pen' || id === 'highlighter' || id === 'eraser'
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
