import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Popover } from 'radix-ui'
import { Pause, Play, RotateCcw, Timer } from 'lucide-react'
import { toast } from 'sonner'
import { TRANSITION_POPOVER } from '@renderer/lib/motion'

function playChime(): void {
  try {
    const ctx = new AudioContext()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(587.33, ctx.currentTime)
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.18)
    gain.gain.setValueAtTime(0.12, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.6)
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start()
    osc.stop(ctx.currentTime + 0.65)
  } catch {
    // ignore audio block
  }
}

export function PomodoroPopover() {
  const [open, setOpen] = useState(false)
  const [presetMin, setPresetMin] = useState(25)
  const [secondsLeft, setSecondsLeft] = useState(25 * 60)
  const [running, setRunning] = useState(false)

  useEffect(() => {
    if (!running) return
    const id = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setRunning(false)
          playChime()
          toast.success('Focus session complete! Take a short break.')
          return presetMin * 60
        }
        return prev - 1
      })
    }, 1000)
    return () => clearInterval(id)
  }, [presetMin, running])

  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, '0')
  const secs = String(secondsLeft % 60).padStart(2, '0')

  const selectPreset = (m: number) => {
    setRunning(false)
    setPresetMin(m)
    setSecondsLeft(m * 60)
  }

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <button
          type="button"
          title="Study Focus Timer (Pomodoro)"
          aria-label="Study Focus Timer"
          className={`app-no-drag mr-1 flex h-7 items-center gap-1.5 rounded-lg px-2 text-[12px] font-medium transition-colors ${
            running
              ? 'bg-[var(--accent-soft)] font-mono text-[var(--accent)] tabular-nums'
              : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
          }`}
        >
          <Timer className="h-3.5 w-3.5" strokeWidth={1.75} />
          {running && (
            <span>
              {mins}:{secs}
            </span>
          )}
        </button>
      </Popover.Trigger>

      <AnimatePresence>
        {open && (
          <Popover.Portal forceMount>
            <Popover.Content align="end" sideOffset={8} asChild>
              <motion.div
                initial={{ opacity: 0, scale: 0.96, y: -4 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: -4 }}
                transition={TRANSITION_POPOVER}
                className="notify-glass z-50 w-60 rounded-2xl p-4 text-center"
              >
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Focus Timer
                </p>
                <p className="mt-2 font-mono text-[32px] font-bold tracking-tight text-[var(--text-primary)] tabular-nums">
                  {mins}:{secs}
                </p>

                <div className="mt-3 grid grid-cols-3 gap-1">
                  {[25, 50, 5].map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => selectPreset(m)}
                      className={`rounded-lg border py-1 font-mono text-[11px] font-medium ${
                        presetMin === m
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                          : 'border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                      }`}
                    >
                      {m}m
                    </button>
                  ))}
                </div>

                <div className="mt-3.5 flex items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => setRunning(!running)}
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[var(--accent)] py-2 text-[12px] font-semibold text-[var(--accent-fg)] hover:opacity-90"
                  >
                    {running ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                    {running ? 'Pause' : 'Start'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRunning(false)
                      setSecondsLeft(presetMin * 60)
                    }}
                    title="Reset timer"
                    className="flex h-8 w-8 items-center justify-center rounded-xl border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                  </button>
                </div>
              </motion.div>
            </Popover.Content>
          </Popover.Portal>
        )}
      </AnimatePresence>
    </Popover.Root>
  )
}
