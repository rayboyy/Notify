import { useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Popover } from 'radix-ui'
import {
  BookOpen,
  Columns2,
  Copy,
  Download,
  Eye,
  EyeOff,
  FilePlus2,
  Hand,
  Library,
  Lock,
  Minus,
  PanelLeft,
  Plus,
  Rows3,
  Search,
  Square,
  Star
} from 'lucide-react'
import {
  useEditorStore,
  type PdfEyeCareFilter,
  type ReadingLayoutMode
} from '@renderer/stores/editorStore'
import { useLibraryStore } from '@renderer/stores/libraryStore'
import { EASE_OUT_EXPO, TRANSITION_POPOVER } from '@renderer/lib/motion'

const TOPBAR_FADE = { duration: 0.18, ease: EASE_OUT_EXPO } as const

/** Isolated zoom readout so live smooth-zoom updates never re-render EditorTopBar */
function ZoomPercentReadout() {
  const visualZoom = useEditorStore((s) => s.visualZoom)
  return <>{Math.round(visualZoom * 100)}%</>
}

const EYE_CARE_OPTIONS: Array<{ id: PdfEyeCareFilter; label: string; desc: string }> = [
  { id: 'original', label: 'Original', desc: 'True source PDF colors' },
  { id: 'smart-dark', label: 'Smart Dark Invert', desc: 'Dark background with preserved diagram hues' },
  { id: 'sepia', label: 'Warm Sepia', desc: 'Gentle warm paper tint' },
  { id: 'comfort', label: 'Night Comfort', desc: 'Soft reduced-glare contrast' }
]

const LAYOUT_OPTIONS: Array<{ id: ReadingLayoutMode; label: string; Icon: typeof Rows3 }> = [
  { id: 'vertical', label: 'Continuous Vertical', Icon: Rows3 },
  { id: 'horizontal', label: 'Single Page Flip', Icon: Square },
  { id: 'spread', label: 'Two-Page Book Spread', Icon: Columns2 }
]

export function EditorTopBar({
  onToggleSearch,
  onOpenExport,
  onOpenAddPages
}: {
  onToggleSearch: () => void
  onOpenExport: () => void
  onOpenAddPages: () => void
}) {
  const activeDoc = useEditorStore((s) => s.activeDoc)
  const currentPageIndex = useEditorStore((s) => s.currentPageIndex)
  const zoomMode = useEditorStore((s) => s.zoomMode)
  const layoutMode = useEditorStore((s) => s.layoutMode)
  const pdfFilter = useEditorStore((s) => s.pdfFilter)
  const zoomLock = useEditorStore((s) => s.zoomLock)
  const panningLock = useEditorStore((s) => s.panningLock)
  const sideDrawerOpen = useEditorStore((s) => s.sideDrawerOpen)
  const minimalTopBar = useEditorStore((s) => s.minimalTopBar)
  const closeDocument = useEditorStore((s) => s.closeDocument)
  const zoomBy = useEditorStore((s) => s.zoomBy)
  const setZoomMode = useEditorStore((s) => s.setZoomMode)
  const setLayoutMode = useEditorStore((s) => s.setLayoutMode)
  const setPdfFilter = useEditorStore((s) => s.setPdfFilter)
  const toggleZoomLock = useEditorStore((s) => s.toggleZoomLock)
  const togglePanningLock = useEditorStore((s) => s.togglePanningLock)
  const toggleMinimalTopBar = useEditorStore((s) => s.toggleMinimalTopBar)
  const setSideDrawer = useEditorStore((s) => s.setSideDrawer)
  const toggleDocFavorite = useEditorStore((s) => s.toggleDocFavorite)

  const [filterOpen, setFilterOpen] = useState(false)

  if (!activeDoc) return null
  const { manifest } = activeDoc

  return (
    <div
      className={`flex shrink-0 items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 transition-[height] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
        minimalTopBar ? 'h-10' : 'h-12'
      }`}
    >
      {/* Left: Return to Library + Side Drawer + Document Title */}
      <div className="flex min-w-0 items-center gap-1.5">
        <button
          type="button"
          onClick={() => void closeDocument()}
          title="Return to Library"
          className="flex h-8 cursor-pointer items-center gap-1.5 rounded-lg px-2 text-[12px] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
        >
          <Library className="h-4 w-4 text-[var(--accent)]" strokeWidth={1.75} />
          {!minimalTopBar && <span className="hidden md:inline">Library</span>}
        </button>

        <button
          type="button"
          onClick={() => setSideDrawer(!sideDrawerOpen)}
          title="Pages, Outline & Bookmarks"
          aria-label="Toggle document drawer"
          className={`flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg transition-colors ${
            sideDrawerOpen
              ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
              : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
          }`}
        >
          <PanelLeft className="h-4 w-4" strokeWidth={1.75} />
        </button>

        <span className="mx-1 h-4 w-px bg-[var(--border-subtle)]" />

        <div className="flex min-w-0 items-center gap-2">
          {!minimalTopBar && (
            <BookOpen className="h-4 w-4 shrink-0 text-[var(--text-muted)]" strokeWidth={1.75} />
          )}
          <h2 className="max-w-[260px] truncate text-[13px] font-semibold text-[var(--text-primary)]">
            {manifest.title}
          </h2>
          {minimalTopBar ? (
            <span className="rounded-md bg-[var(--bg-canvas)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-muted)] tabular-nums">
              {currentPageIndex + 1} / {manifest.pages.length}
            </span>
          ) : (
            <>
              <button
                type="button"
                onClick={() => void toggleDocFavorite()}
                title={manifest.favorite ? 'Remove Favorite' : 'Add to Favorites'}
                className="cursor-pointer rounded-md p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
              >
                <Star
                  className={`h-3.5 w-3.5 ${
                    manifest.favorite ? 'fill-amber-400 text-amber-400' : ''
                  }`}
                />
              </button>
              <button
                type="button"
                onClick={() =>
                  void useLibraryStore
                    .getState()
                    .duplicateNotebook(activeDoc.entry.relDir, activeDoc.entry.id)
                }
                title="Duplicate Notebook"
                className="cursor-pointer rounded-md p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              >
                <Copy className="h-3.5 w-3.5" strokeWidth={1.8} />
              </button>
            </>
          )}
        </div>
      </div>

      {/* Center: Reading Layout + Zoom Controls + Locks (Hidden clutter in Minimal Focus mode) */}
      <AnimatePresence initial={false}>
        {!minimalTopBar && (
          <motion.div
            key="topbar-center-controls"
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={TOPBAR_FADE}
            className="flex items-center gap-1"
          >
          <div className="flex items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-0.5">
            {LAYOUT_OPTIONS.map(({ id, label, Icon }) => {
              const active = layoutMode === id
              return (
                <button
                  key={id}
                  type="button"
                  title={label}
                  aria-label={label}
                  onClick={() => setLayoutMode(id)}
                  className={`flex h-6.5 w-7 cursor-pointer items-center justify-center rounded-md transition-colors ${
                    active
                      ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" strokeWidth={1.75} />
                </button>
              )
            })}
          </div>

          <span className="mx-1 h-4 w-px bg-[var(--border-subtle)]" />

          <button
            type="button"
            disabled={zoomLock}
            onClick={() => zoomBy(-0.15)}
            title="Zoom Out (Ctrl+-)"
            aria-label="Zoom out"
            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-30"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            disabled={zoomLock}
            onClick={() => setZoomMode(zoomMode === 'fit-width' ? 'fit-page' : 'fit-width')}
            title="Toggle Fit Width / Fit Page"
            className="min-w-[54px] cursor-pointer rounded-lg px-2 py-1 text-center text-[12px] font-medium text-[var(--text-primary)] tabular-nums hover:bg-[var(--bg-hover)] disabled:opacity-50"
          >
            <ZoomPercentReadout />
          </button>

          <button
            type="button"
            disabled={zoomLock}
            onClick={() => zoomBy(0.15)}
            title="Zoom In (Ctrl++)"
            aria-label="Zoom in"
            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-30"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={toggleZoomLock}
            title={zoomLock ? 'Unlock Zoom' : 'Lock Zoom'}
            aria-label="Toggle Zoom Lock"
            className={`flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg transition-colors ${
              zoomLock
                ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Lock className="h-3.5 w-3.5" strokeWidth={1.75} />
          </button>

          <button
            type="button"
            onClick={togglePanningLock}
            title={panningLock ? 'Unlock Panning' : 'Panning Lock (steady writing)'}
            aria-label="Toggle Panning Lock"
            className={`flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg transition-colors ${
              panningLock
                ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Hand className="h-3.5 w-3.5" strokeWidth={1.75} />
          </button>
        </motion.div>
        )}
      </AnimatePresence>

      {/* Right: Secondary Actions (Hidden in Focus mode) + Essential Zoom/Add Page + Hide/Show Toggle */}
      <div className="flex items-center gap-1.5">
        <AnimatePresence initial={false} mode="popLayout">
        {minimalTopBar ? (
          <motion.div
            key="topbar-minimal-zoom"
            initial={{ opacity: 0, x: 6 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 6 }}
            transition={TOPBAR_FADE}
            className="flex items-center gap-0.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-1 py-0.5"
          >
            <button
              type="button"
              disabled={zoomLock}
              onClick={() => zoomBy(-0.15)}
              title="Zoom Out (Ctrl+-)"
              className="flex h-6 w-6 cursor-pointer items-center justify-center rounded text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-30"
            >
              <Minus className="h-3 w-3" />
            </button>
            <button
              type="button"
              disabled={zoomLock}
              onClick={() => setZoomMode(zoomMode === 'fit-width' ? 'fit-page' : 'fit-width')}
              title="Toggle Fit Width / Fit Page"
              className="min-w-[44px] cursor-pointer rounded px-1 text-center text-[11.5px] font-medium text-[var(--text-primary)] tabular-nums hover:bg-[var(--bg-hover)] disabled:opacity-50"
            >
              <ZoomPercentReadout />
            </button>
            <button
              type="button"
              disabled={zoomLock}
              onClick={() => zoomBy(0.15)}
              title="Zoom In (Ctrl++)"
              className="flex h-6 w-6 cursor-pointer items-center justify-center rounded text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-30"
            >
              <Plus className="h-3 w-3" />
            </button>
          </motion.div>
        ) : (
          <motion.div
            key="topbar-full-actions"
            initial={{ opacity: 0, x: 6 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 6 }}
            transition={TOPBAR_FADE}
            className="flex items-center gap-1.5"
          >
            <button
              type="button"
              onClick={onToggleSearch}
              title="Search in PDF & Notes (Ctrl+F)"
              aria-label="Search document"
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              <Search className="h-3.5 w-3.5" strokeWidth={1.75} />
            </button>

            <button
              type="button"
              onClick={onOpenExport}
              title="Export Annotated PDF, Archive or Print"
              className="flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 px-2.5 text-[12px] font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]"
            >
              <Download className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={1.75} />
              <span className="hidden lg:inline">Export</span>
            </button>
            {manifest.kind === 'pdf' && (
              <Popover.Root open={filterOpen} onOpenChange={setFilterOpen}>
                <Popover.Trigger asChild>
                  <button
                    type="button"
                    title="PDF Dark Mode & Eye-Care"
                    className={`flex h-8 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 text-[12px] font-medium transition-colors ${
                      pdfFilter !== 'original'
                        ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Eye className="h-3.5 w-3.5" strokeWidth={1.75} />
                    <span className="hidden lg:inline">
                      {EYE_CARE_OPTIONS.find((o) => o.id === pdfFilter)?.label}
                    </span>
                  </button>
                </Popover.Trigger>
                <AnimatePresence>
                  {filterOpen && (
                    <Popover.Portal forceMount>
                      <Popover.Content align="end" sideOffset={8} asChild>
                        <motion.div
                          initial={{ opacity: 0, y: -4 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -4 }}
                          transition={TRANSITION_POPOVER}
                          className="notify-material z-50 w-64 rounded-xl p-2 text-[12px] shadow-xl"
                        >
                          <p className="mb-1.5 px-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                            PDF Eye-Care Filter
                          </p>
                          <div className="space-y-1">
                            {EYE_CARE_OPTIONS.map((opt) => (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => {
                                  setPdfFilter(opt.id)
                                  setFilterOpen(false)
                                }}
                                className={`flex w-full cursor-pointer flex-col rounded-lg px-2.5 py-2 text-left transition-colors ${
                                  pdfFilter === opt.id
                                    ? 'bg-[var(--accent-soft)] text-[var(--text-primary)]'
                                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                                }`}
                              >
                                <span className="font-semibold">{opt.label}</span>
                                <span className="text-[11px] text-[var(--text-muted)]">{opt.desc}</span>
                              </button>
                            ))}
                          </div>
                        </motion.div>
                      </Popover.Content>
                    </Popover.Portal>
                  )}
                </AnimatePresence>
              </Popover.Root>
            )}
          </motion.div>
        )}
        </AnimatePresence>

        {/* Open Minimalist Add Pages Dialog (with spring-morphing Format & Orientation preview!) */}
        <button
          type="button"
          onClick={onOpenAddPages}
          title="Add or Import Pages"
          className={`flex cursor-pointer items-center gap-1.5 rounded-lg bg-[var(--accent)] font-semibold text-[var(--accent-fg)] transition-opacity hover:opacity-90 ${
            minimalTopBar ? 'h-7 px-2 text-[11.5px]' : 'h-8 px-2.5 text-[12px]'
          }`}
        >
          <FilePlus2 className="h-3.5 w-3.5" strokeWidth={2} />
          {!minimalTopBar && <span>Add Page</span>}
        </button>

        {/* Distraction-Free "Hide" / "Show" Toggle */}
        <button
          type="button"
          onClick={toggleMinimalTopBar}
          title={
            minimalTopBar
              ? 'Show all top bar controls (Ctrl+\\)'
              : 'Hide secondary controls for distraction-free study (Ctrl+\\)'
          }
          className={`flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 text-[12px] font-medium transition-colors ${
            minimalTopBar
              ? 'h-7 border-[var(--accent)]/40 bg-[var(--accent-soft)] text-[var(--accent)]'
              : 'h-8 border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
          }`}
        >
          {minimalTopBar ? (
            <>
              <Eye className="h-3.5 w-3.5" strokeWidth={1.9} />
              <span>Show</span>
            </>
          ) : (
            <>
              <EyeOff className="h-3.5 w-3.5" strokeWidth={1.9} />
              <span>Hide</span>
            </>
          )}
        </button>
      </div>
    </div>
  )
}
