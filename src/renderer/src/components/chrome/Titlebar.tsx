import { useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'motion/react'
import { Popover } from 'radix-ui'
import {
  Check,
  FolderOpen,
  Keyboard,
  Maximize2,
  Minimize2,
  Minus,
  Palette,
  Settings,
  Square,
  Copy,
  X
} from 'lucide-react'
import { toast } from 'sonner'
import { ACCENT_META, THEME_META } from '@shared/settingsSchema'
import type { WindowState } from '@shared/types'
import { useSettingsStore } from '@renderer/stores/settingsStore'
import { TRANSITION_POPOVER } from '@renderer/lib/motion'
import { PomodoroPopover } from './PomodoroPopover'

export function NotifyLogo({ size = 18 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect
        x="3"
        y="3"
        width="18"
        height="18"
        rx="5"
        fill="var(--accent-soft)"
        stroke="var(--accent)"
        strokeWidth="1.6"
      />
      <path
        d="M8.2 15.8V8.4L15.8 15.6V8.2"
        stroke="var(--accent)"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

export function Titlebar({
  onOpenSettings,
  onOpenShortcuts
}: {
  onOpenSettings: () => void
  onOpenShortcuts: () => void
}) {
  const { settings, setTheme, setAccent, setMica, setReduceAnimations } = useSettingsStore()
  const [winState, setWinState] = useState<WindowState>({
    isMaximized: false,
    isFullScreen: false,
    isFocused: true
  })
  const [appearanceOpen, setAppearanceOpen] = useState(false)

  useEffect(() => {
    void window.notifyAPI.window.getState().then(setWinState)
    const unsubscribe = window.notifyAPI.window.onStateChange(setWinState)
    return unsubscribe
  }, [])

  const vaultFolderName = settings.vaultPath
    ? settings.vaultPath.split(/[\\/]/).filter(Boolean).pop() ?? settings.vaultPath
    : null

  const handleRevealVault = async () => {
    if (!settings.vaultPath) return
    const ok = await window.notifyAPI.vault.revealInExplorer(settings.vaultPath)
    if (!ok) {
      toast.error('Could not open folder in File Explorer')
    }
  }

  return (
    <header
      className={`app-drag relative z-40 flex h-10 shrink-0 items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 px-3 backdrop-blur-md transition-opacity duration-200 ${
        winState.isFocused ? 'opacity-100' : 'opacity-80'
      }`}
    >
      {/* Left: Brand + Active Vault Pill */}
      <div className="flex min-w-0 items-center gap-2.5">
        <div className="flex items-center gap-2">
          <NotifyLogo size={18} />
          <span className="text-[13px] font-semibold tracking-tight text-[var(--text-primary)]">
            Notify
          </span>
        </div>

        {vaultFolderName && (
          <>
            <span className="h-3.5 w-px bg-[var(--border-subtle)]" aria-hidden="true" />
            <button
              type="button"
              onClick={handleRevealVault}
              title={`Open ${settings.vaultPath} in File Explorer`}
              className="app-no-drag flex max-w-[240px] items-center gap-1.5 rounded-md px-2 py-1 text-[12px] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              <FolderOpen className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" strokeWidth={1.75} />
              <span className="truncate">{vaultFolderName}</span>
            </button>
          </>
        )}
      </div>

      {/* Right: Focus Timer + Shortcuts + Settings + Theme + Native Windows Controls */}
      <div className="app-no-drag flex h-full items-center">
        <PomodoroPopover />

        <button
          type="button"
          onClick={onOpenShortcuts}
          title="Keyboard Shortcuts (Ctrl+/)"
          aria-label="Keyboard Shortcuts"
          className="mr-0.5 flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
        >
          <Keyboard className="h-3.5 w-3.5" strokeWidth={1.75} />
        </button>

        <button
          type="button"
          onClick={onOpenSettings}
          title="Settings (Ctrl+,)"
          aria-label="Open Settings"
          className="mr-1 flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
        >
          <Settings className="h-3.5 w-3.5" strokeWidth={1.75} />
        </button>

        <Popover.Root open={appearanceOpen} onOpenChange={setAppearanceOpen}>
          <Popover.Trigger asChild>
            <button
              type="button"
              aria-label="Appearance and theme"
              title="Appearance & Theme"
              className="mr-1 flex h-7 items-center gap-1.5 rounded-lg px-2 text-[12px] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              <Palette className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={1.75} />
              <span className="hidden sm:inline">Theme</span>
            </button>
          </Popover.Trigger>

          <AnimatePresence>
            {appearanceOpen && (
              <Popover.Portal forceMount>
                <Popover.Content align="end" sideOffset={8} asChild>
                  <motion.div
                    initial={{ opacity: 0, y: -4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={TRANSITION_POPOVER}
                    className="notify-material z-50 w-[336px] origin-top-right rounded-2xl p-4 shadow-2xl"
                  >
                    {(() => {
                      const activeThemeMeta =
                        THEME_META.find((t) => t.id === settings.theme) ?? THEME_META[0]
                      const activeAccentMeta =
                        ACCENT_META.find((a) => a.id === settings.accent) ?? ACCENT_META[0]
                      return (
                        <>
                          {/* Surface Themes — 8 Curated Dark & Light Studio Themes */}
                          <div className="mb-2.5 flex items-center justify-between">
                            <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                              Surface Theme
                            </p>
                            <span className="rounded-md bg-[var(--bg-canvas)] px-2 py-0.5 text-[11px] font-semibold text-[var(--text-secondary)]">
                              {activeThemeMeta.label}
                            </span>
                          </div>

                          <div className="grid grid-cols-2 gap-1.5">
                            {THEME_META.map((t) => {
                              const active = settings.theme === t.id
                              return (
                                <button
                                  key={t.id}
                                  type="button"
                                  onClick={() => void setTheme(t.id)}
                                  className={`flex cursor-pointer items-center gap-2.5 rounded-xl border px-2.5 py-2 text-left text-[12px] font-medium transition-colors ${
                                    active
                                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                                      : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                                  }`}
                                >
                                  {/* Mini layered theme preview chip (canvas + surface + ink dot) */}
                                  <span
                                    className="relative flex h-5 w-6 shrink-0 items-end justify-end overflow-hidden rounded-[5px] p-[2px]"
                                    style={{
                                      backgroundColor: t.swatches[0],
                                      boxShadow: t.isDark
                                        ? 'inset 0 0 0 1px rgba(255,255,255,0.22)'
                                        : 'inset 0 0 0 1px rgba(15,23,42,0.22)'
                                    }}
                                  >
                                    <span
                                      className="h-3 w-3.5 rounded-[2px]"
                                      style={{ backgroundColor: t.swatches[1] }}
                                    />
                                    <span
                                      className="absolute left-1 top-1 h-1.5 w-1.5 rounded-full"
                                      style={{ backgroundColor: t.swatches[2] }}
                                    />
                                  </span>
                                  <span className="min-w-0 flex-1 truncate">{t.label}</span>
                                  {active && (
                                    <Check
                                      className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]"
                                      strokeWidth={2.5}
                                    />
                                  )}
                                </button>
                              )
                            })}
                          </div>

                          {/* Accent Color — Zero-Jitter 5x2 Calibrated Grid */}
                          <div className="mb-2.5 mt-4 flex items-center justify-between">
                            <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                              Accent Color
                            </p>
                            <span className="text-[11.5px] font-semibold text-[var(--accent)]">
                              {activeAccentMeta.label}
                            </span>
                          </div>

                          <div className="grid grid-cols-5 gap-1.5">
                            {ACCENT_META.map((a) => {
                              const active = settings.accent === a.id
                              const swatchHex = activeThemeMeta.isDark ? a.color : a.lightColor
                              return (
                                <button
                                  key={a.id}
                                  type="button"
                                  title={a.label}
                                  aria-label={`Accent ${a.label}`}
                                  onClick={() => void setAccent(a.id)}
                                  className={`flex h-9 cursor-pointer items-center justify-center rounded-xl border transition-colors ${
                                    active
                                      ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                                      : 'border-transparent bg-[var(--bg-canvas)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)]'
                                  }`}
                                >
                                  <span
                                    className="flex h-6 w-6 items-center justify-center rounded-full"
                                    style={{
                                      backgroundColor: swatchHex,
                                      boxShadow: 'inset 0 0 0 1px rgba(0, 0, 0, 0.18)'
                                    }}
                                  >
                                    {active && (
                                      <Check
                                        className="h-3.5 w-3.5 text-white drop-shadow-xs"
                                        strokeWidth={2.8}
                                      />
                                    )}
                                  </span>
                                </button>
                              )
                            })}
                          </div>

                          {/* Clean Studio Pill Switches */}
                          <div className="mt-4 space-y-1 border-t border-[var(--border-subtle)] pt-3">
                            <button
                              type="button"
                              role="switch"
                              aria-checked={settings.useMicaBackdrop}
                              onClick={() => void setMica(!settings.useMicaBackdrop)}
                              className="flex w-full cursor-pointer items-center justify-between rounded-xl px-2 py-1.5 text-[12.5px] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                            >
                              <span>Windows 11 Mica Backdrop</span>
                              <span
                                className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                                  settings.useMicaBackdrop
                                    ? 'bg-[var(--accent)]'
                                    : 'bg-[var(--border-strong)]'
                                }`}
                              >
                                <span
                                  className={`inline-block h-3.5 w-3.5 rounded-full bg-white shadow-xs transition-transform ${
                                    settings.useMicaBackdrop ? 'translate-x-[18px]' : 'translate-x-[3px]'
                                  }`}
                                />
                              </span>
                            </button>

                            <button
                              type="button"
                              role="switch"
                              aria-checked={settings.reduceAnimations}
                              onClick={() => void setReduceAnimations(!settings.reduceAnimations)}
                              className="flex w-full cursor-pointer items-center justify-between rounded-xl px-2 py-1.5 text-[12.5px] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                            >
                              <span>Reduce Animations</span>
                              <span
                                className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                                  settings.reduceAnimations
                                    ? 'bg-[var(--accent)]'
                                    : 'bg-[var(--border-strong)]'
                                }`}
                              >
                                <span
                                  className={`inline-block h-3.5 w-3.5 rounded-full bg-white shadow-xs transition-transform ${
                                    settings.reduceAnimations ? 'translate-x-[18px]' : 'translate-x-[3px]'
                                  }`}
                                />
                              </span>
                            </button>
                          </div>
                        </>
                      )
                    })()}
                  </motion.div>
                </Popover.Content>
              </Popover.Portal>
            )}
          </AnimatePresence>
        </Popover.Root>

        <button
          type="button"
          onClick={() => void window.notifyAPI.window.toggleFullscreen()}
          title={winState.isFullScreen ? 'Exit Fullscreen (F11)' : 'Fullscreen (F11)'}
          aria-label="Toggle Fullscreen"
          className="flex h-full w-10 items-center justify-center text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
        >
          {winState.isFullScreen ? (
            <Minimize2 className="h-3.5 w-3.5" strokeWidth={1.75} />
          ) : (
            <Maximize2 className="h-3.5 w-3.5" strokeWidth={1.75} />
          )}
        </button>

        <button
          type="button"
          onClick={() => void window.notifyAPI.window.minimize()}
          title="Minimize"
          aria-label="Minimize window"
          className="flex h-full w-11 items-center justify-center text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
        >
          <Minus className="h-3.5 w-3.5" strokeWidth={1.75} />
        </button>

        <button
          type="button"
          onClick={() => void window.notifyAPI.window.toggleMaximize()}
          title={winState.isMaximized ? 'Restore' : 'Maximize'}
          aria-label={winState.isMaximized ? 'Restore window' : 'Maximize window'}
          className="flex h-full w-11 items-center justify-center text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
        >
          {winState.isMaximized ? (
            <Copy className="h-3 w-3 -scale-x-100" strokeWidth={1.75} />
          ) : (
            <Square className="h-3 w-3" strokeWidth={1.75} />
          )}
        </button>

        <button
          type="button"
          onClick={() => void window.notifyAPI.window.close()}
          title="Close"
          aria-label="Close window"
          className="flex h-full w-11 items-center justify-center text-[var(--text-secondary)] transition-colors hover:bg-[#e81123] hover:text-white"
        >
          <X className="h-4 w-4" strokeWidth={1.75} />
        </button>
      </div>
    </header>
  )
}
