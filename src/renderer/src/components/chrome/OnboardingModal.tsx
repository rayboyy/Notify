import { useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'motion/react'
import {
  ArrowLeft,
  ArrowRight,
  Check,
  FolderOpen,
  HardDrive,
  PenTool,
  ShieldCheck,
  Zap
} from 'lucide-react'
import { toast } from 'sonner'
import { ACCENT_META, MATERIAL_META, THEME_META } from '@shared/settingsSchema'
import { useSettingsStore } from '@renderer/stores/settingsStore'
import { TRANSITION_MODAL, TRANSITION_VIEW } from '@renderer/lib/motion'
import { NotifyLogo } from './Titlebar'

const MATERIAL_SHORT_LABELS: Record<string, string> = {
  'solid-matte': 'Matte',
  'elevated-card': 'Elevated',
  'crisp-border': 'Crisp',
  'soft-tinted': 'Tinted'
}

export function OnboardingModal() {
  const { settings, load, setTheme, setAccent, setMaterial, setMica } = useSettingsStore()
  const [step, setStep] = useState<1 | 2>(1)
  const [vaultPath, setVaultPath] = useState('')
  const [initializing, setInitializing] = useState(false)

  useEffect(() => {
    void window.notifyAPI.vault.getDefaultPath().then((defaultPath) => {
      setVaultPath(settings.vaultPath || defaultPath)
    })
  }, [settings.vaultPath])

  const handleBrowse = async () => {
    const picked = await window.notifyAPI.vault.pickFolder()
    if (picked) {
      setVaultPath(picked)
    }
  }

  const handleComplete = async () => {
    if (!vaultPath.trim()) {
      toast.error('Please select a local folder for your Notify library.')
      return
    }

    setInitializing(true)
    try {
      const result = await window.notifyAPI.vault.initVault(vaultPath.trim())
      if (!result.ok) {
        toast.error(result.error ?? 'Failed to initialize Notify library folder.')
        return
      }
      await load()
      toast.success(
        result.created ? 'Local Notify library created' : 'Connected to existing Notify library',
        { description: result.vaultPath }
      )
    } finally {
      setInitializing(false)
    }
  }

  const activeThemeMeta = THEME_META.find((t) => t.id === settings.theme) ?? THEME_META[0]
  const activeAccentMeta = ACCENT_META.find((a) => a.id === settings.accent) ?? ACCENT_META[0]
  const activeAccentHex = activeThemeMeta.isDark ? activeAccentMeta.color : activeAccentMeta.lightColor
  const materialIdx = Math.max(
    0,
    MATERIAL_META.findIndex((m) => m.id === settings.surfaceMaterial)
  )

  return (
    <div className="relative z-10 flex h-full w-full items-center justify-center overflow-hidden p-4 sm:p-6">
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -6 }}
        transition={TRANSITION_MODAL}
        className="notify-material flex max-h-[calc(100%-16px)] w-full max-w-[584px] flex-col overflow-hidden rounded-[24px] shadow-[var(--shadow-float),inset_0_1px_0_rgba(255,255,255,0.09)]"
      >
        {/* Minimal Fixed Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-[var(--border-subtle)] px-6 py-4">
          <div className="flex items-center gap-3">
            <NotifyLogo size={26} />
            <div>
              <h1 className="text-[16px] font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
                Welcome to Notify
              </h1>
              <p className="text-[11.5px] text-[var(--text-muted)]">
                Local PDF studio &amp; digital notebook
              </p>
            </div>
          </div>

          {/* Clickable 2-Step Pill */}
          <div className="flex items-center gap-1 rounded-full bg-[var(--bg-canvas)] p-1 ring-1 ring-inset ring-[var(--border-subtle)]">
            <button
              type="button"
              onClick={() => setStep(1)}
              className={`cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                step === 1
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs ring-1 ring-[var(--border-subtle)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              1 · Folder
            </button>
            <button
              type="button"
              onClick={() => setStep(2)}
              className={`cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                step === 2
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs ring-1 ring-[var(--border-subtle)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              2 · Style
            </button>
          </div>
        </div>

        {/* Scroll-Safe Body (fits comfortably with zero scrollbars even at 720px) */}
        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
          <AnimatePresence mode="wait" initial={false}>
            {step === 1 ? (
              <motion.div
                key="step-1"
                initial={{ opacity: 0, x: -12 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -12 }}
                transition={TRANSITION_VIEW}
                className="space-y-4"
              >
                <div>
                  <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
                    Choose your library folder
                  </h2>
                  <p className="mt-0.5 text-[12.5px] text-[var(--text-secondary)]">
                    Your folders and PDFs stay as real files on disk.
                  </p>
                </div>

                {/* Unified Sculpted Folder Path Bar */}
                <div className="flex items-center gap-2 rounded-2xl bg-[var(--bg-canvas)] p-1.5 ring-1 ring-inset ring-[var(--border-subtle)]">
                  <div className="flex min-w-0 flex-1 items-center gap-2.5 px-2.5 py-1.5">
                    <HardDrive className="h-4 w-4 shrink-0 text-[var(--accent)]" strokeWidth={1.8} />
                    <span className="truncate font-mono text-[12px] text-[var(--text-primary)]">
                      {vaultPath || 'Loading default path...'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleBrowse}
                    className="flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl bg-[var(--bg-surface)] px-3 py-2 text-[12px] font-semibold text-[var(--text-primary)] shadow-xs ring-1 ring-[var(--border-subtle)] transition-colors hover:bg-[var(--bg-hover)]"
                  >
                    <FolderOpen className="h-3.5 w-3.5 text-[var(--text-secondary)]" strokeWidth={1.85} />
                    Browse
                  </button>
                </div>

                {/* 2x2 Minimal Studio Bento Tiles */}
                <div className="grid grid-cols-2 gap-2.5 pt-1">
                  <div className="flex items-center gap-3 rounded-2xl bg-[var(--bg-canvas)]/75 px-3.5 py-3 ring-1 ring-inset ring-[var(--border-subtle)]">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
                      <HardDrive className="h-4 w-4" strokeWidth={1.85} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[12.5px] font-semibold text-[var(--text-primary)]">100% Local</p>
                      <p className="truncate text-[11px] text-[var(--text-muted)]">Plain Windows folders</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 rounded-2xl bg-[var(--bg-canvas)]/75 px-3.5 py-3 ring-1 ring-inset ring-[var(--border-subtle)]">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
                      <ShieldCheck className="h-4 w-4" strokeWidth={1.85} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[12.5px] font-semibold text-[var(--text-primary)]">Originals Untouched</p>
                      <p className="truncate text-[11px] text-[var(--text-muted)]">Non-destructive layers</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 rounded-2xl bg-[var(--bg-canvas)]/75 px-3.5 py-3 ring-1 ring-inset ring-[var(--border-subtle)]">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
                      <Zap className="h-4 w-4" strokeWidth={1.85} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[12.5px] font-semibold text-[var(--text-primary)]">Instant Saves</p>
                      <p className="truncate text-[11px] text-[var(--text-muted)]">Built for 500+ page PDFs</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 rounded-2xl bg-[var(--bg-canvas)]/75 px-3.5 py-3 ring-1 ring-inset ring-[var(--border-subtle)]">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
                      <PenTool className="h-4 w-4" strokeWidth={1.85} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[12.5px] font-semibold text-[var(--text-primary)]">Studio Ink</p>
                      <p className="truncate text-[11px] text-[var(--text-muted)]">Stylus, math &amp; shapes</p>
                    </div>
                  </div>
                </div>
              </motion.div>
            ) : (
              <motion.div
                key="step-2"
                initial={{ opacity: 0, x: 12 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 12 }}
                transition={TRANSITION_VIEW}
                className="space-y-4"
              >
                <div className="flex items-baseline justify-between">
                  <div>
                    <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
                      Make it yours
                    </h2>
                    <p className="mt-0.5 text-[12px] text-[var(--text-muted)]">
                      Live preview — change anytime in the titlebar.
                    </p>
                  </div>
                  <span className="rounded-md bg-[var(--bg-canvas)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)] ring-1 ring-inset ring-[var(--border-subtle)]">
                    {activeThemeMeta.label}
                  </span>
                </div>

                {/* 4x2 Miniature Live-UI Theme Preview Grid */}
                <div
                  role="radiogroup"
                  aria-label="Workspace theme"
                  className="grid grid-cols-4 gap-2"
                >
                  {THEME_META.map((t) => {
                    const active = settings.theme === t.id
                    const previewAccent = t.isDark ? activeAccentMeta.color : activeAccentMeta.lightColor
                    return (
                      <button
                        key={t.id}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => void setTheme(t.id)}
                        className={`group relative flex cursor-pointer flex-col overflow-hidden rounded-2xl p-1.5 text-left transition-[background-color,box-shadow] duration-150 ${
                          active
                            ? 'bg-[var(--accent-soft)] ring-2 ring-[var(--accent)]'
                            : 'bg-[var(--bg-canvas)]/70 ring-1 ring-[var(--border-subtle)] hover:bg-[var(--bg-hover)] hover:ring-[var(--border-strong)]'
                        }`}
                      >
                        {/* Miniature Notify App Preview */}
                        <div
                          className="relative flex h-[52px] w-full overflow-hidden rounded-[10px] ring-1 ring-inset ring-black/15"
                          style={{ backgroundColor: t.swatches[0] }}
                        >
                          {/* Mini Sidebar */}
                          <div
                            className="flex w-[26%] flex-col gap-1 p-1.5"
                            style={{
                              backgroundColor: t.swatches[1],
                              borderRight: t.isDark
                                ? '1px solid rgba(255,255,255,0.07)'
                                : '1px solid rgba(15,23,42,0.08)'
                            }}
                          >
                            <span
                              className="h-1.5 w-full rounded-full"
                              style={{ backgroundColor: previewAccent, opacity: 0.9 }}
                            />
                            <span
                              className="h-1 w-3/4 rounded-full"
                              style={{ backgroundColor: t.swatches[2], opacity: 0.2 }}
                            />
                            <span
                              className="h-1 w-2/3 rounded-full"
                              style={{ backgroundColor: t.swatches[2], opacity: 0.14 }}
                            />
                          </div>

                          {/* Mini Canvas + Floating Pill */}
                          <div className="relative flex flex-1 flex-col items-center justify-between p-1.5">
                            {/* Mini Toolbar Pill */}
                            <div
                              className="flex items-center gap-1 rounded-full px-1.5 py-0.5 shadow-xs"
                              style={{
                                backgroundColor: t.swatches[1],
                                border: t.isDark
                                  ? '1px solid rgba(255,255,255,0.1)'
                                  : '1px solid rgba(15,23,42,0.1)'
                              }}
                            >
                              <span
                                className="h-1.5 w-1.5 rounded-full"
                                style={{ backgroundColor: previewAccent }}
                              />
                              <span
                                className="h-1 w-3 rounded-full"
                                style={{ backgroundColor: t.swatches[2], opacity: 0.28 }}
                              />
                            </div>

                            {/* Mini Page Sheet */}
                            <div
                              className="flex h-[24px] w-[78%] flex-col justify-center gap-1 rounded-[4px] px-1.5"
                              style={{
                                backgroundColor: t.swatches[1],
                                border: t.isDark
                                  ? '1px solid rgba(255,255,255,0.07)'
                                  : '1px solid rgba(15,23,42,0.08)'
                              }}
                            >
                              <span
                                className="h-[2px] w-4/5 rounded-full"
                                style={{ backgroundColor: t.swatches[2], opacity: 0.35 }}
                              />
                              <span
                                className="h-[2px] w-3/5 rounded-full"
                                style={{ backgroundColor: previewAccent, opacity: 0.75 }}
                              />
                            </div>
                          </div>

                          {/* Active Check Badge */}
                          {active && (
                            <span
                              className="absolute right-1 top-1 flex h-4 w-4 items-center justify-center rounded-full shadow-xs"
                              style={{ backgroundColor: activeAccentHex, color: '#ffffff' }}
                            >
                              <Check className="h-2.5 w-2.5" strokeWidth={3} />
                            </span>
                          )}
                        </div>

                        <span className="mt-1.5 truncate px-1 text-[11px] font-semibold text-[var(--text-primary)]">
                          {t.label}
                        </span>
                      </button>
                    )
                  })}
                </div>

                {/* Accent Color Strip */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      Accent
                    </span>
                    <span className="text-[11.5px] font-medium text-[var(--text-secondary)]">
                      {activeAccentMeta.label}
                    </span>
                  </div>
                  <div className="flex items-center justify-between rounded-2xl bg-[var(--bg-canvas)] px-2.5 py-2 ring-1 ring-inset ring-[var(--border-subtle)]">
                    {ACCENT_META.map((a) => {
                      const active = settings.accent === a.id
                      const swatchColor = activeThemeMeta.isDark ? a.color : a.lightColor
                      return (
                        <button
                          key={a.id}
                          type="button"
                          title={a.label}
                          aria-label={`Select ${a.label} accent`}
                          aria-pressed={active}
                          onClick={() => void setAccent(a.id)}
                          className="relative flex h-7 w-7 cursor-pointer items-center justify-center rounded-full transition-transform duration-150 hover:scale-110"
                        >
                          <span
                            className="h-[18px] w-[18px] rounded-full shadow-xs"
                            style={{
                              backgroundColor: swatchColor,
                              boxShadow: active
                                ? `0 0 0 2px var(--bg-canvas), 0 0 0 4px ${swatchColor}`
                                : 'inset 0 1px 0 rgba(255,255,255,0.28)'
                            }}
                          />
                        </button>
                      )
                    })}
                  </div>
                </div>

                {/* Compact Surface Material + Windows 11 Mica Row */}
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-[1.35fr_1fr]">
                  {/* Surface Material Segmented Control */}
                  <div className="space-y-1.5">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      Surface
                    </span>
                    <div
                      role="radiogroup"
                      aria-label="Surface material"
                      className="relative grid grid-cols-4 rounded-xl bg-[var(--bg-canvas)] p-1 ring-1 ring-inset ring-[var(--border-subtle)]"
                    >
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute top-1 bottom-1 left-1 w-[calc((100%-8px)/4)] rounded-[8px] bg-[var(--bg-surface)] shadow-xs ring-1 ring-[var(--border-subtle)] transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]"
                        style={{ transform: `translateX(${materialIdx * 100}%)` }}
                      />
                      {MATERIAL_META.map((m) => {
                        const active = settings.surfaceMaterial === m.id
                        return (
                          <button
                            key={m.id}
                            type="button"
                            role="radio"
                            aria-checked={active}
                            title={m.description}
                            onClick={() => void setMaterial(m.id)}
                            className={`relative z-10 cursor-pointer rounded-[8px] py-1.5 text-[11px] font-semibold transition-colors ${
                              active
                                ? 'text-[var(--text-primary)]'
                                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                            }`}
                          >
                            {MATERIAL_SHORT_LABELS[m.id] ?? m.label}
                          </button>
                        )
                      })}
                    </div>
                  </div>

                  {/* Windows 11 Mica Toggle */}
                  <div className="space-y-1.5">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      Window Effect
                    </span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={settings.useMicaBackdrop}
                      onClick={() => void setMica(!settings.useMicaBackdrop)}
                      className="studio-switch-row flex h-[36px] w-full cursor-pointer items-center justify-between rounded-xl bg-[var(--bg-canvas)] px-3 text-left ring-1 ring-inset ring-[var(--border-subtle)] transition-colors hover:bg-[var(--bg-hover)]"
                    >
                      <span className="text-[12px] font-semibold text-[var(--text-primary)]">
                        Win 11 Mica
                      </span>
                      <span
                        data-checked={settings.useMicaBackdrop ? 'true' : 'false'}
                        className="studio-switch-track relative inline-flex h-[20px] w-[36px] shrink-0 items-center rounded-full p-[2px]"
                      >
                        <span
                          className="studio-switch-thumb h-[16px] w-[16px] rounded-full"
                          style={{
                            transform: settings.useMicaBackdrop
                              ? 'translateX(16px)'
                              : 'translateX(0px)'
                          }}
                        />
                      </span>
                    </button>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Minimal Fixed Footer */}
        <div className="flex shrink-0 items-center justify-between border-t border-[var(--border-subtle)] px-6 py-3.5">
          {step === 2 ? (
            <button
              type="button"
              onClick={() => setStep(1)}
              className="flex cursor-pointer items-center gap-1.5 rounded-xl px-3 py-2 text-[12.5px] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              <ArrowLeft className="h-3.5 w-3.5" strokeWidth={2} />
              Back
            </button>
          ) : (
            <span className="text-[11.5px] text-[var(--text-muted)]">
              Switchable anytime in Settings
            </span>
          )}

          {step === 1 ? (
            <button
              type="button"
              onClick={() => setStep(2)}
              className="flex cursor-pointer items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 py-2 text-[12.5px] font-semibold text-[var(--accent-fg)] shadow-xs transition-opacity hover:opacity-92"
            >
              Continue
              <ArrowRight className="h-3.5 w-3.5" strokeWidth={2.2} />
            </button>
          ) : (
            <button
              type="button"
              disabled={initializing}
              onClick={() => void handleComplete()}
              className="flex cursor-pointer items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 py-2 text-[12.5px] font-semibold text-[var(--accent-fg)] shadow-xs transition-opacity hover:opacity-92 disabled:opacity-50"
            >
              {initializing ? 'Opening...' : 'Open Notify'}
              <Check className="h-3.5 w-3.5" strokeWidth={2.4} />
            </button>
          )}
        </div>
      </motion.div>
    </div>
  )
}
