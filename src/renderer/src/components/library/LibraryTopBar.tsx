import { useState, type DragEvent } from 'react'
import { motion, AnimatePresence } from 'motion/react'
import { DropdownMenu, Popover } from 'radix-ui'
import {
  ArrowDownUp,
  ArrowLeft,
  ArrowRight,
  BookPlus,
  Check,
  CheckSquare,
  ChevronRight,
  FileUp,
  FolderPlus,
  Home,
  LayoutGrid,
  List,
  PanelLeft,
  Plus,
  Search,
  X
} from 'lucide-react'
import type { MoveItemRef } from '@shared/types'
import {
  useLibraryStore,
  type LibraryCardScale,
  type LibrarySortBy
} from '@renderer/stores/libraryStore'
import { TRANSITION_POPOVER } from '@renderer/lib/motion'

interface LibraryTopBarProps {
  onNewFolder: () => void
  onNewNotebook: () => void
  onImportPdfs: () => void
}

const SORT_OPTIONS: Array<{ id: LibrarySortBy; label: string }> = [
  { id: 'name', label: 'Name' },
  { id: 'modified', label: 'Date Modified' },
  { id: 'created', label: 'Date Created' },
  { id: 'pages', label: 'Page Count' },
  { id: 'size', label: 'File Size' }
]

export function LibraryTopBar({
  onNewFolder,
  onNewNotebook,
  onImportPdfs
}: LibraryTopBarProps) {
  const {
    navMode,
    currentPath,
    history,
    historyIndex,
    activeFlag,
    activeTag,
    viewMode,
    cardScale,
    sortBy,
    sortDir,
    searchQuery,
    selectMode,
    sidebarOpen,
    goBack,
    goForward,
    goHome,
    navigateTo,
    setViewMode,
    setCardScale,
    setSort,
    setSearchQuery,
    toggleSelectMode,
    toggleSidebar,
    setCommandPaletteOpen,
    moveItems
  } = useLibraryStore()

  const [sortOpen, setSortOpen] = useState(false)
  const [dropCrumb, setDropCrumb] = useState<string | null>(null)

  const canGoBack = navMode !== 'browse' || historyIndex > 0
  const canGoForward = navMode === 'browse' && historyIndex < history.length - 1
  const segments = currentPath ? currentPath.split('/') : []

  const handleCrumbDragOver = (e: DragEvent, targetPath: string) => {
    if (e.dataTransfer.types.includes('application/x-notify-items')) {
      e.preventDefault()
      e.dataTransfer.dropEffect = 'move'
      if (dropCrumb !== targetPath) setDropCrumb(targetPath)
    }
  }

  const handleCrumbDrop = (e: DragEvent, targetPath: string) => {
    setDropCrumb(null)
    const raw = e.dataTransfer.getData('application/x-notify-items')
    if (!raw) return
    e.preventDefault()
    try {
      const items = JSON.parse(raw) as MoveItemRef[]
      void moveItems(items, targetPath)
    } catch {
      // ignore
    }
  }

  const sectionTitle =
    navMode === 'recent'
      ? 'Recent'
      : navMode === 'favorites'
        ? 'Favorites'
        : navMode === 'trash'
          ? 'Trash'
          : navMode === 'flag'
            ? `Flagged · ${activeFlag.charAt(0).toUpperCase() + activeFlag.slice(1)}`
            : navMode === 'tag'
              ? `Tag · #${activeTag}`
              : null

  return (
    <div className="flex h-13 shrink-0 items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/65 px-4 backdrop-blur-md">
      {/* Left: Sidebar toggle + Back/Forward/Home + Breadcrumbs */}
      <div className="flex min-w-0 flex-1 items-center gap-1">
        <button
          type="button"
          onClick={toggleSidebar}
          title={sidebarOpen ? 'Hide Sidebar' : 'Show Sidebar'}
          aria-label="Toggle Sidebar"
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors ${
            sidebarOpen
              ? 'bg-[var(--bg-hover)] text-[var(--text-primary)]'
              : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
          }`}
        >
          <PanelLeft className="h-4 w-4" strokeWidth={1.75} />
        </button>

        <div className="mx-1 h-4 w-px bg-[var(--border-subtle)]" />

        <button
          type="button"
          disabled={!canGoBack}
          onClick={() => void goBack()}
          title="Back (Alt+Left)"
          aria-label="Navigate Back"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-30 disabled:hover:bg-transparent"
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={1.75} />
        </button>

        <button
          type="button"
          disabled={!canGoForward}
          onClick={() => void goForward()}
          title="Forward (Alt+Right)"
          aria-label="Navigate Forward"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-30 disabled:hover:bg-transparent"
        >
          <ArrowRight className="h-4 w-4" strokeWidth={1.75} />
        </button>

        {/* Home crumb (also a drag-drop target to move items to root!) */}
        <button
          type="button"
          onClick={() => void goHome()}
          onDragOver={(e) => handleCrumbDragOver(e, '')}
          onDragLeave={() => setDropCrumb(null)}
          onDrop={(e) => handleCrumbDrop(e, '')}
          title="Library Home"
          aria-label="Library Home"
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors ${
            dropCrumb === ''
              ? 'bg-[var(--accent-soft)] text-[var(--accent)] ring-1 ring-[var(--accent)]'
              : navMode === 'browse' && currentPath === ''
                ? 'text-[var(--text-primary)]'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
          }`}
        >
          <Home className="h-4 w-4" strokeWidth={1.75} />
        </button>

        {/* Breadcrumb trail or Smart Section title */}
        <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-0.5 overflow-hidden">
          {sectionTitle ? (
            <>
              <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
              <span className="truncate px-1.5 text-[13px] font-semibold text-[var(--text-primary)]">
                {sectionTitle}
              </span>
            </>
          ) : (
            segments.map((seg, idx) => {
              const targetPath = segments.slice(0, idx + 1).join('/')
              const isLast = idx === segments.length - 1
              return (
                <div key={targetPath} className="flex min-w-0 items-center gap-0.5">
                  <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                  <button
                    type="button"
                    onClick={() => void navigateTo(targetPath)}
                    onDragOver={(e) => handleCrumbDragOver(e, targetPath)}
                    onDragLeave={() => setDropCrumb(null)}
                    onDrop={(e) => handleCrumbDrop(e, targetPath)}
                    className={`max-w-[200px] truncate rounded-md px-1.5 py-1 text-[13px] transition-colors ${
                      dropCrumb === targetPath
                        ? 'bg-[var(--accent-soft)] text-[var(--accent)] ring-1 ring-[var(--accent)]'
                        : isLast
                          ? 'font-semibold text-[var(--text-primary)]'
                          : 'font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {seg}
                  </button>
                </div>
              )
            })
          )}
        </nav>
      </div>

      {/* Right: Inline Search + Ctrl+K + Select + Sort/View + New */}
      <div className="flex shrink-0 items-center gap-1.5">
        <div className="relative flex items-center">
          <Search
            className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[var(--text-muted)]"
            strokeWidth={1.75}
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter..."
            aria-label="Filter current view"
            className="h-8 w-36 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 pl-8 pr-7 text-[12px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-all focus:w-52 focus:border-[var(--accent)] focus:outline-none"
          />
          {searchQuery ? (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear filter"
              className="absolute right-2 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setCommandPaletteOpen(true)}
              title="Open Command Palette (Ctrl+K)"
              className="absolute right-1.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-1 py-0.5 font-mono text-[9px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              ^K
            </button>
          )}
        </div>

        {navMode !== 'trash' && (
          <button
            type="button"
            onClick={toggleSelectMode}
            className={`flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[12px] font-medium transition-colors ${
              selectMode
                ? 'bg-[var(--accent-soft)] text-[var(--accent)] ring-1 ring-[var(--accent)]/50'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
            }`}
          >
            <CheckSquare className="h-3.5 w-3.5" strokeWidth={1.75} />
            <span>Select</span>
          </button>
        )}

        {/* Sort & View Popover */}
        <Popover.Root open={sortOpen} onOpenChange={setSortOpen}>
          <Popover.Trigger asChild>
            <button
              type="button"
              title="Sort & View Options"
              aria-label="Sort and view options"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              <ArrowDownUp className="h-4 w-4" strokeWidth={1.75} />
            </button>
          </Popover.Trigger>

          <AnimatePresence>
            {sortOpen && (
              <Popover.Portal forceMount>
                <Popover.Content align="end" sideOffset={8} asChild>
                  <motion.div
                    initial={{ opacity: 0, scale: 0.96, y: -4 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.96, y: -4 }}
                    transition={TRANSITION_POPOVER}
                    className="notify-glass z-50 w-56 rounded-xl p-3 text-[12px]"
                  >
                    <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      Layout
                    </p>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => setViewMode('grid')}
                        className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 font-medium transition-colors ${
                          viewMode === 'grid'
                            ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                            : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                        }`}
                      >
                        <LayoutGrid className="h-3.5 w-3.5" />
                        Grid
                      </button>
                      <button
                        type="button"
                        onClick={() => setViewMode('list')}
                        className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 font-medium transition-colors ${
                          viewMode === 'list'
                            ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                            : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                        }`}
                      >
                        <List className="h-3.5 w-3.5" />
                        List
                      </button>
                    </div>

                    {viewMode === 'grid' && (
                      <>
                        <p className="mb-1.5 mt-3 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                          Card Size
                        </p>
                        <div className="grid grid-cols-3 gap-1">
                          {(['sm', 'md', 'lg'] as LibraryCardScale[]).map((s) => (
                            <button
                              key={s}
                              type="button"
                              onClick={() => setCardScale(s)}
                              className={`rounded-lg py-1 font-medium uppercase transition-colors ${
                                cardScale === s
                                  ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                                  : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                              }`}
                            >
                              {s}
                            </button>
                          ))}
                        </div>
                      </>
                    )}

                    <p className="mb-1.5 mt-3 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      Sort By
                    </p>
                    <div className="space-y-0.5">
                      {SORT_OPTIONS.map((opt) => {
                        const active = sortBy === opt.id
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setSort(opt.id)}
                            className="flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-[var(--bg-hover)]"
                          >
                            <span
                              className={
                                active
                                  ? 'font-semibold text-[var(--text-primary)]'
                                  : 'text-[var(--text-secondary)]'
                              }
                            >
                              {opt.label}
                            </span>
                            {active && (
                              <span className="flex items-center gap-1 font-mono text-[10px] uppercase text-[var(--accent)]">
                                {sortDir}
                                <Check className="h-3 w-3" />
                              </span>
                            )}
                          </button>
                        )
                      })}
                    </div>
                  </motion.div>
                </Popover.Content>
              </Popover.Portal>
            )}
          </AnimatePresence>
        </Popover.Root>

        {/* Primary "+ New" Dropdown */}
        {navMode !== 'trash' && (
          <DropdownMenu.Root>
            <DropdownMenu.Trigger asChild>
              <button
                type="button"
                className="flex h-8 items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3 text-[12px] font-semibold text-[var(--accent-fg)] transition-opacity hover:opacity-90"
              >
                <Plus className="h-3.5 w-3.5" strokeWidth={2.25} />
                New
              </button>
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content
                align="end"
                sideOffset={8}
                className="notify-glass z-50 w-48 rounded-xl p-1.5 text-[12px] text-[var(--text-primary)]"
              >
                <DropdownMenu.Item
                  onSelect={onNewFolder}
                  className="flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 outline-none hover:bg-[var(--bg-hover)]"
                >
                  <FolderPlus className="h-4 w-4 text-[var(--accent)]" />
                  New Folder
                </DropdownMenu.Item>
                <DropdownMenu.Item
                  onSelect={onNewNotebook}
                  className="flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 outline-none hover:bg-[var(--bg-hover)]"
                >
                  <BookPlus className="h-4 w-4 text-[var(--accent)]" />
                  New Blank Notebook
                </DropdownMenu.Item>
                <DropdownMenu.Item
                  onSelect={onImportPdfs}
                  className="flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 outline-none hover:bg-[var(--bg-hover)]"
                >
                  <FileUp className="h-4 w-4 text-[var(--accent)]" />
                  Import PDF(s)
                </DropdownMenu.Item>
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>
        )}
      </div>
    </div>
  )
}
