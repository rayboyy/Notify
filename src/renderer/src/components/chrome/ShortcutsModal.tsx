import { Dialog } from 'radix-ui'
import { motion } from 'motion/react'
import { Keyboard, X } from 'lucide-react'
import { TRANSITION_MODAL } from '@renderer/lib/motion'

interface ShortcutsModalProps {
  open: boolean
  onClose: () => void
}

const SHORTCUT_GROUPS = [
  {
    title: 'Inking & Tools',
    items: [
      ['P (×2 for flyout)', 'Pen Tool & 6 pen styles'],
      ['H (×2 for flyout)', 'Highlighter Tool'],
      ['E (×2 for flyout)', 'Eraser & Selective Filters'],
      ['L', 'Straight Line Tool'],
      ['S (×2 for flyout)', '16 Geometric Shapes'],
      ['A (×2 for flyout)', 'Lasso Selection & Filters'],
      ['T / M / N', 'Text Box / Math LaTeX / Sticky Note'],
      ['K / R / G', 'Laser Pointer / Ruler / Protractor'],
      ['V or Space+Drag', 'Pan Canvas']
    ]
  },
  {
    title: 'Navigation & Actions',
    items: [
      ['Ctrl + K', 'Global Command Palette'],
      ['Ctrl + F', 'Search inside PDF & Notes'],
      ['Ctrl + Z / Ctrl + Y', 'Undo / Redo (200 steps)'],
      ['Ctrl + C / Ctrl + V', 'Copy Vector Selection / Paste Image or Vector'],
      ['Ctrl + D / Del', 'Duplicate / Delete Selection'],
      ['Ctrl + + / - / 0', 'Zoom In / Out / Reset 100%'],
      ['Alt + ← / → or Mouse4/5', 'Library Back / Forward'],
      ['Ctrl + , / Ctrl + /', 'Settings / Shortcuts Cheat Sheet'],
      ['F11', 'Toggle Fullscreen Zen Mode']
    ]
  }
]

export function ShortcutsModal({ open, onClose }: ShortcutsModalProps) {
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
              className="notify-glass max-h-[84vh] w-full max-w-[660px] overflow-y-auto rounded-2xl p-6"
            >
              <div className="flex items-center justify-between">
                <Dialog.Title className="flex items-center gap-2 text-[16px] font-semibold text-[var(--text-primary)]">
                  <Keyboard className="h-4.5 w-4.5 text-[var(--accent)]" />
                  Keyboard Shortcuts &amp; Power Tips
                </Dialog.Title>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close shortcuts"
                  className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2">
                {SHORTCUT_GROUPS.map((group) => (
                  <div key={group.title}>
                    <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      {group.title}
                    </h3>
                    <div className="space-y-1.5">
                      {group.items.map(([keys, desc]) => (
                        <div
                          key={keys}
                          className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)]/70 px-2.5 py-1.5 text-[12px]"
                        >
                          <span className="text-[var(--text-secondary)]">{desc}</span>
                          <kbd className="shrink-0 rounded bg-[var(--bg-elevated)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--accent)]">
                            {keys}
                          </kbd>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </motion.div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
