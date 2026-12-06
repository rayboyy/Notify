import { motion } from 'motion/react'
import { FolderInput, Star, Trash2, X } from 'lucide-react'
import { SPRING_SNAPPY } from '@renderer/lib/motion'

interface SelectionBarProps {
  count: number
  hasNotebooks: boolean
  onMove: () => void
  onFavorite: () => void
  onDelete: () => void
  onClear: () => void
}

export function SelectionBar({
  count,
  hasNotebooks,
  onMove,
  onFavorite,
  onDelete,
  onClear
}: SelectionBarProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 24, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 24, scale: 0.96 }}
      transition={SPRING_SNAPPY}
      className="notify-glass fixed bottom-6 left-1/2 z-40 flex -translate-x-1/2 items-center gap-2 rounded-2xl px-4 py-2.5 text-[12px]"
    >
      <span className="font-semibold text-[var(--text-primary)] tabular-nums">
        {count} selected
      </span>

      <span className="mx-1 h-4 w-px bg-[var(--border-subtle)]" />

      <button
        type="button"
        onClick={onMove}
        className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
      >
        <FolderInput className="h-3.5 w-3.5 text-[var(--accent)]" />
        Move
      </button>

      {hasNotebooks && (
        <button
          type="button"
          onClick={onFavorite}
          className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
        >
          <Star className="h-3.5 w-3.5 text-amber-400" />
          Favorite
        </button>
      )}

      <button
        type="button"
        onClick={onDelete}
        className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-medium text-rose-400 transition-colors hover:bg-rose-500/15"
      >
        <Trash2 className="h-3.5 w-3.5" />
        Trash
      </button>

      <span className="mx-1 h-4 w-px bg-[var(--border-subtle)]" />

      <button
        type="button"
        onClick={onClear}
        aria-label="Clear selection"
        className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </motion.div>
  )
}
