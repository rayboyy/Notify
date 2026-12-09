import { useMemo } from 'react'
import { motion } from 'motion/react'
import {
  Clock,
  FolderKanban,
  FolderSync,
  HardDrive,
  Hash,
  Star,
  Trash2
} from 'lucide-react'
import { toast } from 'sonner'
import { useLibraryStore } from '@renderer/stores/libraryStore'
import { useSettingsStore } from '@renderer/stores/settingsStore'
import { useTabsStore } from '@renderer/stores/tabsStore'
import { clearEditorVaultCaches } from '@renderer/stores/editorStore'
import { clearAnnotationVaultCaches, useAnnotationStore } from '@renderer/stores/annotationStore'
import { formatFileSize } from './libraryHelpers'

export function LibrarySidebar() {
  const {
    navMode,
    activeFlag,
    activeTag,
    allNotebooks,
    stats,
    trashItems,
    setNavMode,
    goHome,
    refresh
  } = useLibraryStore()
  const { settings, load } = useSettingsStore()

  const tagCounts = useMemo(() => {
    const map = new Map<string, number>()
    for (const nb of allNotebooks) {
      for (const tag of nb.manifest.tags) {
        map.set(tag, (map.get(tag) ?? 0) + 1)
      }
    }
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1])
  }, [allNotebooks])

  const favoriteCount = useMemo(
    () => allNotebooks.filter((n) => n.manifest.favorite).length,
    [allNotebooks]
  )

  const handleSwitchVault = async () => {
    const picked = await window.notifyAPI.vault.pickFolder()
    if (!picked) return
    await useAnnotationStore.getState().flushAllDirty()
    const res = await window.notifyAPI.vault.initVault(picked)
    if (!res.ok) {
      toast.error(res.error ?? 'Failed to open vault folder')
      return
    }
    useTabsStore.getState().clearTabs()
    clearEditorVaultCaches()
    clearAnnotationVaultCaches()
    await load()
    await goHome()
    await refresh()
    toast.success('Switched local vault', { description: res.vaultPath })
  }

  const navBtn = (active: boolean) =>
    `flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-[13px] font-medium transition-colors ${
      active
        ? 'bg-[var(--accent-soft)] text-[var(--text-primary)]'
        : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
    }`

  return (
    <motion.aside
      initial={{ width: 0, opacity: 0 }}
      animate={{ width: 232, opacity: 1 }}
      exit={{ width: 0, opacity: 0 }}
      transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
      className="h-full shrink-0 overflow-hidden border-r border-[var(--border-subtle)] bg-[var(--bg-surface)]"
    >
      <div className="flex h-full w-[232px] flex-col">
      <div className="flex-1 space-y-5 overflow-y-auto px-3 py-3.5">
        {/* Core Library Views */}
        <div className="space-y-0.5">
          <button
            type="button"
            onClick={() => void setNavMode('browse')}
            className={navBtn(navMode === 'browse')}
          >
            <span className="flex items-center gap-2.5">
              <FolderKanban className="h-4 w-4 text-[var(--accent)]" strokeWidth={1.75} />
              All Files
            </span>
            {stats && (
              <span className="font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
                {stats.pdfCount + stats.notebookCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => void setNavMode('recent')}
            className={navBtn(navMode === 'recent')}
          >
            <span className="flex items-center gap-2.5">
              <Clock className="h-4 w-4 text-[var(--text-secondary)]" strokeWidth={1.75} />
              Recent
            </span>
          </button>

          <button
            type="button"
            onClick={() => void setNavMode('favorites')}
            className={navBtn(navMode === 'favorites')}
          >
            <span className="flex items-center gap-2.5">
              <Star className="h-4 w-4 text-amber-400" strokeWidth={1.75} />
              Favorites
            </span>
            {favoriteCount > 0 && (
              <span className="font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
                {favoriteCount}
              </span>
            )}
          </button>
        </div>

        {/* Revision Flags */}
        <div>
          <p className="mb-1.5 px-2.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Revision Flags
          </p>
          <div className="space-y-0.5">
            {(
              [
                { id: 'red', label: 'Revisit', color: '#f43f5e' },
                { id: 'amber', label: 'Doubt', color: '#f59e0b' },
                { id: 'green', label: 'Mastered', color: '#10b981' }
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => void setNavMode('flag', { flag: f.id })}
                className={navBtn(navMode === 'flag' && activeFlag === f.id)}
              >
                <span className="flex items-center gap-2.5">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: f.color }} />
                  {f.label}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Dynamic Tags */}
        {tagCounts.length > 0 && (
          <div>
            <p className="mb-1.5 px-2.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Tags
            </p>
            <div className="space-y-0.5">
              {tagCounts.map(([tag, count]) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => void setNavMode('tag', { tag })}
                  className={navBtn(navMode === 'tag' && activeTag === tag)}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <Hash className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                    <span className="truncate">{tag}</span>
                  </span>
                  <span className="font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
                    {count}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Trash */}
        <div className="border-t border-[var(--border-subtle)] pt-3">
          <button
            type="button"
            onClick={() => void setNavMode('trash')}
            className={navBtn(navMode === 'trash')}
          >
            <span className="flex items-center gap-2.5">
              <Trash2 className="h-4 w-4 text-[var(--text-secondary)]" strokeWidth={1.75} />
              Trash
            </span>
            {trashItems.length > 0 && (
              <span className="rounded-full bg-[var(--bg-elevated)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-secondary)] tabular-nums">
                {trashItems.length}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Vault Footer */}
      <div className="border-t border-[var(--border-subtle)] p-3">
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-1.5">
              <HardDrive className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" strokeWidth={1.75} />
              <span className="truncate text-[11px] font-semibold text-[var(--text-primary)]">
                {settings.vaultPath?.split(/[\\/]/).filter(Boolean).pop() ?? 'Local Vault'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => void handleSwitchVault()}
              title="Switch Vault Folder"
              className="rounded-md p-1 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              <FolderSync className="h-3.5 w-3.5" />
            </button>
          </div>
          {stats && (
            <p className="mt-1 font-mono text-[10px] text-[var(--text-muted)] tabular-nums">
              {stats.folderCount} {stats.folderCount === 1 ? 'folder' : 'folders'} · {stats.totalPages}{' '}
              {stats.totalPages === 1 ? 'page' : 'pages'} · {formatFileSize(stats.totalBytes)}
            </p>
          )}
        </div>
      </div>
      </div>
    </motion.aside>
  )
}
