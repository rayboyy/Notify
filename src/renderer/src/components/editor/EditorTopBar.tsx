import { useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Popover } from 'radix-ui'
import {
  BookOpen,
  Columns2,
  Copy,
  Download,
  Eye,
  FilePlus2,
  FileUp,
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
import type { PaperTemplate } from '@shared/schemas'
import {
  useEditorStore,
  type PdfEyeCareFilter,
  type ReadingLayoutMode
} from '@renderer/stores/editorStore'
import { useLibraryStore } from '@renderer/stores/libraryStore'
import { PAPER_COLOR_PRESETS, TEMPLATE_LABELS } from '@renderer/lib/templates'
import { TRANSITION_POPOVER } from '@renderer/lib/motion'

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
  onOpenImportPages
}: {
  onToggleSearch: () => void
  onOpenExport: () => void
  onOpenImportPages: () => void
}) {
  const {
    activeDoc,
    currentPageIndex,
    zoom,
    zoomMode,
    layoutMode,
    pdfFilter,
    zoomLock,
    panningLock,
    sideDrawerOpen,
    closeDocument,
    zoomBy,
    setZoomMode,
    setLayoutMode,
    setPdfFilter,
    toggleZoomLock,
    togglePanningLock,
    setSideDrawer,
    insertTemplatePage,
    toggleDocFavorite
  } = useEditorStore()

  const [addPageOpen, setAddPageOpen] = useState(false)
  const [filterOpen, setFilterOpen] = useState(false)
  const [selectedTemplate, setSelectedTemplate] = useState<PaperTemplate>(
    activeDoc?.manifest.defaultTemplate ?? 'ruled-college'
  )
  const [selectedColor, setSelectedColor] = useState<string>(
    activeDoc?.manifest.defaultPaperColor ?? '#1b1b22'
  )

  if (!activeDoc) return null
  const { manifest } = activeDoc

  return (
    <div className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3">
      {/* Left: Return to Library + Side Drawer + Document Title */}
      <div className="flex min-w-0 items-center gap-1.5">
        <button
          type="button"
          onClick={() => void closeDocument()}
          title="Return to Library"
          className="flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[12px] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
        >
          <Library className="h-4 w-4 text-[var(--accent)]" strokeWidth={1.75} />
          <span className="hidden md:inline">Library</span>
        </button>

        <button
          type="button"
          onClick={() => setSideDrawer(!sideDrawerOpen)}
          title="Pages, Outline & Bookmarks"
          aria-label="Toggle document drawer"
          className={`flex h-8 w-8 items-center justify-center rounded-lg transition-colors ${
            sideDrawerOpen
              ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
              : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
          }`}
        >
          <PanelLeft className="h-4 w-4" strokeWidth={1.75} />
        </button>

        <span className="mx-1 h-4 w-px bg-[var(--border-subtle)]" />

        <div className="flex min-w-0 items-center gap-2">
          <BookOpen className="h-4 w-4 shrink-0 text-[var(--text-muted)]" strokeWidth={1.75} />
          <h2 className="max-w-[260px] truncate text-[13px] font-semibold text-[var(--text-primary)]">
            {manifest.title}
          </h2>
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
        </div>
      </div>

      {/* Center: Reading Layout + Zoom Controls + Locks */}
      <div className="flex items-center gap-1">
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
                className={`flex h-6.5 w-7 items-center justify-center rounded-md transition-colors ${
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
          className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-30"
        >
          <Minus className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          disabled={zoomLock}
          onClick={() => setZoomMode(zoomMode === 'fit-width' ? 'fit-page' : 'fit-width')}
          title="Toggle Fit Width / Fit Page"
          className="min-w-[54px] rounded-lg px-2 py-1 text-center font-mono text-[12px] font-medium text-[var(--text-primary)] tabular-nums hover:bg-[var(--bg-hover)] disabled:opacity-50"
        >
          {Math.round(zoom * 100)}%
        </button>

        <button
          type="button"
          disabled={zoomLock}
          onClick={() => zoomBy(0.15)}
          title="Zoom In (Ctrl++)"
          aria-label="Zoom in"
          className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-30"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={toggleZoomLock}
          title={zoomLock ? 'Unlock Zoom' : 'Lock Zoom'}
          aria-label="Toggle Zoom Lock"
          className={`flex h-7 w-7 items-center justify-center rounded-lg transition-colors ${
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
          className={`flex h-7 w-7 items-center justify-center rounded-lg transition-colors ${
            panningLock
              ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
              : 'text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
          }`}
        >
          <Hand className="h-3.5 w-3.5" strokeWidth={1.75} />
        </button>
      </div>

      {/* Right: Search + Export + PDF Eye-Care Mode + Add Page Template Popover */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={onToggleSearch}
          title="Search in PDF & Notes (Ctrl+F)"
          aria-label="Search document"
          className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
        >
          <Search className="h-3.5 w-3.5" strokeWidth={1.75} />
        </button>

        <button
          type="button"
          onClick={onOpenExport}
          title="Export Annotated PDF, Archive or Print"
          className="flex h-8 items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 px-2.5 text-[12px] font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]"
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
                className={`flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[12px] font-medium transition-colors ${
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
                      initial={{ opacity: 0, scale: 0.96, y: -4 }}
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.96, y: -4 }}
                      transition={TRANSITION_POPOVER}
                      className="notify-glass z-50 w-64 rounded-xl p-2 text-[12px]"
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
                            className={`flex w-full flex-col rounded-lg px-2.5 py-2 text-left transition-colors ${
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

        {/* Insert Paper Template Page */}
        <Popover.Root open={addPageOpen} onOpenChange={setAddPageOpen}>
          <Popover.Trigger asChild>
            <button
              type="button"
              className="flex h-8 items-center gap-1.5 rounded-lg bg-[var(--accent)] px-2.5 text-[12px] font-semibold text-[var(--accent-fg)] transition-opacity hover:opacity-90"
            >
              <FilePlus2 className="h-3.5 w-3.5" strokeWidth={2} />
              <span>Add Page</span>
            </button>
          </Popover.Trigger>
          <AnimatePresence>
            {addPageOpen && (
              <Popover.Portal forceMount>
                <Popover.Content align="end" sideOffset={8} asChild>
                  <motion.div
                    initial={{ opacity: 0, scale: 0.96, y: -4 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.96, y: -4 }}
                    transition={TRANSITION_POPOVER}
                    className="notify-glass z-50 w-72 rounded-xl p-3.5 text-[12px]"
                  >
                    <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      Insert Paper Template Below Page {currentPageIndex + 1}
                    </p>

                    <div className="grid max-h-48 grid-cols-2 gap-1 overflow-y-auto pr-1">
                      {(Object.keys(TEMPLATE_LABELS) as PaperTemplate[]).map((tpl) => (
                        <button
                          key={tpl}
                          type="button"
                          onClick={() => setSelectedTemplate(tpl)}
                          className={`rounded-lg border px-2 py-1.5 text-left text-[11px] font-medium transition-colors ${
                            selectedTemplate === tpl
                              ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                          }`}
                        >
                          {TEMPLATE_LABELS[tpl]}
                        </button>
                      ))}
                    </div>

                    <p className="mb-1.5 mt-3 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      Paper Color
                    </p>
                    <div className="flex items-center gap-2">
                      {PAPER_COLOR_PRESETS.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          title={c.label}
                          onClick={() => setSelectedColor(c.hex)}
                          className={`h-6 w-6 rounded-full border border-[var(--border-strong)] ${
                            selectedColor === c.hex
                              ? 'ring-2 ring-[var(--accent)] ring-offset-2 ring-offset-[var(--bg-surface)]'
                              : ''
                          }`}
                          style={{ backgroundColor: c.hex }}
                        />
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        void insertTemplatePage(currentPageIndex, {
                          template: selectedTemplate,
                          paperColor: selectedColor
                        })
                        setAddPageOpen(false)
                      }}
                      className="mt-3.5 w-full rounded-xl bg-[var(--accent)] py-2 text-[12px] font-semibold text-[var(--accent-fg)] hover:opacity-90"
                    >
                      Insert Template Page
                    </button>

                    <div className="my-2.5 h-px bg-[var(--border-subtle)]" />

                    <button
                      type="button"
                      onClick={() => {
                        setAddPageOpen(false)
                        onOpenImportPages()
                      }}
                      className="flex w-full items-center justify-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] py-2 text-[12px] font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--accent)]/60 hover:bg-[var(--accent-soft)]"
                    >
                      <FileUp className="h-3.5 w-3.5 text-[var(--accent)]" />
                      Import PDF / Image Pages...
                    </button>
                  </motion.div>
                </Popover.Content>
              </Popover.Portal>
            )}
          </AnimatePresence>
        </Popover.Root>
      </div>
    </div>
  )
}
