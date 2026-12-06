import { useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'motion/react'
import { ArrowLeft, ArrowRight, Check, FolderOpen, HardDrive, ShieldCheck, Sparkles } from 'lucide-react'
import { toast } from 'sonner'
import { ACCENT_META, THEME_META } from '@shared/settingsSchema'
import { useSettingsStore } from '@renderer/stores/settingsStore'
import { SPRING_SNAPPY, TRANSITION_MODAL, TRANSITION_VIEW } from '@renderer/lib/motion'
import { NotifyLogo } from './Titlebar'

export function OnboardingModal() {
  const { settings, load, setTheme, setAccent, setMica } = useSettingsStore()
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
      toast.error('Please select a local Windows folder for your Notify library.')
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
      toast.success(result.created ? 'Local Notify library created' : 'Connected to existing Notify library', {
        description: result.vaultPath
      })
    } finally {
      setInitializing(false)
    }
  }

  return (
    <div className="relative z-10 flex h-full w-full items-center justify-center p-6">
      <motion.div
        initial={{ opacity: 0, y: 12, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: -8, scale: 0.98 }}
        transition={TRANSITION_MODAL}
        className="notify-glass w-full max-w-[560px] overflow-hidden rounded-2xl p-7"
      >
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <NotifyLogo size={26} />
            <div>
              <h1 className="text-[20px] font-semibold tracking-tight text-[var(--text-primary)]">
                Welcome to Notify
              </h1>
              <p className="text-[12px] text-[var(--text-secondary)]">
                Local-first PDF studio &amp; digital notebook for Windows
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
            <span
              className={`h-2 w-2 rounded-full transition-colors ${
                step === 1 ? 'bg-[var(--accent)]' : 'bg-[var(--border-strong)]'
              }`}
            />
            <span
              className={`h-2 w-2 rounded-full transition-colors ${
                step === 2 ? 'bg-[var(--accent)]' : 'bg-[var(--border-strong)]'
              }`}
            />
            <span className="ml-1">{step}/2</span>
          </div>
        </div>

        {/* Step Body */}
        <div className="mt-6 min-h-[250px]">
          <AnimatePresence mode="wait" initial={false}>
            {step === 1 ? (
              <motion.div
                key="step-1"
                initial={{ opacity: 0, x: -16 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -16 }}
                transition={TRANSITION_VIEW}
                className="space-y-4"
              >
                <div>
                  <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
                    Choose your local Windows library folder
                  </h2>
                  <p className="mt-1 text-[13px] leading-relaxed text-[var(--text-secondary)]">
                    Every folder and PDF you organize in Notify lives directly inside this Windows
                    folder. No database, no cloud account, and your original PDFs stay untouched.
                  </p>
                </div>

                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5">
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Library Folder Path
                  </label>
                  <div className="mt-2 flex items-center gap-2">
                    <div className="flex min-w-0 flex-1 items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2">
                      <HardDrive className="h-4 w-4 shrink-0 text-[var(--accent)]" strokeWidth={1.75} />
                      <span className="truncate font-mono text-[12px] text-[var(--text-primary)]">
                        {vaultPath || 'Loading default path...'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={handleBrowse}
                      className="flex shrink-0 items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3 py-2 text-[12px] font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-active)]"
                    >
                      <FolderOpen className="h-3.5 w-3.5" strokeWidth={1.75} />
                      Browse...
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5 pt-1">
                  <div className="flex items-start gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/60 p-3">
                    <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]" strokeWidth={1.75} />
                    <div>
                      <p className="text-[12px] font-semibold text-[var(--text-primary)]">100% Local Storage</p>
                      <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                        Open your folders &amp; PDFs anytime in Windows Explorer.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/60 p-3">
                    <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]" strokeWidth={1.75} />
                    <div>
                      <p className="text-[12px] font-semibold text-[var(--text-primary)]">Fast Per-Page Saves</p>
                      <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                        Built for 400+ page textbooks with crash-safe atomic JSON.
                      </p>
                    </div>
                  </div>
                </div>
              </motion.div>
            ) : (
              <motion.div
                key="step-2"
                initial={{ opacity: 0, x: 16 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 16 }}
                transition={TRANSITION_VIEW}
                className="space-y-4"
              >
                <div>
                  <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
                    Personalize your workspace
                  </h2>
                  <p className="mt-1 text-[13px] text-[var(--text-secondary)]">
                    Pick a surface theme and accent color. Changes preview live and can be switched
                    anytime from the titlebar.
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  {THEME_META.map((t) => {
                    const active = settings.theme === t.id
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => void setTheme(t.id)}
                        className={`flex items-start gap-2.5 rounded-xl border p-3 text-left transition-colors ${
                          active
                            ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)]'
                        }`}
                      >
                        <div className="mt-0.5 flex shrink-0 -space-x-1">
                          <span
                            className="h-4 w-4 rounded-full border border-white/25"
                            style={{ backgroundColor: t.swatches[0] }}
                          />
                          <span
                            className="h-4 w-4 rounded-full border border-white/25"
                            style={{ backgroundColor: t.swatches[1] }}
                          />
                        </div>
                        <div className="min-w-0">
                          <p className="text-[13px] font-semibold text-[var(--text-primary)]">{t.label}</p>
                          <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">{t.description}</p>
                        </div>
                      </button>
                    )
                  })}
                </div>

                <div>
                  <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Accent Color
                  </p>
                  <div className="flex items-center gap-2.5">
                    {ACCENT_META.map((a) => {
                      const active = settings.accent === a.id
                      return (
                        <button
                          key={a.id}
                          type="button"
                          title={a.label}
                          aria-label={`Select ${a.label} accent`}
                          onClick={() => void setAccent(a.id)}
                          className="relative flex h-8 w-8 items-center justify-center rounded-full transition-transform hover:scale-110"
                        >
                          <span className="h-5 w-5 rounded-full" style={{ backgroundColor: a.color }} />
                          {active && (
                            <motion.span
                              layoutId="onboarding-accent-ring"
                              transition={SPRING_SNAPPY}
                              className="absolute inset-0 rounded-full ring-2 ring-[var(--accent)] ring-offset-2 ring-offset-[var(--bg-surface)]"
                            />
                          )}
                        </button>
                      )
                    })}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => void setMica(!settings.useMicaBackdrop)}
                  className="flex w-full items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-left transition-colors hover:bg-[var(--bg-hover)]"
                >
                  <div>
                    <p className="text-[13px] font-medium text-[var(--text-primary)]">
                      Windows 11 Mica Translucent Backdrop
                    </p>
                    <p className="text-[11px] text-[var(--text-secondary)]">
                      Subtly blends your Windows desktop wallpaper behind Notify&apos;s surface
                    </p>
                  </div>
                  <span
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md ${
                      settings.useMicaBackdrop
                        ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                        : 'border border-[var(--border-strong)]'
                    }`}
                  >
                    {settings.useMicaBackdrop && <Check className="h-3.5 w-3.5" strokeWidth={2.5} />}
                  </span>
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Footer Actions */}
        <div className="mt-6 flex items-center justify-between border-t border-[var(--border-subtle)] pt-4">
          {step === 2 ? (
            <button
              type="button"
              onClick={() => setStep(1)}
              className="flex items-center gap-1.5 rounded-lg px-3 py-2 text-[13px] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              <ArrowLeft className="h-4 w-4" strokeWidth={1.75} />
              Back
            </button>
          ) : (
            <span className="text-[11px] text-[var(--text-muted)]">You can switch vaults anytime later</span>
          )}

          {step === 1 ? (
            <button
              type="button"
              onClick={() => setStep(2)}
              className="flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 py-2 text-[13px] font-semibold text-[var(--accent-fg)] transition-opacity hover:opacity-90"
            >
              Continue
              <ArrowRight className="h-4 w-4" strokeWidth={2} />
            </button>
          ) : (
            <button
              type="button"
              disabled={initializing}
              onClick={() => void handleComplete()}
              className="flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 py-2 text-[13px] font-semibold text-[var(--accent-fg)] transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              {initializing ? 'Creating Vault...' : 'Create & Open Vault'}
              <Check className="h-4 w-4" strokeWidth={2.25} />
            </button>
          )}
        </div>
      </motion.div>
    </div>
  )
}
