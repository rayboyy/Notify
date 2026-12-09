import { useMemo, useState } from 'react'
import { Command } from 'cmdk'
import { Dialog } from 'radix-ui'
import Fuse from 'fuse.js'
import { motion } from 'motion/react'
import {
  BookOpen,
  BookPlus,
  FileText,
  FileUp,
  Folder,
  FolderOpen,
  FolderPlus,
  Palette,
  Search
} from 'lucide-react'
import { THEME_META } from '@shared/settingsSchema'
import { useLibraryStore } from '@renderer/stores/libraryStore'
import { useSettingsStore } from '@renderer/stores/settingsStore'
import { TRANSITION_MODAL } from '@renderer/lib/motion'

interface CommandPaletteProps {
  onNewFolder: () => void
  onNewNotebook: () => void
  onImportPdfs: () => void
  onOpenNotebook: (notebookId: string) => void
}

export function CommandPalette({
  onNewFolder,
  onNewNotebook,
  onImportPdfs,
  onOpenNotebook
}: CommandPaletteProps) {
  const {
    commandPaletteOpen,
    setCommandPaletteOpen,
    allFolders,
    allNotebooks,
    navigateTo
  } = useLibraryStore()
  const { settings, setTheme } = useSettingsStore()
  const [query, setQuery] = useState('')

  const folderFuse = useMemo(
    () => new Fuse(allFolders, { keys: ['name', 'relPath'], threshold: 0.35 }),
    [allFolders]
  )
  const notebookFuse = useMemo(
    () =>
      new Fuse(allNotebooks, {
        keys: ['title', 'relDir', 'manifest.tags'],
        threshold: 0.35
      }),
    [allNotebooks]
  )

  const matchedFolders = query.trim()
    ? folderFuse.search(query).map((r) => r.item).slice(0, 6)
    : allFolders.slice(0, 5)
  const matchedNotebooks = query.trim()
    ? notebookFuse.search(query).map((r) => r.item).slice(0, 8)
    : allNotebooks.slice(0, 6)

  const close = () => {
    setCommandPaletteOpen(false)
    setQuery('')
  }

  return (
    <Dialog.Root
      open={commandPaletteOpen}
      onOpenChange={(o) => {
        if (!o) close()
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs" />
        <Dialog.Content asChild>
          <div
            className="fixed inset-0 z-50 flex items-start justify-center pt-[14vh] outline-none"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) close()
            }}
          >
            <Dialog.Title className="sr-only">Command Palette</Dialog.Title>
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={TRANSITION_MODAL}
              className="notify-glass w-full max-w-[560px] overflow-hidden rounded-2xl"
            >
              <Command shouldFilter={false} className="flex flex-col">
                <div className="flex items-center gap-2.5 border-b border-[var(--border-subtle)] px-4 py-3">
                  <Search className="h-4 w-4 text-[var(--accent)]" strokeWidth={1.75} />
                  <Command.Input
                    autoFocus
                    value={query}
                    onValueChange={setQuery}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') close()
                    }}
                    placeholder="Search folders, PDFs, notebooks, tags, or run an action..."
                    className="w-full bg-transparent text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
                  />
                  <kbd className="rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-muted)]">
                    ESC
                  </kbd>
                </div>

              <Command.List className="max-h-[380px] overflow-y-auto p-2 text-[13px]">
                {matchedNotebooks.length > 0 && (
                  <Command.Group
                    heading="Notebooks & PDFs"
                    className="[&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wider [&_[cmdk-group-heading]]:text-[var(--text-muted)]"
                  >
                    {matchedNotebooks.map((nb) => (
                      <Command.Item
                        key={nb.id}
                        value={nb.id}
                        onSelect={() => {
                          close()
                          onOpenNotebook(nb.id)
                        }}
                        className="flex cursor-pointer items-center justify-between rounded-xl px-2.5 py-2 text-[var(--text-primary)] aria-selected:bg-[var(--accent-soft)]"
                      >
                        <span className="flex min-w-0 items-center gap-2.5">
                          {nb.kind === 'pdf' ? (
                            <FileText className="h-4 w-4 shrink-0 text-rose-400" />
                          ) : (
                            <BookOpen className="h-4 w-4 shrink-0 text-[var(--accent)]" />
                          )}
                          <span className="truncate font-medium">{nb.title}</span>
                          {nb.relDir && (
                            <span className="truncate text-[11px] text-[var(--text-muted)]">
                              in {nb.relDir}
                            </span>
                          )}
                        </span>
                        <span className="ml-2 shrink-0 font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
                          {nb.pageCount}p
                        </span>
                      </Command.Item>
                    ))}
                  </Command.Group>
                )}

                {matchedFolders.length > 0 && (
                  <Command.Group
                    heading="Folders"
                    className="mt-1 [&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wider [&_[cmdk-group-heading]]:text-[var(--text-muted)]"
                  >
                    {matchedFolders.map((f) => (
                      <Command.Item
                        key={f.relPath}
                        value={f.relPath}
                        onSelect={() => {
                          close()
                          void navigateTo(f.relPath)
                        }}
                        className="flex cursor-pointer items-center justify-between rounded-xl px-2.5 py-2 text-[var(--text-primary)] aria-selected:bg-[var(--accent-soft)]"
                      >
                        <span className="flex min-w-0 items-center gap-2.5">
                          <Folder
                            className="h-4 w-4 shrink-0"
                            style={{
                              color: f.meta.color ?? '#5b7cfa',
                              fill: f.meta.color ?? '#5b7cfa'
                            }}
                          />
                          <span className="truncate font-medium">{f.name}</span>
                        </span>
                        <span className="font-mono text-[11px] text-[var(--text-muted)]">
                          {f.relPath}
                        </span>
                      </Command.Item>
                    ))}
                  </Command.Group>
                )}

                <Command.Group
                  heading="Quick Actions"
                  className="mt-1 [&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wider [&_[cmdk-group-heading]]:text-[var(--text-muted)]"
                >
                  <Command.Item
                    value="action-new-folder"
                    onSelect={() => {
                      close()
                      onNewFolder()
                    }}
                    className="flex cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2 text-[var(--text-primary)] aria-selected:bg-[var(--accent-soft)]"
                  >
                    <FolderPlus className="h-4 w-4 text-[var(--accent)]" />
                    Create New Folder
                  </Command.Item>
                  <Command.Item
                    value="action-new-notebook"
                    onSelect={() => {
                      close()
                      onNewNotebook()
                    }}
                    className="flex cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2 text-[var(--text-primary)] aria-selected:bg-[var(--accent-soft)]"
                  >
                    <BookPlus className="h-4 w-4 text-[var(--accent)]" />
                    Create New Blank Notebook
                  </Command.Item>
                  <Command.Item
                    value="action-import-pdf"
                    onSelect={() => {
                      close()
                      onImportPdfs()
                    }}
                    className="flex cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2 text-[var(--text-primary)] aria-selected:bg-[var(--accent-soft)]"
                  >
                    <FileUp className="h-4 w-4 text-[var(--accent)]" />
                    Import PDF Files...
                  </Command.Item>
                  {settings.vaultPath && (
                    <Command.Item
                      value="action-open-explorer"
                      onSelect={() => {
                        close()
                        void window.notifyAPI.vault.revealInExplorer(settings.vaultPath!)
                      }}
                      className="flex cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2 text-[var(--text-primary)] aria-selected:bg-[var(--accent-soft)]"
                    >
                      <FolderOpen className="h-4 w-4 text-[var(--text-secondary)]" />
                      Open Vault in Windows File Explorer
                    </Command.Item>
                  )}
                  {THEME_META.map((t) => (
                    <Command.Item
                      key={t.id}
                      value={`theme-${t.id}`}
                      onSelect={() => {
                        close()
                        void setTheme(t.id)
                      }}
                      className="flex cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2 text-[var(--text-primary)] aria-selected:bg-[var(--accent-soft)]"
                    >
                      <Palette className="h-4 w-4 text-[var(--text-secondary)]" />
                      Switch Theme to {t.label}
                    </Command.Item>
                  ))}
                </Command.Group>
              </Command.List>
            </Command>
          </motion.div>
        </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
