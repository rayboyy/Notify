import { useEffect, useState } from 'react'
import { Dialog } from 'radix-ui'
import { motion } from 'motion/react'
import {
  Archive,
  Check,
  Download,
  FolderOpen,
  FolderSync,
  HardDrive,
  Info,
  Keyboard,
  Palette,
  PenTool,
  RefreshCw,
  X
} from 'lucide-react'
import { toast } from 'sonner'
import { ACCENT_META, MATERIAL_META, THEME_META } from '@shared/settingsSchema'
import type { UpdateState } from '@shared/types'
import { useSettingsStore } from '@renderer/stores/settingsStore'
import { useLibraryStore } from '@renderer/stores/libraryStore'
import { useToolStore } from '@renderer/stores/toolStore'
import { TRANSITION_MODAL } from '@renderer/lib/motion'
import { NotifyLogo } from '@renderer/components/chrome/Titlebar'

interface SettingsModalProps {
  open: boolean
  onClose: () => void
  onOpenShortcuts: () => void
}

type SettingsTab = 'appearance' | 'vault' | 'pen' | 'about'

export function SettingsModal({ open, onClose, onOpenShortcuts }: SettingsModalProps) {
  const { settings, load, setTheme, setAccent, setMaterial, setMica, setReduceAnimations } =
    useSettingsStore()
  const { currentPath, refresh, goHome } = useLibraryStore()
  const { stylusOnly, holdToShape, penPressure, toggleStylusOnly, setPenConfig } = useToolStore()

  const [tab, setTab] = useState<SettingsTab>('appearance')
  const [busy, setBusy] = useState(false)
  const [updateState, setUpdateState] = useState<UpdateState>({
    status: 'idle',
    currentVersion: '1.1.0',
    availableVersion: null,
    progress: 0,
    error: null
  })

  useEffect(() => {
    if (!open) return
    void window.notifyAPI.updater.getState().then(setUpdateState)
    return window.notifyAPI.updater.onStateChange(setUpdateState)
  }, [open])

  const handleCheckUpdates = async () => {
    const res = await window.notifyAPI.updater.checkForUpdates()
    setUpdateState(res)
    if (res.status === 'not-available') {
      toast.success(`Notify v${res.currentVersion} is up to date`)
    } else if (res.status === 'error') {
      toast.error('Could not check for updates', { description: res.error ?? undefined })
    }
  }

  const handleSwitchVault = async () => {
    const picked = await window.notifyAPI.vault.pickFolder()
    if (!picked) return
    const res = await window.notifyAPI.vault.initVault(picked)
    if (!res.ok) {
      toast.error(res.error ?? 'Could not switch vault')
      return
    }
    await load()
    await goHome()
    await refresh()
    toast.success('Switched local vault', { description: res.vaultPath })
  }

  const handleBackupVault = async () => {
    setBusy(true)
    try {
      const res = await window.notifyAPI.export.backupVault()
      if (res.canceled) return
      if (!res.ok) {
        toast.error('Backup failed', { description: res.error })
        return
      }
      toast.success('Full vault backup saved', { description: res.filePath })
    } finally {
      setBusy(false)
    }
  }

  const handleImportArchive = async () => {
    setBusy(true)
    try {
      const res = await window.notifyAPI.export.importArchive(currentPath)
      if (res.canceled) return
      if (!res.ok) {
        toast.error('Archive import failed', { description: res.error })
        return
      }
      await refresh()
      toast.success(`Imported "${res.title}" from archive`)
    } finally {
      setBusy(false)
    }
  }

  const tabs: Array<{ id: SettingsTab; label: string; Icon: typeof Palette }> = [
    { id: 'appearance', label: 'Appearance', Icon: Palette },
    { id: 'vault', label: 'Vault & Backup', Icon: HardDrive },
    { id: 'pen', label: 'Pen & Stylus', Icon: PenTool },
    { id: 'about', label: 'About', Icon: Info }
  ]

  return (
    <Dialog.Root open={open} onOpenChange={(o) => !o && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs" />
        <Dialog.Content asChild>
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={TRANSITION_MODAL}
              className="notify-material flex h-[540px] w-full max-w-[700px] overflow-hidden rounded-2xl shadow-2xl"
            >
              {/* Left Nav */}
              <div className="flex w-48 shrink-0 flex-col justify-between border-r border-[var(--border-subtle)] bg-[var(--bg-surface)]/70 p-3">
                <div className="space-y-1">
                  <Dialog.Title className="mb-3 px-2.5 text-[14px] font-semibold text-[var(--text-primary)]">
                    Settings
                  </Dialog.Title>
                  {tabs.map(({ id, label, Icon }) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setTab(id)}
                      className={`flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-[13px] font-medium transition-colors ${
                        tab === id
                          ? 'bg-[var(--accent-soft)] text-[var(--text-primary)]'
                          : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <Icon className="h-4 w-4 text-[var(--accent)]" strokeWidth={1.75} />
                      {label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    onClose()
                    onOpenShortcuts()
                  }}
                  className="flex w-full items-center gap-2 rounded-xl border border-[var(--border-subtle)] px-2.5 py-2 text-[12px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                >
                  <Keyboard className="h-3.5 w-3.5 text-[var(--accent)]" />
                  Shortcuts (Ctrl+/)
                </button>
              </div>

              {/* Right Content */}
              <div className="flex flex-1 flex-col overflow-hidden">
                <div className="flex items-center justify-end border-b border-[var(--border-subtle)] px-4 py-2.5">
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close settings"
                    className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto p-5 text-[13px]">
                  {tab === 'appearance' && (
                    <div className="space-y-5">
                      <div>
                        <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                          Surface Theme
                        </p>
                        <div className="grid grid-cols-2 gap-2">
                          {THEME_META.map((t) => {
                            const active = settings.theme === t.id
                            return (
                              <button
                                key={t.id}
                                type="button"
                                onClick={() => void setTheme(t.id)}
                                className={`flex cursor-pointer items-center justify-between rounded-xl border p-2.5 text-left transition-colors ${
                                  active
                                    ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                                    : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)]'
                                }`}
                              >
                                <div className="flex min-w-0 items-center gap-2.5">
                                  <span
                                    className="relative flex h-6 w-7 shrink-0 items-end justify-end overflow-hidden rounded-md p-[2px]"
                                    style={{
                                      backgroundColor: t.swatches[0],
                                      boxShadow: t.isDark
                                        ? 'inset 0 0 0 1px rgba(255,255,255,0.22)'
                                        : 'inset 0 0 0 1px rgba(15,23,42,0.22)'
                                    }}
                                  >
                                    <span
                                      className="h-3.5 w-4 rounded-[2px]"
                                      style={{ backgroundColor: t.swatches[1] }}
                                    />
                                    <span
                                      className="absolute left-1 top-1 h-1.5 w-1.5 rounded-full"
                                      style={{ backgroundColor: t.swatches[2] }}
                                    />
                                  </span>
                                  <span className="truncate font-medium text-[var(--text-primary)]">
                                    {t.label}
                                  </span>
                                </div>
                                {active && (
                                  <Check className="h-4 w-4 shrink-0 text-[var(--accent)]" strokeWidth={2.5} />
                                )}
                              </button>
                            )
                          })}
                        </div>
                      </div>

                      <div>
                        <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                          Surface Material (Menus &amp; Panels)
                        </p>
                        <div className="grid grid-cols-2 gap-2">
                          {MATERIAL_META.map((m) => {
                            const active = (settings.surfaceMaterial ?? 'solid-matte') === m.id
                            return (
                              <button
                                key={m.id}
                                type="button"
                                onClick={() => void setMaterial(m.id)}
                                className={`flex flex-col rounded-xl border p-3 text-left transition-colors ${
                                  active
                                    ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                                    : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:bg-[var(--bg-hover)]'
                                }`}
                              >
                                <span className="text-[13px] font-semibold text-[var(--text-primary)]">
                                  {m.label}
                                </span>
                                <span className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                                  {m.description}
                                </span>
                              </button>
                            )
                          })}
                        </div>
                      </div>

                      <div>
                        <div className="mb-2 flex items-center justify-between">
                          <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                            Accent Color
                          </p>
                          <span className="text-[11.5px] font-semibold text-[var(--accent)]">
                            {ACCENT_META.find((a) => a.id === settings.accent)?.label ?? 'Violet'}
                          </span>
                        </div>
                        <div className="grid grid-cols-5 gap-2">
                          {ACCENT_META.map((a) => {
                            const active = settings.accent === a.id
                            const isDarkTheme =
                              THEME_META.find((t) => t.id === settings.theme)?.isDark ?? true
                            const swatchHex = isDarkTheme ? a.color : a.lightColor
                            return (
                              <button
                                key={a.id}
                                type="button"
                                title={a.label}
                                onClick={() => void setAccent(a.id)}
                                className={`flex h-10 cursor-pointer items-center justify-center rounded-xl border transition-colors ${
                                  active
                                    ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                                    : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)]'
                                }`}
                              >
                                <span
                                  className="flex h-6 w-6 items-center justify-center rounded-full"
                                  style={{
                                    backgroundColor: swatchHex,
                                    boxShadow: 'inset 0 0 0 1px rgba(0,0,0,0.18)'
                                  }}
                                >
                                  {active && (
                                    <Check className="h-3.5 w-3.5 text-white" strokeWidth={2.8} />
                                  )}
                                </span>
                              </button>
                            )
                          })}
                        </div>
                      </div>

                      <div className="space-y-2 border-t border-[var(--border-subtle)] pt-4">
                        <button
                          type="button"
                          onClick={() => void setMica(!settings.useMicaBackdrop)}
                          className="flex w-full items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 px-3.5 py-2.5"
                        >
                          <span>Windows 11 Mica Translucent Backdrop</span>
                          <span
                            className={`flex h-4.5 w-4.5 items-center justify-center rounded ${
                              settings.useMicaBackdrop
                                ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                                : 'border border-[var(--border-strong)]'
                            }`}
                          >
                            {settings.useMicaBackdrop && <Check className="h-3 w-3" strokeWidth={2.5} />}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => void setReduceAnimations(!settings.reduceAnimations)}
                          className="flex w-full items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 px-3.5 py-2.5"
                        >
                          <span>Reduce Animations</span>
                          <span
                            className={`flex h-4.5 w-4.5 items-center justify-center rounded ${
                              settings.reduceAnimations
                                ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                                : 'border border-[var(--border-strong)]'
                            }`}
                          >
                            {settings.reduceAnimations && <Check className="h-3 w-3" strokeWidth={2.5} />}
                          </span>
                        </button>
                      </div>
                    </div>
                  )}

                  {tab === 'vault' && (
                    <div className="space-y-4">
                      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/80 p-4">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                          Active Windows Vault Folder
                        </p>
                        <p className="mt-1 break-all font-mono text-[12px] text-[var(--text-primary)]">
                          {settings.vaultPath}
                        </p>
                        <div className="mt-3 flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              settings.vaultPath &&
                              void window.notifyAPI.vault.revealInExplorer(settings.vaultPath)
                            }
                            className="flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3 py-1.5 text-[12px] font-medium"
                          >
                            <FolderOpen className="h-3.5 w-3.5 text-[var(--accent)]" />
                            Open in Explorer
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleSwitchVault()}
                            className="flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3 py-1.5 text-[12px] font-semibold text-[var(--accent-fg)]"
                          >
                            <FolderSync className="h-3.5 w-3.5" />
                            Switch Vault
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleBackupVault()}
                          className="flex items-center justify-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] py-3 text-[12px] font-semibold hover:bg-[var(--bg-active)]"
                        >
                          <Download className="h-4 w-4 text-[var(--accent)]" />
                          Backup Entire Vault (.zip)
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleImportArchive()}
                          className="flex items-center justify-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] py-3 text-[12px] font-semibold hover:bg-[var(--bg-active)]"
                        >
                          <Archive className="h-4 w-4 text-[var(--accent)]" />
                          Import .notify.zip Book
                        </button>
                      </div>
                    </div>
                  )}

                  {tab === 'pen' && (
                    <div className="space-y-2.5">
                      {[
                        {
                          label: 'Palm Rejection (Stylus Only Drawing)',
                          desc: 'Ignores finger/palm touch while writing so touch only pans & zooms',
                          val: stylusOnly,
                          toggle: toggleStylusOnly
                        },
                        {
                          label: 'Stylus Hardware Pressure Sensitivity',
                          desc: 'Uses Windows Ink pressure curves for organic fountain & brush width',
                          val: penPressure,
                          toggle: () => setPenConfig({ penPressure: !penPressure })
                        },
                        {
                          label: 'Hold-to-Shape Auto Recognition',
                          desc: 'Pause 380ms at the end of a rough line, circle, or box to snap cleanly',
                          val: holdToShape,
                          toggle: () => setPenConfig({ holdToShape: !holdToShape })
                        }
                      ].map((row) => (
                        <button
                          key={row.label}
                          type="button"
                          onClick={row.toggle}
                          className="flex w-full items-center justify-between gap-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-3.5 text-left"
                        >
                          <div>
                            <p className="font-semibold text-[var(--text-primary)]">{row.label}</p>
                            <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">{row.desc}</p>
                          </div>
                          <span
                            className={`flex h-5 w-5 shrink-0 items-center justify-center rounded ${
                              row.val
                                ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                                : 'border border-[var(--border-strong)]'
                            }`}
                          >
                            {row.val && <Check className="h-3.5 w-3.5" strokeWidth={2.5} />}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}

                  {tab === 'about' && (
                    <div className="space-y-4 text-[var(--text-secondary)]">
                      <div className="flex items-center gap-3">
                        <NotifyLogo size={36} />
                        <div>
                          <h3 className="text-[16px] font-semibold text-[var(--text-primary)]">
                            Notify for Windows · v{updateState.currentVersion}
                          </h3>
                          <p className="text-[11.5px] text-[var(--text-muted)]">
                            Local-first PDF &amp; digital ink studio
                          </p>
                        </div>
                      </div>
                      <p className="leading-relaxed">
                        100% local-first Windows PDF library, notebook organizer, and digital ink
                        studio. Zero database, zero cloud accounts, zero paywalls.
                      </p>

                      {/* In-App Software Updates Card */}
                      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-3.5">
                        <div className="flex items-center justify-between gap-3">
                          <div>
                            <p className="font-semibold text-[var(--text-primary)]">
                              Software Updates
                            </p>
                            <p className="mt-0.5 text-[11.5px] text-[var(--text-secondary)]">
                              {updateState.status === 'checking' && 'Checking GitHub Releases for updates...'}
                              {updateState.status === 'available' &&
                                `Version v${updateState.availableVersion} is available to download.`}
                              {updateState.status === 'downloading' &&
                                `Downloading v${updateState.availableVersion ?? ''}... ${updateState.progress}%`}
                              {updateState.status === 'downloaded' &&
                                `Version v${updateState.availableVersion} is ready to install.`}
                              {updateState.status === 'not-available' &&
                                `You are on the latest version (v${updateState.currentVersion}).`}
                              {updateState.status === 'error' &&
                                (updateState.error || 'Could not reach update server.')}
                              {updateState.status === 'idle' &&
                                'Updates download and install directly inside Notify.'}
                            </p>
                          </div>

                          {updateState.status === 'downloaded' ? (
                            <button
                              type="button"
                              onClick={() => void window.notifyAPI.updater.installUpdate()}
                              className="flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3 py-1.5 text-[12px] font-semibold text-[var(--accent-fg)] transition-opacity hover:opacity-90"
                            >
                              Restart &amp; Update
                            </button>
                          ) : updateState.status === 'available' ? (
                            <button
                              type="button"
                              onClick={() => void window.notifyAPI.updater.downloadUpdate()}
                              className="flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3 py-1.5 text-[12px] font-semibold text-[var(--accent-fg)] transition-opacity hover:opacity-90"
                            >
                              <Download className="h-3.5 w-3.5" />
                              Download
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={updateState.status === 'checking' || updateState.status === 'downloading'}
                              onClick={() => void handleCheckUpdates()}
                              className="flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-[12px] font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)] disabled:opacity-50"
                            >
                              <RefreshCw
                                className={`h-3.5 w-3.5 ${
                                  updateState.status === 'checking' ? 'animate-spin' : ''
                                }`}
                              />
                              {updateState.status === 'checking' ? 'Checking...' : 'Check for Updates'}
                            </button>
                          )}
                        </div>

                        {updateState.status === 'downloading' && (
                          <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-hover)]">
                            <div
                              className="h-full rounded-full bg-[var(--accent)] transition-all duration-150"
                              style={{ width: `${Math.max(4, updateState.progress)}%` }}
                            />
                          </div>
                        )}
                      </div>

                      <p className="font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
                        Electron {window.notifyAPI.versions.electron} · Chromium{' '}
                        {window.notifyAPI.versions.chrome} · Node {window.notifyAPI.versions.node}
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
