import { Check, Edit3, Folder, FileText, BookOpen, Star, Trash2 } from 'lucide-react'
import type { LibraryFolderEntry, LibraryNotebookEntry } from '@shared/types'
import { folderKey, notebookKey } from '@renderer/stores/libraryStore'
import { formatFileSize, formatShortDate } from './libraryHelpers'

interface LibraryListViewProps {
  folders: LibraryFolderEntry[]
  notebooks: LibraryNotebookEntry[]
  selectedKeys: string[]
  selectMode: boolean
  onOpenFolder: (f: LibraryFolderEntry) => void
  onEditFolder: (f: LibraryFolderEntry) => void
  onDeleteFolder: (f: LibraryFolderEntry) => void
  onOpenNotebook: (nb: LibraryNotebookEntry) => void
  onEditNotebook: (nb: LibraryNotebookEntry) => void
  onToggleFavorite: (nb: LibraryNotebookEntry) => void
  onDeleteNotebook: (nb: LibraryNotebookEntry) => void
  onToggleSelect: (key: string) => void
}

export function LibraryListView({
  folders,
  notebooks,
  selectedKeys,
  selectMode,
  onOpenFolder,
  onEditFolder,
  onDeleteFolder,
  onOpenNotebook,
  onEditNotebook,
  onToggleFavorite,
  onDeleteNotebook,
  onToggleSelect
}: LibraryListViewProps) {
  return (
    <div className="overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/75">
      <table className="w-full border-collapse text-left text-[13px]">
        <thead>
          <tr className="border-b border-[var(--border-subtle)] text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            {selectMode && <th className="w-10 px-3 py-2.5" />}
            <th className="px-4 py-2.5">Name</th>
            <th className="w-24 px-3 py-2.5">Type</th>
            <th className="w-24 px-3 py-2.5 text-right">Pages</th>
            <th className="w-24 px-3 py-2.5 text-right">Size</th>
            <th className="w-28 px-3 py-2.5 text-right">Modified</th>
            <th className="w-24 px-3 py-2.5 text-right">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--border-subtle)]">
          {folders.map((folder) => {
            const key = folderKey(folder.relPath)
            const selected = selectedKeys.includes(key)
            return (
              <tr
                key={key}
                onClick={(e) => {
                  if (selectMode || e.ctrlKey || e.metaKey) onToggleSelect(key)
                  else onOpenFolder(folder)
                }}
                className={`cursor-pointer transition-colors ${
                  selected ? 'bg-[var(--accent-soft)]' : 'hover:bg-[var(--bg-hover)]'
                }`}
              >
                {selectMode && (
                  <td className="px-3 py-2.5">
                    <span
                      className={`flex h-4.5 w-4.5 items-center justify-center rounded border ${
                        selected
                          ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
                          : 'border-[var(--border-strong)]'
                      }`}
                    >
                      {selected && <Check className="h-3 w-3" strokeWidth={2.5} />}
                    </span>
                  </td>
                )}
                <td className="px-4 py-2.5 font-medium text-[var(--text-primary)]">
                  <div className="flex items-center gap-2.5">
                    <Folder
                      className="h-4 w-4 shrink-0"
                      style={{
                        color: folder.meta.color ?? '#5b7cfa',
                        fill: folder.meta.color ?? '#5b7cfa'
                      }}
                    />
                    <span className="truncate">{folder.name}</span>
                  </div>
                </td>
                <td className="px-3 py-2.5 text-[12px] text-[var(--text-secondary)]">Folder</td>
                <td className="px-3 py-2.5 text-right font-mono text-[12px] text-[var(--text-muted)] tabular-nums">
                  {folder.itemCount} items
                </td>
                <td className="px-3 py-2.5 text-right font-mono text-[12px] text-[var(--text-muted)]">
                  —
                </td>
                <td className="px-3 py-2.5 text-right font-mono text-[12px] text-[var(--text-muted)] tabular-nums">
                  {formatShortDate(folder.meta.updatedAt)}
                </td>
                <td className="px-3 py-2.5 text-right" onClick={(e) => e.stopPropagation()}>
                  <div className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onEditFolder(folder)}
                      title="Edit Folder"
                      className="rounded-md p-1 text-[var(--text-muted)] hover:bg-[var(--bg-active)] hover:text-[var(--text-primary)]"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteFolder(folder)}
                      title="Move to Trash"
                      className="rounded-md p-1 text-[var(--text-muted)] hover:bg-rose-500/15 hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </td>
              </tr>
            )
          })}

          {notebooks.map((nb) => {
            const key = notebookKey(nb.id)
            const selected = selectedKeys.includes(key)
            return (
              <tr
                key={key}
                onClick={(e) => {
                  if (selectMode || e.ctrlKey || e.metaKey) onToggleSelect(key)
                  else onOpenNotebook(nb)
                }}
                className={`cursor-pointer transition-colors ${
                  selected ? 'bg-[var(--accent-soft)]' : 'hover:bg-[var(--bg-hover)]'
                }`}
              >
                {selectMode && (
                  <td className="px-3 py-2.5">
                    <span
                      className={`flex h-4.5 w-4.5 items-center justify-center rounded border ${
                        selected
                          ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
                          : 'border-[var(--border-strong)]'
                      }`}
                    >
                      {selected && <Check className="h-3 w-3" strokeWidth={2.5} />}
                    </span>
                  </td>
                )}
                <td className="px-4 py-2.5 font-medium text-[var(--text-primary)]">
                  <div className="flex items-center gap-2.5">
                    {nb.kind === 'pdf' ? (
                      <FileText className="h-4 w-4 shrink-0 text-rose-400" strokeWidth={1.75} />
                    ) : (
                      <BookOpen className="h-4 w-4 shrink-0 text-[var(--accent)]" strokeWidth={1.75} />
                    )}
                    <span className="truncate">{nb.title}</span>
                  </div>
                </td>
                <td className="px-3 py-2.5 text-[12px] text-[var(--text-secondary)]">
                  {nb.kind === 'pdf' ? 'PDF' : 'Notebook'}
                </td>
                <td className="px-3 py-2.5 text-right font-mono text-[12px] text-[var(--text-muted)] tabular-nums">
                  {nb.pageCount}
                </td>
                <td className="px-3 py-2.5 text-right font-mono text-[12px] text-[var(--text-muted)] tabular-nums">
                  {formatFileSize(nb.sizeBytes)}
                </td>
                <td className="px-3 py-2.5 text-right font-mono text-[12px] text-[var(--text-muted)] tabular-nums">
                  {formatShortDate(nb.manifest.updatedAt)}
                </td>
                <td className="px-3 py-2.5 text-right" onClick={(e) => e.stopPropagation()}>
                  <div className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onToggleFavorite(nb)}
                      title="Toggle Favorite"
                      className="rounded-md p-1 text-[var(--text-muted)] hover:bg-[var(--bg-active)]"
                    >
                      <Star
                        className={`h-3.5 w-3.5 ${
                          nb.manifest.favorite ? 'fill-amber-400 text-amber-400' : ''
                        }`}
                      />
                    </button>
                    <button
                      type="button"
                      onClick={() => onEditNotebook(nb)}
                      title="Edit Book"
                      className="rounded-md p-1 text-[var(--text-muted)] hover:bg-[var(--bg-active)] hover:text-[var(--text-primary)]"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteNotebook(nb)}
                      title="Move to Trash"
                      className="rounded-md p-1 text-[var(--text-muted)] hover:bg-rose-500/15 hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
