import { useEffect, useState } from 'react'
import { motion } from 'motion/react'
import { Check, FolderOpen, FolderSync, HardDrive, Sparkles } from 'lucide-react'
import { toast } from 'sonner'
import { ACCENT_META, THEME_META } from '@shared/settingsSchema'
import type { VaultStats } from '@shared/types'
import { useSettingsStore } from '@renderer/stores/settingsStore'
import { SPRING_SNAPPY, TRANSITION_VIEW } from '@renderer/lib/motion'

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function ShellHome() {
  const { settings, load, setTheme, setAccent, setMica, setReduceAnimations } = useSettingsStore()
  const [stats, setStats] = useState<VaultStats | null>(null)
  const versions = window.notifyAPI.versions

  useEffect(() => {
    const refresh = () => {
      void window.notifyAPI.vault
        .getStats()
        .then(setStats)
        .catch(() => setStats(null))
    }
    refresh()
    return window.notifyAPI.vault.onChanged(() => {
      refresh()
    })
  }, [settings.vaultPath])

  const handleOpenInExplorer = async () => {
    if (!settings.vaultPath) return
    const ok = await window.notifyAPI.vault.revealInExplorer(settings.vaultPath)
    if (!ok) {
      toast.error('Could not open vault folder in File Explorer')
    }
  }

  const handleSwitchVault = async () => {
    const picked = await window.notifyAPI.vault.pickFolder()
    if (!picked) return
    const res = await window.notifyAPI.vault.initVault(picked)
    if (!res.ok) {
      toast.error(res.error ?? 'Failed to open selected vault folder')
      return
    }
    await load()
    toast.success('Switched Notify library vault', { description: res.vaultPath })
  }

  const handleSelectRecent = async (vaultPath: string) => {
    if (vaultPath === settings.vaultPath) return
    const res = await window.notifyAPI.vault.initVault(vaultPath)
    if (!res.ok) {
      toast.error(res.error ?? 'Unable to open vault folder')
      return
    }
    await load()
    toast.success('Switched Notify library vault', { description: res.vaultPath })
  }

  return (
    <motion.main
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      transition={TRANSITION_VIEW}
      className="relative z-10 flex h-full w-full flex-col items-center justify-center overflow-y-auto p-8"
    >
      <div className="w-full max-w-[740px] space-y-5">
        {/* Vault Card */}
        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/90 p-6 shadow-[var(--shadow-card)] backdrop-blur-md">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
                <HardDrive className="h-5 w-5" strokeWidth={1.75} />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-[18px] font-semibold tracking-tight text-[var(--text-primary)]">
                    Local Notify Vault Synced
                  </h1>
                  <span className="rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--accent)]">
                    Live Watcher
                  </span>
                </div>
                <p className="mt-1 font-mono text-[12px] text-[var(--text-secondary)]">
                  {settings.vaultPath}
                </p>
                {stats && (
                  <p className="mt-2 font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
                    {stats.folderCount} folders · {stats.pdfCount} PDFs · {stats.notebookCount}{' '}
                    notebooks · {stats.totalPages} pages · {formatBytes(stats.totalBytes)}
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleOpenInExplorer()}
                className="flex items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3.5 py-2 text-[12px] font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-active)]"
              >
                <FolderOpen className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={1.75} />
                Open in Explorer
              </button>
              <button
                type="button"
                onClick={() => void handleSwitchVault()}
                className="flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-3.5 py-2 text-[12px] font-semibold text-[var(--accent-fg)] transition-opacity hover:opacity-90"
              >
                <FolderSync className="h-3.5 w-3.5" strokeWidth={2} />
                Switch Vault
              </button>
            </div>
          </div>

          {settings.recentVaults.length > 1 && (
            <div className="mt-4 border-t border-[var(--border-subtle)] pt-3.5">
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Recent Vaults
              </p>
              <div className="flex flex-wrap gap-1.5">
                {settings.recentVaults.map((v) => {
                  const active = v === settings.vaultPath
                  return (
                    <button
                      key={v}
                      type="button"
                      onClick={() => void handleSelectRecent(v)}
                      className={`rounded-lg border px-2.5 py-1 font-mono text-[11px] transition-colors ${
                        active
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {v}
                    </button>
                  )
                })}
              </div>
            </div>
          )}
        </section>

        {/* Live Theme & Motion Playground */}
        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/90 p-6 shadow-[var(--shadow-card)] backdrop-blur-md">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[var(--accent)]" strokeWidth={1.75} />
              <h2 className="text-[14px] font-semibold text-[var(--text-primary)]">
                Appearance, Windows 11 Mica &amp; Motion
              </h2>
            </div>
            <button
              type="button"
              onClick={() =>
                toast.success('Notify notifications are live', {
                  description: `Active theme: ${settings.theme} · Accent: ${settings.accent}`
                })
              }
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 text-[12px] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              Preview Toast
            </button>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {THEME_META.map((t) => {
              const active = settings.theme === t.id
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => void setTheme(t.id)}
                  className={`flex flex-col gap-2 rounded-xl border p-3 text-left transition-colors ${
                    active
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 hover:bg-[var(--bg-hover)]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex -space-x-1">
                      <span
                        className="h-4 w-4 rounded-full border border-white/20"
                        style={{ backgroundColor: t.swatches[0] }}
                      />
                      <span
                        className="h-4 w-4 rounded-full border border-white/20"
                        style={{ backgroundColor: t.swatches[1] }}
                      />
                    </div>
                    {active && <Check className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={2.5} />}
                  </div>
                  <span className="text-[12px] font-semibold text-[var(--text-primary)]">{t.label}</span>
                </button>
              )
            })}
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-4 border-t border-[var(--border-subtle)] pt-4">
            <div className="flex items-center gap-2">
              {ACCENT_META.map((a) => {
                const active = settings.accent === a.id
                return (
                  <button
                    key={a.id}
                    type="button"
                    title={a.label}
                    aria-label={`Accent ${a.label}`}
                    onClick={() => void setAccent(a.id)}
                    className="relative flex h-7 w-7 items-center justify-center rounded-full transition-transform hover:scale-110"
                  >
                    <span className="h-4.5 w-4.5 rounded-full" style={{ backgroundColor: a.color }} />
                    {active && (
                      <motion.span
                        layoutId="shell-accent-ring"
                        transition={SPRING_SNAPPY}
                        className="absolute inset-0 rounded-full ring-2 ring-[var(--accent)] ring-offset-2 ring-offset-[var(--bg-surface)]"
                      />
                    )}
                  </button>
                )
              })}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void setMica(!settings.useMicaBackdrop)}
                className={`rounded-lg border px-2.5 py-1.5 text-[12px] font-medium transition-colors ${
                  settings.useMicaBackdrop
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                }`}
              >
                Win11 Mica: {settings.useMicaBackdrop ? 'On' : 'Off'}
              </button>
              <button
                type="button"
                onClick={() => void setReduceAnimations(!settings.reduceAnimations)}
                className={`rounded-lg border px-2.5 py-1.5 text-[12px] font-medium transition-colors ${
                  settings.reduceAnimations
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                }`}
              >
                Reduce Motion: {settings.reduceAnimations ? 'On' : 'Off'}
              </button>
            </div>
          </div>
        </section>

        <footer className="flex items-center justify-between px-1 font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
          <span>Electron {versions.electron} · Chromium {versions.chrome} · Node {versions.node}</span>
          <span>Zero Database · Atomic JSON/Gzip Sidecars</span>
        </footer>
      </div>
    </motion.main>
  )
}
