import { useEffect, useMemo, useRef, useState, type DragEvent } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Dialog } from 'radix-ui'
import { BookPlus, FileUp, FolderPlus, RotateCcw, Trash2 } from 'lucide-react'
import type { LibraryFolderEntry, LibraryNotebookEntry, MoveItemRef } from '@shared/types'
import {
  folderKey,
  notebookKey,
  useLibraryStore,
  type LibraryCardScale
} from '@renderer/stores/libraryStore'
import { useSettingsStore } from '@renderer/stores/settingsStore'
import { useEditorStore } from '@renderer/stores/editorStore'
import { TRANSITION_VIEW } from '@renderer/lib/motion'
import { LibraryTopBar } from './LibraryTopBar'
import { LibrarySidebar } from './LibrarySidebar'
import { FolderCard } from './FolderCard'
import { NotebookCard } from './NotebookCard'
import { CreateCard } from './CreateCard'
import { LibraryListView } from './LibraryListView'
import { SelectionBar } from './SelectionBar'
import { FolderDialog, MoveDialog, NotebookDialog } from './LibraryModals'
import { CommandPalette } from '../chrome/CommandPalette'
import { formatFileSize, formatShortDate } from './libraryHelpers'

const GRID_COLUMNS: Record<LibraryCardScale, string> = {
  sm: 'grid-cols-[repeat(auto-fill,minmax(138px,1fr))]',
  md: 'grid-cols-[repeat(auto-fill,minmax(172px,1fr))]',
  lg: 'grid-cols-[repeat(auto-fill,minmax(204px,1fr))]'
}

export function LibraryWorkspace() {
  const { settings } = useSettingsStore()
  const openDocument = useEditorStore((s) => s.openDocument)
  const {
    navMode,
    currentPath,
    navDirection,
    folders,
    notebooks,
    allFolders,
    allNotebooks,
    trashItems,
    viewMode,
    cardScale,
    sortBy,
    sortDir,
    searchQuery,
    sidebarOpen,
    selectMode,
    selectedKeys,
    refresh,
    navigateTo,
    goBack,
    goForward,
    toggleSelectKey,
    clearSelection,
    setCommandPaletteOpen,
    createFolder,
    updateFolder,
    createNotebook,
    importPdfPaths,
    pickAndImportPdfs,
    updateNotebook,
    duplicateNotebook,
    moveItems,
    softDeleteItems,
    restoreTrashItem,
    deleteTrashItem,
    emptyTrash
  } = useLibraryStore()

  // Modal state
  const [folderModalOpen, setFolderModalOpen] = useState(false)
  const [editingFolder, setEditingFolder] = useState<LibraryFolderEntry | null>(null)
  const [notebookModalOpen, setNotebookModalOpen] = useState(false)
  const [editingNotebook, setEditingNotebook] = useState<LibraryNotebookEntry | null>(null)
  const [moveTargets, setMoveTargets] = useState<MoveItemRef[] | null>(null)
  const [confirmTrash, setConfirmTrash] = useState<
    | { mode: 'empty' }
    | { mode: 'single'; trashId: string; name: string }
    | null
  >(null)

  // External file drag-drop state
  const [externalDragOver, setExternalDragOver] = useState(false)
  const dragDepthRef = useRef(0)

  // Initial load + live Chokidar File Explorer sync
  useEffect(() => {
    void refresh()
    return window.notifyAPI.vault.onChanged(() => {
      void refresh()
    })
  }, [refresh, settings.vaultPath])

  // Global keyboard & mouse side-button shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.altKey && e.key === 'ArrowLeft') {
        e.preventDefault()
        void goBack()
      } else if (e.altKey && e.key === 'ArrowRight') {
        e.preventDefault()
        void goForward()
      } else if (e.key === 'Escape' && selectedKeys.length > 0) {
        clearSelection()
      }
    }

    const onMouseUp = (e: MouseEvent) => {
      if (e.button === 3) {
        e.preventDefault()
        void goBack()
      } else if (e.button === 4) {
        e.preventDefault()
        void goForward()
      }
    }

    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('mouseup', onMouseUp)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('mouseup', onMouseUp)
    }
  }, [clearSelection, goBack, goForward, selectedKeys.length, setCommandPaletteOpen])

  // Client-side filter & sort
  const { visibleFolders, visibleNotebooks } = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    const mul = sortDir === 'asc' ? 1 : -1

    const fList = folders
      .filter((f) => !q || f.name.toLowerCase().includes(q))
      .sort((a, b) => {
        if (sortBy === 'modified') return a.meta.updatedAt.localeCompare(b.meta.updatedAt) * mul
        if (sortBy === 'created') return a.meta.createdAt.localeCompare(b.meta.createdAt) * mul
        return a.name.localeCompare(b.name, undefined, { numeric: true }) * mul
      })

    const nList = notebooks
      .filter(
        (n) =>
          !q ||
          n.title.toLowerCase().includes(q) ||
          n.manifest.tags.some((t) => t.toLowerCase().includes(q))
      )
      .sort((a, b) => {
        if (sortBy === 'modified')
          return a.manifest.updatedAt.localeCompare(b.manifest.updatedAt) * mul
        if (sortBy === 'created')
          return a.manifest.createdAt.localeCompare(b.manifest.createdAt) * mul
        if (sortBy === 'pages') return (a.pageCount - b.pageCount) * mul
        if (sortBy === 'size') return (a.sizeBytes - b.sizeBytes) * mul
        return a.title.localeCompare(b.title, undefined, { numeric: true }) * mul
      })

    return { visibleFolders: fList, visibleNotebooks: nList }
  }, [folders, notebooks, searchQuery, sortBy, sortDir])

  const selectedMoveRefs = useMemo<MoveItemRef[]>(() => {
    const refs: MoveItemRef[] = []
    for (const key of selectedKeys) {
      if (key.startsWith('folder:')) {
        const rel = key.slice('folder:'.length)
        const f = visibleFolders.find((x) => x.relPath === rel)
        if (f) refs.push({ kind: 'folder', relDir: f.parentRelPath, entryName: f.name })
      } else if (key.startsWith('nb:')) {
        const id = key.slice('nb:'.length)
        const n = visibleNotebooks.find((x) => x.id === id)
        if (n) {
          refs.push({
            kind: n.kind,
            relDir: n.relDir,
            entryName: n.entryFileName,
            notebookId: n.id
          })
        }
      }
    }
    return refs
  }, [selectedKeys, visibleFolders, visibleNotebooks])

  const selectedNotebooks = useMemo(
    () => visibleNotebooks.filter((n) => selectedKeys.includes(notebookKey(n.id))),
    [selectedKeys, visibleNotebooks]
  )

  // External Explorer drag-and-drop handlers
  const handleDragEnter = (e: DragEvent<HTMLDivElement>) => {
    if (e.dataTransfer.types.includes('Files')) {
      e.preventDefault()
      dragDepthRef.current += 1
      setExternalDragOver(true)
    }
  }

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    if (e.dataTransfer.types.includes('Files')) {
      dragDepthRef.current = Math.max(0, dragDepthRef.current - 1)
      if (dragDepthRef.current === 0) {
        setExternalDragOver(false)
      }
    }
  }

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    if (e.dataTransfer.types.includes('Files')) {
      e.preventDefault()
      e.dataTransfer.dropEffect = 'copy'
    }
  }

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    dragDepthRef.current = 0
    setExternalDragOver(false)
    if (!e.dataTransfer.files || e.dataTransfer.files.length === 0) return
    e.preventDefault()
    const paths: string[] = []
    for (const file of Array.from(e.dataTransfer.files)) {
      try {
        const p = window.notifyAPI.vault.getPathForFile(file)
        if (p) paths.push(p)
      } catch {
        // ignore
      }
    }
    if (paths.length > 0) {
      void importPdfPaths(paths)
    }
  }

  const openCreateFolder = () => {
    setEditingFolder(null)
    setFolderModalOpen(true)
  }

  const openCreateNotebook = () => {
    setEditingNotebook(null)
    setNotebookModalOpen(true)
  }

  const openEditNotebook = (nb: LibraryNotebookEntry) => {
    setEditingNotebook(nb)
    setNotebookModalOpen(true)
  }

  const handleRevealCurrentFolder = () => {
    if (!settings.vaultPath) return
    void window.notifyAPI.vault.revealInExplorer(currentPath || settings.vaultPath)
  }

  const isEmpty = visibleFolders.length === 0 && visibleNotebooks.length === 0

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
      className="absolute inset-0 flex h-full w-full overflow-hidden"
      onDragEnter={handleDragEnter}
      onDragLeave={handleDragLeave}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
    >
      {/* Collapsible Left Sidebar */}
      <AnimatePresence initial={false}>{sidebarOpen && <LibrarySidebar />}</AnimatePresence>

      {/* Main Content Area */}
      <div className="relative flex min-w-0 flex-1 flex-col overflow-hidden">
        <LibraryTopBar
          onNewFolder={openCreateFolder}
          onNewNotebook={openCreateNotebook}
          onImportPdfs={() => void pickAndImportPdfs()}
        />

        <div className="relative flex-1 overflow-y-auto px-6 py-6">
          <AnimatePresence mode="wait" initial={false}>
            {navMode === 'trash' ? (
              <motion.div
                key="trash-view"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={TRANSITION_VIEW}
                className="mx-auto max-w-4xl space-y-4"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-[16px] font-semibold text-[var(--text-primary)]">
                      Local Trash
                    </h2>
                    <p className="text-[12px] text-[var(--text-secondary)]">
                      Items moved to trash remain recoverable until you permanently delete them.
                    </p>
                  </div>
                  {trashItems.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setConfirmTrash({ mode: 'empty' })}
                      className="flex cursor-pointer items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2 text-[12px] font-semibold text-rose-400 transition-colors hover:bg-rose-500/20"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Empty Trash
                    </button>
                  )}
                </div>

                {trashItems.length === 0 ? (
                  <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--border-subtle)] py-16 text-center">
                    <Trash2 className="h-9 w-9 text-[var(--text-muted)]" strokeWidth={1.4} />
                    <p className="mt-3 text-[14px] font-semibold text-[var(--text-primary)]">
                      Trash is empty
                    </p>
                    <p className="mt-1 text-[12px] text-[var(--text-secondary)]">
                      Deleted folders and notebooks will appear here for safe recovery.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-[var(--border-subtle)] overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/80">
                    {trashItems.map((item) => (
                      <div
                        key={item.trashId}
                        className="flex items-center justify-between gap-4 px-4 py-3"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-[13px] font-semibold text-[var(--text-primary)]">
                            {item.name}
                          </p>
                          <p className="mt-0.5 font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
                            {item.kind.toUpperCase()} · From /{item.originalRelDir || 'Root'} ·{' '}
                            {formatFileSize(item.sizeBytes)} · Deleted{' '}
                            {formatShortDate(item.deletedAt)}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          <button
                            type="button"
                            onClick={() => void restoreTrashItem(item.trashId)}
                            className="flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-[12px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-active)]"
                          >
                            <RotateCcw className="h-3.5 w-3.5 text-[var(--accent)]" />
                            Restore
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmTrash({ mode: 'single', trashId: item.trashId, name: item.name })
                            }
                            className="cursor-pointer rounded-lg p-1.5 text-rose-400 hover:bg-rose-500/15"
                            title="Delete Permanently"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </motion.div>
            ) : (
              <motion.div
                key={`${navMode}:${currentPath}`}
                initial={{ opacity: 0, x: navDirection * 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: navDirection * -20 }}
                transition={TRANSITION_VIEW}
              >
                {isEmpty && navMode === 'browse' && !searchQuery ? (
                  <div className="mx-auto mt-10 flex max-w-lg flex-col items-center rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)]/50 px-8 py-12 text-center">
                    <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)]">
                      <FolderPlus className="h-6 w-6" strokeWidth={1.75} />
                    </div>
                    <h2 className="mt-4 text-[17px] font-semibold text-[var(--text-primary)]">
                      {currentPath ? 'This folder is empty' : 'Your Notify Library is ready'}
                    </h2>
                    <p className="mt-1.5 text-[13px] leading-relaxed text-[var(--text-secondary)]">
                      Create colored folders, start a blank doodle notebook, or drag &amp; drop PDF
                      files right onto this window.
                    </p>
                    <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
                      <button
                        type="button"
                        onClick={openCreateFolder}
                        className="flex items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3.5 py-2 text-[12px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-active)]"
                      >
                        <FolderPlus className="h-3.5 w-3.5 text-[var(--accent)]" />
                        New Folder
                      </button>
                      <button
                        type="button"
                        onClick={openCreateNotebook}
                        className="flex items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3.5 py-2 text-[12px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-active)]"
                      >
                        <BookPlus className="h-3.5 w-3.5 text-[var(--accent)]" />
                        New Notebook
                      </button>
                      <button
                        type="button"
                        onClick={() => void pickAndImportPdfs()}
                        className="flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 py-2 text-[12px] font-semibold text-[var(--accent-fg)] hover:opacity-90"
                      >
                        <FileUp className="h-3.5 w-3.5" />
                        Import PDFs
                      </button>
                    </div>
                  </div>
                ) : isEmpty ? (
                  <div className="py-20 text-center">
                    <p className="text-[14px] font-semibold text-[var(--text-primary)]">
                      No matching items
                    </p>
                    <p className="mt-1 text-[12px] text-[var(--text-secondary)]">
                      Try clearing your search filter or switching sections in the sidebar.
                    </p>
                  </div>
                ) : viewMode === 'list' ? (
                  <LibraryListView
                    folders={visibleFolders}
                    notebooks={visibleNotebooks}
                    selectedKeys={selectedKeys}
                    selectMode={selectMode}
                    onOpenFolder={(f) => void navigateTo(f.relPath)}
                    onEditFolder={(f) => {
                      setEditingFolder(f)
                      setFolderModalOpen(true)
                    }}
                    onDeleteFolder={(f) =>
                      void softDeleteItems([
                        { kind: 'folder', relDir: f.parentRelPath, entryName: f.name }
                      ])
                    }
                    onOpenNotebook={(nb) => void openDocument(nb)}
                    onEditNotebook={openEditNotebook}
                    onToggleFavorite={(nb) =>
                      void updateNotebook(nb.relDir, nb.id, { favorite: !nb.manifest.favorite })
                    }
                    onDeleteNotebook={(nb) =>
                      void softDeleteItems([
                        {
                          kind: nb.kind,
                          relDir: nb.relDir,
                          entryName: nb.entryFileName,
                          notebookId: nb.id
                        }
                      ])
                    }
                    onToggleSelect={toggleSelectKey}
                  />
                ) : (
                  <div className={`grid items-end gap-2 ${GRID_COLUMNS[cardScale]}`}>
                    {visibleFolders.map((folder, idx) => {
                      const key = folderKey(folder.relPath)
                      return (
                        <FolderCard
                          key={key}
                          folder={folder}
                          scale={cardScale}
                          index={idx}
                          selected={selectedKeys.includes(key)}
                          selectMode={selectMode}
                          onOpen={() => void navigateTo(folder.relPath)}
                          onToggleSelect={() => toggleSelectKey(key)}
                          onEdit={() => {
                            setEditingFolder(folder)
                            setFolderModalOpen(true)
                          }}
                          onMove={() =>
                            setMoveTargets([
                              { kind: 'folder', relDir: folder.parentRelPath, entryName: folder.name }
                            ])
                          }
                          onReveal={() =>
                            void window.notifyAPI.vault.revealInExplorer(folder.relPath)
                          }
                          onDelete={() =>
                            void softDeleteItems([
                              { kind: 'folder', relDir: folder.parentRelPath, entryName: folder.name }
                            ])
                          }
                          onDropItems={(items, dest) => void moveItems(items, dest)}
                        />
                      )
                    })}

                    {visibleNotebooks.map((nb, idx) => {
                      const key = notebookKey(nb.id)
                      return (
                        <NotebookCard
                          key={key}
                          notebook={nb}
                          scale={cardScale}
                          index={visibleFolders.length + idx}
                          selected={selectedKeys.includes(key)}
                          selectMode={selectMode}
                          onOpen={() => void openDocument(nb)}
                          onToggleSelect={() => toggleSelectKey(key)}
                          onEdit={() => openEditNotebook(nb)}
                          onToggleFavorite={() =>
                            void updateNotebook(nb.relDir, nb.id, {
                              favorite: !nb.manifest.favorite
                            })
                          }
                          onSetFlag={(flag) => void updateNotebook(nb.relDir, nb.id, { flag })}
                          onDuplicate={() => void duplicateNotebook(nb.relDir, nb.id)}
                          onMove={() =>
                            setMoveTargets([
                              {
                                kind: nb.kind,
                                relDir: nb.relDir,
                                entryName: nb.entryFileName,
                                notebookId: nb.id
                              }
                            ])
                          }
                          onReveal={() =>
                            void window.notifyAPI.vault.revealInExplorer(
                              nb.relDir || settings.vaultPath!
                            )
                          }
                          onDelete={() =>
                            void softDeleteItems([
                              {
                                kind: nb.kind,
                                relDir: nb.relDir,
                                entryName: nb.entryFileName,
                                notebookId: nb.id
                              }
                            ])
                          }
                        />
                      )
                    })}

                    {navMode === 'browse' && (
                      <CreateCard
                        scale={cardScale}
                        onNewFolder={openCreateFolder}
                        onNewNotebook={openCreateNotebook}
                        onImportPdfs={() => void pickAndImportPdfs()}
                        onRevealFolder={handleRevealCurrentFolder}
                      />
                    )}
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* Multi-select Floating Bottom Action Bar */}
      <AnimatePresence>
        {selectedKeys.length > 0 && (
          <SelectionBar
            count={selectedKeys.length}
            hasNotebooks={selectedNotebooks.length > 0}
            onMove={() => setMoveTargets(selectedMoveRefs)}
            onFavorite={() => {
              void Promise.all(
                selectedNotebooks.map((nb) =>
                  updateNotebook(nb.relDir, nb.id, { favorite: !nb.manifest.favorite })
                )
              )
            }}
            onDelete={() => void softDeleteItems(selectedMoveRefs)}
            onClear={clearSelection}
          />
        )}
      </AnimatePresence>

      {/* External File Explorer Drag-and-Drop Overlay */}
      <AnimatePresence>
        {externalDragOver && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="pointer-events-none fixed inset-4 top-14 z-50 flex items-center justify-center rounded-3xl border-2 border-dashed border-[var(--accent)] bg-[var(--bg-canvas)]/80 backdrop-blur-md"
          >
            <div className="text-center">
              <FileUp className="mx-auto h-10 w-10 text-[var(--accent)]" strokeWidth={1.75} />
              <p className="mt-3 text-[17px] font-semibold text-[var(--text-primary)]">
                Drop PDF files to import
              </p>
              <p className="mt-1 font-mono text-[12px] text-[var(--text-secondary)]">
                Target: /{currentPath || 'Library Root'}
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Modals & Command Palette */}
      <FolderDialog
        open={folderModalOpen}
        editingFolder={editingFolder}
        onClose={() => setFolderModalOpen(false)}
        onSubmit={async ({ name, color, icon }) => {
          if (editingFolder) {
            await updateFolder(editingFolder.relPath, { name, color, icon })
          } else {
            await createFolder(name, { color, icon })
          }
        }}
      />

      <NotebookDialog
        open={notebookModalOpen}
        editingNotebook={editingNotebook}
        onClose={() => setNotebookModalOpen(false)}
        onDuplicate={
          editingNotebook
            ? async () => {
                await duplicateNotebook(editingNotebook.relDir, editingNotebook.id)
              }
            : undefined
        }
        onSubmit={async (data) => {
          if (editingNotebook) {
            await updateNotebook(editingNotebook.relDir, editingNotebook.id, {
              title: data.title,
              cover: data.cover,
              defaultTemplate: data.defaultTemplate,
              defaultPaperColor: data.defaultPaperColor,
              tags: data.tags,
              favorite: data.favorite,
              flag: data.flag
            })
          } else {
            const created = await createNotebook({
              title: data.title,
              cover: data.cover,
              defaultTemplate: data.defaultTemplate,
              defaultPaperColor: data.defaultPaperColor,
              pageSize: data.pageSize
            })
            if (created && (data.tags.length > 0 || data.favorite || data.flag !== 'none')) {
              await updateNotebook(created.relDir, created.id, {
                tags: data.tags,
                favorite: data.favorite,
                flag: data.flag
              })
            }
          }
        }}
      />

      <MoveDialog
        open={moveTargets !== null}
        itemCount={moveTargets?.length ?? 0}
        allFolders={allFolders}
        onClose={() => setMoveTargets(null)}
        onMove={async (dest) => {
          if (moveTargets) {
            await moveItems(moveTargets, dest)
          }
        }}
      />

      <Dialog.Root
        open={confirmTrash !== null}
        onOpenChange={(o) => {
          if (!o) setConfirmTrash(null)
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-black/50" />
          <Dialog.Content asChild>
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
              <div className="notify-material w-full max-w-[380px] rounded-2xl p-5 shadow-2xl outline-none">
                <Dialog.Title className="text-[15px] font-semibold text-[var(--text-primary)]">
                  {confirmTrash?.mode === 'empty'
                    ? 'Empty Trash permanently?'
                    : 'Delete permanently?'}
                </Dialog.Title>
                <Dialog.Description className="mt-1.5 text-[12.5px] leading-relaxed text-[var(--text-secondary)]">
                  {confirmTrash?.mode === 'empty'
                    ? `All ${trashItems.length} ${trashItems.length === 1 ? 'item' : 'items'} in Trash will be permanently removed from disk. This cannot be undone.`
                    : `"${confirmTrash?.name ?? ''}" will be permanently removed from disk. This cannot be undone.`}
                </Dialog.Description>
                <div className="mt-5 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmTrash(null)}
                    className="cursor-pointer rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2 text-[12px] font-semibold text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const action = confirmTrash
                      setConfirmTrash(null)
                      if (!action) return
                      if (action.mode === 'empty') {
                        void emptyTrash()
                      } else {
                        void deleteTrashItem(action.trashId)
                      }
                    }}
                    className="cursor-pointer rounded-xl bg-rose-600 px-3.5 py-2 text-[12px] font-semibold text-white transition-colors hover:bg-rose-500"
                  >
                    {confirmTrash?.mode === 'empty' ? 'Empty Trash' : 'Delete Permanently'}
                  </button>
                </div>
              </div>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      <CommandPalette
        onNewFolder={openCreateFolder}
        onNewNotebook={openCreateNotebook}
        onImportPdfs={() => void pickAndImportPdfs()}
        onOpenNotebook={(id) => {
          const found = allNotebooks.find((n) => n.id === id)
          if (found) void openDocument(found)
        }}
      />
    </motion.div>
  )
}
