import { useState, type DragEvent } from 'react'
import { motion } from 'motion/react'
import { DropdownMenu } from 'radix-ui'
import {
  Check,
  ChevronDown,
  FolderInput,
  FolderOpen,
  Palette,
  Trash2
} from 'lucide-react'
import type { LibraryFolderEntry, MoveItemRef } from '@shared/types'
import type { LibraryCardScale } from '@renderer/stores/libraryStore'
import { EASE_OUT_EXPO } from '@renderer/lib/motion'
import { darkenHex, getFolderIcon } from './libraryHelpers'

interface FolderCardProps {
  folder: LibraryFolderEntry
  scale: LibraryCardScale
  index: number
  selected: boolean
  selectMode: boolean
  onOpen: () => void
  onToggleSelect: () => void
  onEdit: () => void
  onMove: () => void
  onReveal: () => void
  onDelete: () => void
  onDropItems: (items: MoveItemRef[], destRelPath: string) => void
}

const SCALE_WIDTH: Record<LibraryCardScale, string> = {
  sm: 'w-[106px]',
  md: 'w-[132px]',
  lg: 'w-[160px]'
}

export function FolderGraphic({
  color,
  icon,
  className = 'w-[132px]'
}: {
  color: string
  icon?: string | null
  className?: string
}) {
  const backColor = darkenHex(color, 0.22)
  const IconComp = getFolderIcon(icon)

  return (
    <div className={`relative aspect-[1.24/1] select-none ${className}`}>
      {/* Back tab & folder shell */}
      <svg
        viewBox="0 0 140 112"
        className="h-full w-full drop-shadow-[0_8px_14px_rgba(0,0,0,0.34)]"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M12 10C12 5.58 15.58 2 20 2H50.5C54.1 2 57.4 3.9 59.2 7L63 13.5H124C130.63 13.5 136 18.87 136 25.5V96C136 103.73 129.73 110 122 110H18C10.27 110 4 103.73 4 96V22C4 15.37 8.5 10 12 10Z"
          fill={backColor}
        />
      </svg>

      {/* Crisp white paper peek inside folder */}
      <div
        className="pointer-events-none absolute left-[10%] right-[10%] top-[17%] h-[22%] rounded-t-[6px] bg-white/95 shadow-xs transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:-translate-y-1"
      />

      {/* Front colored flap */}
      <div
        className="pointer-events-none absolute inset-x-[3%] bottom-[2%] top-[24%] flex items-center justify-center rounded-[12px] border-t border-white/25 transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-y-[1px]"
        style={{
          background: `linear-gradient(180deg, ${color} 0%, ${darkenHex(color, 0.08)} 100%)`
        }}
      >
        {IconComp && (
          <IconComp className="h-6 w-6 text-black/25 mix-blend-multiply" strokeWidth={2} />
        )}
      </div>
    </div>
  )
}

export function FolderCard({
  folder,
  scale,
  index,
  selected,
  selectMode,
  onOpen,
  onToggleSelect,
  onEdit,
  onMove,
  onReveal,
  onDelete,
  onDropItems
}: FolderCardProps) {
  const [dragOver, setDragOver] = useState(false)
  const color = folder.meta.color || '#5b7cfa'

  const handleDragStart = (e: DragEvent<HTMLDivElement>) => {
    const payload: MoveItemRef[] = [
      { kind: 'folder', relDir: folder.parentRelPath, entryName: folder.name }
    ]
    e.dataTransfer.setData('application/x-notify-items', JSON.stringify(payload))
    e.dataTransfer.effectAllowed = 'move'
  }

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    if (e.dataTransfer.types.includes('application/x-notify-items')) {
      e.preventDefault()
      e.dataTransfer.dropEffect = 'move'
      if (!dragOver) setDragOver(true)
    }
  }

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    setDragOver(false)
    const raw = e.dataTransfer.getData('application/x-notify-items')
    if (!raw) return
    e.preventDefault()
    e.stopPropagation()
    try {
      const items = JSON.parse(raw) as MoveItemRef[]
      onDropItems(items, folder.relPath)
    } catch {
      // ignore invalid drag payload
    }
  }

  return (
    <motion.div
      layout="position"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, delay: Math.min(index * 0.018, 0.18), ease: EASE_OUT_EXPO }}
      draggable
      onDragStart={handleDragStart as unknown as never}
      onDragOver={handleDragOver as unknown as never}
      onDragLeave={() => setDragOver(false)}
      onDrop={handleDrop as unknown as never}
      onClick={(e) => {
        if (selectMode || e.ctrlKey || e.metaKey) {
          onToggleSelect()
        } else {
          onOpen()
        }
      }}
      className={`group relative flex cursor-pointer flex-col items-center rounded-2xl border p-4 transition-colors ${
        dragOver
          ? 'border-[var(--accent)] bg-[var(--accent-soft)] ring-2 ring-[var(--accent)]/40'
          : selected
            ? 'border-[var(--accent)] bg-[var(--accent-soft)]/70'
            : 'border-transparent bg-transparent hover:border-[var(--border-subtle)] hover:bg-[var(--bg-hover)]'
      }`}
    >
      {/* Multi-select checkbox */}
      {(selectMode || selected) && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            onToggleSelect()
          }}
          aria-label={`Select ${folder.name}`}
          className={`absolute left-3 top-3 z-10 flex h-5 w-5 items-center justify-center rounded-md border transition-colors ${
            selected
              ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
              : 'border-[var(--border-strong)] bg-[var(--bg-surface)]/80'
          }`}
        >
          {selected && <Check className="h-3.5 w-3.5" strokeWidth={2.5} />}
        </button>
      )}

      {/* Item count pill */}
      {folder.itemCount > 0 && (
        <span className="absolute right-3 top-3 rounded-full bg-[var(--bg-elevated)]/90 px-1.5 py-0.5 font-mono text-[10px] font-medium text-[var(--text-secondary)] opacity-0 tabular-nums transition-opacity group-hover:opacity-100">
          {folder.itemCount}
        </span>
      )}

      <FolderGraphic color={color} icon={folder.meta.icon} className={SCALE_WIDTH[scale]} />

      {/* Title + Chevron Context Menu */}
      <div className="mt-3 flex max-w-full items-start justify-center gap-1">
        <span className="line-clamp-2 text-center text-[13px] font-medium leading-snug text-[var(--text-primary)]">
          {folder.name}
        </span>

        <DropdownMenu.Root>
          <DropdownMenu.Trigger asChild>
            <button
              type="button"
              onClick={(e) => e.stopPropagation()}
              aria-label={`Actions for ${folder.name}`}
              className="mt-0.5 flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-active)] hover:text-[var(--text-primary)]"
            >
              <ChevronDown className="h-3.5 w-3.5" strokeWidth={2} />
            </button>
          </DropdownMenu.Trigger>

          <DropdownMenu.Portal>
            <DropdownMenu.Content
              align="end"
              sideOffset={6}
              onClick={(e) => e.stopPropagation()}
              className="notify-glass z-50 min-w-[180px] rounded-xl p-1.5 text-[12px] text-[var(--text-primary)]"
            >
              <DropdownMenu.Item
                onSelect={onOpen}
                className="flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 outline-none hover:bg-[var(--bg-hover)]"
              >
                <FolderOpen className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                Open Folder
              </DropdownMenu.Item>
              <DropdownMenu.Item
                onSelect={onEdit}
                className="flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 outline-none hover:bg-[var(--bg-hover)]"
              >
                <Palette className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                Rename &amp; Customize
              </DropdownMenu.Item>
              <DropdownMenu.Item
                onSelect={onMove}
                className="flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 outline-none hover:bg-[var(--bg-hover)]"
              >
                <FolderInput className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                Move to Folder...
              </DropdownMenu.Item>
              <DropdownMenu.Item
                onSelect={onReveal}
                className="flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 outline-none hover:bg-[var(--bg-hover)]"
              >
                <FolderOpen className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                Reveal in Explorer
              </DropdownMenu.Item>
              <DropdownMenu.Separator className="my-1 h-px bg-[var(--border-subtle)]" />
              <DropdownMenu.Item
                onSelect={onDelete}
                className="flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-rose-400 outline-none hover:bg-rose-500/15"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Move to Trash
              </DropdownMenu.Item>
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>
      </div>
    </motion.div>
  )
}
