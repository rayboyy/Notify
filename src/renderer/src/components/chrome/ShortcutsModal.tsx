import { Dialog } from 'radix-ui'
import { motion } from 'motion/react'
import { Keyboard, X } from 'lucide-react'

interface ShortcutsModalProps {
  open: boolean
  onClose: () => void
}

interface ShortcutItem {
  label: string
  keys: string[]
}

const SHORTCUT_GROUPS: Array<{ title: string; items: ShortcutItem[] }> = [
  {
    title: 'Tools',
    items: [
      { label: 'Pen', keys: ['P'] },
      { label: 'Highlighter', keys: ['H'] },
      { label: 'Eraser', keys: ['E'] },
      { label: 'Line / Shapes', keys: ['L', 'S'] },
      { label: 'Select / Lasso', keys: ['A'] },
      { label: 'Laser Pointer', keys: ['K'] },
      { label: 'Ruler / Protractor', keys: ['R', 'G'] },
      { label: 'Text / Math / Sticky', keys: ['T', 'M', 'N'] },
      { label: 'Pan Canvas', keys: ['V'] }
    ]
  },
  {
    title: 'Actions',
    items: [
      { label: 'Undo / Redo', keys: ['Ctrl', 'Z', 'Y'] },
      { label: 'Copy / Paste', keys: ['Ctrl', 'C', 'V'] },
      { label: 'Search Page', keys: ['Ctrl', 'F'] },
      { label: 'Command Palette', keys: ['Ctrl', 'K'] },
      { label: 'Zoom In / Out', keys: ['Ctrl', '+', '−'] },
      { label: 'Hide / Show Top Bar', keys: ['Ctrl', '\\'] },
      { label: 'Duplicate / Delete', keys: ['Ctrl', 'D'] },
      { label: 'Settings', keys: ['Ctrl', ','] },
      { label: 'Fullscreen', keys: ['F11'] }
    ]
  }
]

function KeyCap({ children }: { children: string }) {
  return (
    <kbd className="inline-flex h-6 min-w-[24px] items-center justify-center rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] px-1.5 text-[11px] font-semibold text-[var(--text-primary)] shadow-[0_1px_0_var(--border-strong)]">
      {children}
    </kbd>
  )
}

export function ShortcutsModal({ open, onClose }: ShortcutsModalProps) {
  return (
    <Dialog.Root open={open} onOpenChange={(o) => !o && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/50" />
        <Dialog.Content asChild>
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 6 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
              className="notify-material flex max-h-[86vh] w-full max-w-[600px] flex-col overflow-hidden rounded-3xl shadow-2xl outline-none"
            >
              {/* Clean Header */}
              <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-6 py-4">
                <Dialog.Title className="flex items-center gap-2.5 text-[17px] font-bold tracking-tight text-[var(--text-primary)]">
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
                    <Keyboard className="h-4 w-4" strokeWidth={2} />
                  </span>
                  Keyboard Shortcuts
                </Dialog.Title>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close shortcuts"
                  className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] active:scale-95"
                >
                  <X className="h-4.5 w-4.5" />
                </button>
              </div>

              {/* Clean 2-Column Scannable List */}
              <div className="grid min-h-0 flex-1 grid-cols-1 gap-6 overflow-y-auto px-6 py-5 sm:grid-cols-2">
                {SHORTCUT_GROUPS.map((group) => (
                  <div key={group.title}>
                    <h3 className="mb-2.5 px-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      {group.title}
                    </h3>
                    <div className="divide-y divide-[var(--border-subtle)] rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3">
                      {group.items.map((item) => (
                        <div
                          key={item.label}
                          className="flex h-10 items-center justify-between gap-3 text-[13px]"
                        >
                          <span className="truncate font-medium text-[var(--text-secondary)]">
                            {item.label}
                          </span>
                          <div className="flex shrink-0 items-center gap-1">
                            {item.keys.map((k, idx) => (
                              <KeyCap key={`${k}-${idx}`}>{k}</KeyCap>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              {/* Subtle Footer Tip */}
              <div className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/70 px-6 py-3 text-center text-[11.5px] text-[var(--text-muted)]">
                Press a tool key twice (<span className="font-semibold text-[var(--text-secondary)]">P, H, E, S, A</span>) for settings · Hold{' '}
                <span className="font-semibold text-[var(--text-secondary)]">Space</span> to pan ·{' '}
                <span className="font-semibold text-[var(--text-secondary)]">Esc</span> to deselect
              </div>
            </motion.div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
