import { useState } from 'react'
import { motion, AnimatePresence } from 'motion/react'
import { Popover } from 'radix-ui'
import { BookPlus, FileUp, FolderOpen, FolderPlus, Plus } from 'lucide-react'
import type { LibraryCardScale } from '@renderer/stores/libraryStore'
import { TRANSITION_POPOVER } from '@renderer/lib/motion'

interface CreateCardProps {
  scale: LibraryCardScale
  onNewFolder: () => void
  onNewNotebook: () => void
  onImportPdfs: () => void
  onRevealFolder: () => void
}

const SCALE_BOX: Record<LibraryCardScale, string> = {
  sm: 'w-[92px]',
  md: 'w-[114px]',
  lg: 'w-[140px]'
}

export function CreateCard({
  scale,
  onNewFolder,
  onNewNotebook,
  onImportPdfs,
  onRevealFolder
}: CreateCardProps) {
  const [open, setOpen] = useState(false)

  return (
    <div className="flex flex-col items-center p-4">
      <Popover.Root open={open} onOpenChange={setOpen}>
        <Popover.Trigger asChild>
          <button
            type="button"
            aria-label="Create new folder, notebook, or import PDF"
            className={`group flex aspect-[0.74/1] flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[var(--accent)]/55 bg-[var(--accent-soft)]/20 text-[var(--accent)] transition-all duration-200 hover:border-[var(--accent)] hover:bg-[var(--accent-soft)]/45 hover:-translate-y-1 ${SCALE_BOX[scale]}`}
          >
            <Plus
              className="h-8 w-8 transition-transform duration-200 group-hover:scale-110"
              strokeWidth={1.6}
            />
          </button>
        </Popover.Trigger>

        <AnimatePresence>
          {open && (
            <Popover.Portal forceMount>
              <Popover.Content align="center" sideOffset={10} asChild>
                <motion.div
                  initial={{ opacity: 0, scale: 0.95, y: -4 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95, y: -4 }}
                  transition={TRANSITION_POPOVER}
                  className="notify-glass z-50 w-52 rounded-xl p-1.5 text-[12px] text-[var(--text-primary)]"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false)
                      onNewFolder()
                    }}
                    className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left font-medium transition-colors hover:bg-[var(--bg-hover)]"
                  >
                    <FolderPlus className="h-4 w-4 text-[var(--accent)]" strokeWidth={1.75} />
                    New Folder
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false)
                      onNewNotebook()
                    }}
                    className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left font-medium transition-colors hover:bg-[var(--bg-hover)]"
                  >
                    <BookPlus className="h-4 w-4 text-[var(--accent)]" strokeWidth={1.75} />
                    New Blank Notebook
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false)
                      onImportPdfs()
                    }}
                    className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left font-medium transition-colors hover:bg-[var(--bg-hover)]"
                  >
                    <FileUp className="h-4 w-4 text-[var(--accent)]" strokeWidth={1.75} />
                    Import PDF(s)
                  </button>
                  <div className="my-1 h-px bg-[var(--border-subtle)]" />
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false)
                      onRevealFolder()
                    }}
                    className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                  >
                    <FolderOpen className="h-4 w-4" strokeWidth={1.75} />
                    Open in File Explorer
                  </button>
                </motion.div>
              </Popover.Content>
            </Popover.Portal>
          )}
        </AnimatePresence>
      </Popover.Root>
      <span className="mt-3 text-[12px] font-medium text-[var(--text-muted)]">Add New</span>
    </div>
  )
}
