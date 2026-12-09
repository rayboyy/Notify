import type { DragEvent } from 'react'
import { motion } from 'motion/react'
import { DropdownMenu } from 'radix-ui'
import {
  Check,
  ChevronDown,
  Copy,
  Edit3,
  Flag,
  FolderInput,
  FolderOpen,
  Star,
  Trash2
} from 'lucide-react'
import type { LibraryNotebookEntry, MoveItemRef } from '@shared/types'
import type { CoverConfig, RevisionFlag } from '@shared/schemas'
import type { LibraryCardScale } from '@renderer/stores/libraryStore'
import { EASE_OUT_EXPO } from '@renderer/lib/motion'
import { darkenHex, formatShortDate } from './libraryHelpers'

interface NotebookCardProps {
  notebook: LibraryNotebookEntry
  scale: LibraryCardScale
  index: number
  selected: boolean
  selectMode: boolean
  onOpen: () => void
  onToggleSelect: () => void
  onEdit: () => void
  onToggleFavorite: () => void
  onSetFlag: (flag: RevisionFlag) => void
  onDuplicate: () => void
  onMove: () => void
  onReveal: () => void
  onDelete: () => void
}

const SCALE_WIDTH: Record<LibraryCardScale, string> = {
  sm: 'w-[92px]',
  md: 'w-[114px]',
  lg: 'w-[140px]'
}

const FLAG_COLORS: Record<Exclude<RevisionFlag, 'none'>, string> = {
  red: '#f43f5e',
  amber: '#f59e0b',
  green: '#10b981'
}

export function BookCoverGraphic({
  cover,
  title,
  kind,
  thumbUrl,
  className = 'w-[114px]'
}: {
  cover: CoverConfig
  title?: string
  kind: 'pdf' | 'notebook'
  thumbUrl?: string | null
  className?: string
}) {
  const baseColor = cover.coverColor || '#a8937f'
  const spineColor = cover.spineColor || '#e0483e'

  let bgStyle: React.CSSProperties = { backgroundColor: baseColor }
  if (cover.style === 'gradient') {
    bgStyle = {
      background: `linear-gradient(135deg, ${baseColor} 0%, ${darkenHex(baseColor, 0.32)} 100%)`
    }
  } else if (cover.style === 'minimal-grid') {
    bgStyle = {
      backgroundColor: baseColor,
      backgroundImage:
        'linear-gradient(to right, rgba(255,255,255,0.12) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.12) 1px, transparent 1px)',
      backgroundSize: '12px 12px'
    }
  } else if (cover.style === 'linen') {
    bgStyle = {
      backgroundColor: baseColor,
      backgroundImage:
        'repeating-linear-gradient(45deg, rgba(255,255,255,0.04) 0px, rgba(255,255,255,0.04) 2px, transparent 2px, transparent 4px)'
    }
  } else if (cover.style === 'leather') {
    bgStyle = {
      background: `radial-gradient(circle at 30% 20%, rgba(255,255,255,0.12), transparent 60%), ${darkenHex(baseColor, 0.14)}`
    }
  }

  return (
    <div
      className={`relative aspect-[0.74/1] overflow-hidden rounded-r-[10px] rounded-l-[4px] border border-white/12 shadow-[0_8px_18px_-6px_rgba(0,0,0,0.42),0_2px_6px_-2px_rgba(0,0,0,0.2)] transition-[transform,box-shadow] duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:-translate-y-1.5 group-hover:scale-[1.025] group-hover:shadow-[0_18px_30px_-8px_rgba(0,0,0,0.44),0_6px_12px_-4px_rgba(0,0,0,0.22)] group-active:-translate-y-0.5 group-active:scale-[0.985] group-active:duration-100 ${className}`}
      style={bgStyle}
    >
      {/* Subtle cover light-catch sheen on hover */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-10 bg-gradient-to-br from-white/18 via-white/[0.03] to-transparent opacity-0 transition-opacity duration-[260ms] ease-out group-hover:opacity-100"
      />
      {cover.mode === 'pdf-thumbnail' && thumbUrl ? (
        <img
          src={thumbUrl}
          alt={title ?? 'PDF Cover'}
          className="h-full w-full object-cover"
          draggable={false}
        />
      ) : (
        <>
          {/* Left colored book spine */}
          <div
            className="absolute inset-y-0 left-0 w-[13%]"
            style={{ backgroundColor: spineColor }}
          />
          {/* Subtle spine crease */}
          <div className="absolute inset-y-0 left-[13%] w-[2px] bg-black/22" />
          <div className="absolute inset-y-0 left-[15%] w-[1px] bg-white/15" />

          {/* Right-edge subtle page thickness */}
          <div className="absolute inset-y-1 right-0 w-[3px] bg-gradient-to-l from-black/25 to-transparent" />

          {/* Tactile white label plate (matching Screenshot 1) */}
          {cover.showLabel && (
            <div className="absolute left-[27%] right-[14%] top-[16%] flex min-h-[26px] flex-col items-center justify-center rounded-[5px] bg-white/95 px-2 py-1 shadow-xs">
              {cover.labelText ? (
                <span className="line-clamp-2 text-center text-[8px] font-semibold leading-tight text-neutral-800">
                  {cover.labelText}
                </span>
              ) : (
                <div className="w-full space-y-1">
                  <div className="h-[2px] w-full rounded bg-neutral-400/70" />
                  <div className="h-[2px] w-3/4 rounded bg-neutral-300/80" />
                </div>
              )}
            </div>
          )}

          {/* Subtle kind badge at bottom right */}
          <span className="absolute bottom-2 right-2 rounded bg-black/30 px-1.5 py-0.5 font-mono text-[8px] font-semibold uppercase tracking-wider text-white/85 backdrop-blur-xs">
            {kind === 'pdf' ? 'PDF' : 'NOTE'}
          </span>
        </>
      )}
    </div>
  )
}

export function NotebookCard({
  notebook,
  scale,
  index,
  selected,
  selectMode,
  onOpen,
  onToggleSelect,
  onEdit,
  onToggleFavorite,
  onSetFlag,
  onDuplicate,
  onMove,
  onReveal,
  onDelete
}: NotebookCardProps) {
  const { manifest } = notebook
  const thumbUrl = notebook.coverThumbRelPath
    ? `notify-vault://file/${encodeURIComponent(notebook.coverThumbRelPath)}`
    : null

  const progressPct =
    notebook.pageCount > 1 && manifest.lastPageIndex > 0
      ? Math.min(100, Math.round(((manifest.lastPageIndex + 1) / notebook.pageCount) * 100))
      : 0

  const handleDragStart = (e: DragEvent<HTMLDivElement>) => {
    const payload: MoveItemRef[] = [
      {
        kind: notebook.kind,
        relDir: notebook.relDir,
        entryName: notebook.entryFileName,
        notebookId: notebook.id
      }
    ]
    e.dataTransfer.setData('application/x-notify-items', JSON.stringify(payload))
    e.dataTransfer.effectAllowed = 'move'
  }

  return (
    <motion.div
      layout="position"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, delay: Math.min(index * 0.018, 0.18), ease: EASE_OUT_EXPO }}
      draggable
      onDragStart={handleDragStart as unknown as never}
      onClick={(e) => {
        if (selectMode || e.ctrlKey || e.metaKey) {
          onToggleSelect()
        } else {
          onOpen()
        }
      }}
      className={`group relative flex cursor-pointer flex-col items-center rounded-[20px] border p-4 transition-[background-color,border-color] duration-200 ease-out ${
        selected
          ? 'border-[var(--accent)] bg-[var(--accent-soft)]/70'
          : 'border-transparent bg-transparent hover:bg-[color-mix(in_srgb,var(--text-primary)_4.5%,transparent)]'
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
          aria-label={`Select ${notebook.title}`}
          className={`absolute left-3 top-3 z-10 flex h-5 w-5 items-center justify-center rounded-md border transition-colors ${
            selected
              ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
              : 'border-[var(--border-strong)] bg-[var(--bg-surface)]/80'
          }`}
        >
          {selected && <Check className="h-3.5 w-3.5" strokeWidth={2.5} />}
        </button>
      )}

      {/* Favorite & Flag Badges */}
      <div className="absolute right-3 top-3 z-10 flex items-center gap-1">
        {manifest.flag !== 'none' && (
          <span
            title={`Flag: ${manifest.flag}`}
            className="h-2.5 w-2.5 rounded-full ring-2 ring-[var(--bg-canvas)]"
            style={{ backgroundColor: FLAG_COLORS[manifest.flag] }}
          />
        )}
        {manifest.favorite && (
          <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400 drop-shadow-xs" />
        )}
      </div>

      <div className="relative">
        <BookCoverGraphic
          cover={manifest.cover}
          title={notebook.title}
          kind={notebook.kind}
          thumbUrl={thumbUrl}
          className={SCALE_WIDTH[scale]}
        />
        {progressPct > 0 && (
          <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-[var(--border-subtle)]">
            <div
              className="h-full rounded-full bg-[var(--accent)]"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        )}
      </div>

      {/* Title + Dropdown Chevron */}
      <div className="mt-3 flex max-w-full items-start justify-center gap-1">
        <span className="line-clamp-1 text-center text-[13px] font-medium text-[var(--text-primary)]">
          {notebook.title}
        </span>

        <DropdownMenu.Root>
          <DropdownMenu.Trigger asChild>
            <button
              type="button"
              onClick={(e) => e.stopPropagation()}
              aria-label={`Actions for ${notebook.title}`}
              className="group/btn flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-active)] hover:text-[var(--text-primary)] data-[state=open]:bg-[var(--accent-soft)] data-[state=open]:text-[var(--accent)]"
            >
              <ChevronDown
                className="h-3.5 w-3.5 transition-transform duration-150 group-data-[state=open]/btn:rotate-180"
                strokeWidth={2.2}
              />
            </button>
          </DropdownMenu.Trigger>

          <DropdownMenu.Portal>
            <DropdownMenu.Content
              align="end"
              sideOffset={8}
              onClick={(e) => e.stopPropagation()}
              className="notify-material notify-menu-animated z-50 min-w-[222px] rounded-2xl p-1.5 text-[13px] text-[var(--text-primary)] shadow-2xl outline-none"
            >
              {/* Clean Minimal Item Header */}
              <div className="mb-1 flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-2.5 pb-2 pt-1.5">
                <span className="max-w-[140px] truncate text-[12px] font-semibold text-[var(--text-primary)]">
                  {notebook.title}
                </span>
                <span className="shrink-0 rounded-md bg-[var(--bg-canvas)] px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                  {notebook.kind === 'pdf' ? 'PDF' : 'Book'}
                </span>
              </div>

              <DropdownMenu.Item
                onSelect={onEdit}
                className="flex cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2 font-medium outline-none transition-colors data-[highlighted]:bg-[var(--bg-hover)]"
              >
                <Edit3 className="h-4 w-4 text-[var(--text-secondary)]" strokeWidth={1.85} />
                Edit Book &amp; Cover
              </DropdownMenu.Item>
              <DropdownMenu.Item
                onSelect={onToggleFavorite}
                className="flex cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2 font-medium outline-none transition-colors data-[highlighted]:bg-[var(--bg-hover)]"
              >
                <Star
                  className={`h-4 w-4 ${
                    manifest.favorite ? 'fill-amber-400 text-amber-400' : 'text-[var(--text-secondary)]'
                  }`}
                  strokeWidth={1.85}
                />
                {manifest.favorite ? 'Remove Favorite' : 'Add to Favorites'}
              </DropdownMenu.Item>

              <DropdownMenu.Sub>
                <DropdownMenu.SubTrigger className="flex cursor-pointer items-center justify-between rounded-xl px-2.5 py-2 font-medium outline-none transition-colors data-[highlighted]:bg-[var(--bg-hover)] data-[state=open]:bg-[var(--bg-hover)]">
                  <span className="flex items-center gap-2.5">
                    <Flag
                      className="h-4 w-4 text-[var(--text-secondary)]"
                      strokeWidth={1.85}
                      style={
                        manifest.flag !== 'none'
                          ? { color: FLAG_COLORS[manifest.flag], fill: FLAG_COLORS[manifest.flag] }
                          : undefined
                      }
                    />
                    Revision Flag
                  </span>
                  <ChevronDown className="h-3.5 w-3.5 -rotate-90 text-[var(--text-muted)]" />
                </DropdownMenu.SubTrigger>
                <DropdownMenu.Portal>
                  <DropdownMenu.SubContent
                    sideOffset={8}
                    className="notify-material notify-menu-animated z-50 min-w-[164px] rounded-2xl p-1.5 text-[12.5px] text-[var(--text-primary)] shadow-2xl outline-none"
                  >
                    {(
                      [
                        { id: 'red', label: 'Revisit (Red)', color: '#f43f5e' },
                        { id: 'amber', label: 'Doubt (Amber)', color: '#f59e0b' },
                        { id: 'green', label: 'Mastered (Green)', color: '#10b981' },
                        { id: 'none', label: 'Clear Flag', color: 'transparent' }
                      ] as const
                    ).map((f) => (
                      <DropdownMenu.Item
                        key={f.id}
                        onSelect={() => onSetFlag(f.id)}
                        className="flex cursor-pointer items-center justify-between gap-2 rounded-xl px-2.5 py-2 font-medium outline-none transition-colors data-[highlighted]:bg-[var(--bg-hover)]"
                      >
                        <span className="flex items-center gap-2.5">
                          <span
                            className="h-3 w-3 rounded-full border border-[var(--border-strong)]"
                            style={{ backgroundColor: f.color }}
                          />
                          {f.label}
                        </span>
                        {manifest.flag === f.id && f.id !== 'none' && (
                          <Check className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={2.5} />
                        )}
                      </DropdownMenu.Item>
                    ))}
                  </DropdownMenu.SubContent>
                </DropdownMenu.Portal>
              </DropdownMenu.Sub>

              <DropdownMenu.Separator className="my-1 h-px bg-[var(--border-subtle)]" />

              <DropdownMenu.Item
                onSelect={onMove}
                className="flex cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2 font-medium outline-none transition-colors data-[highlighted]:bg-[var(--bg-hover)]"
              >
                <FolderInput className="h-4 w-4 text-[var(--text-secondary)]" strokeWidth={1.85} />
                Move to Folder...
              </DropdownMenu.Item>
              <DropdownMenu.Item
                onSelect={onDuplicate}
                className="flex cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2 font-medium outline-none transition-colors data-[highlighted]:bg-[var(--bg-hover)]"
              >
                <Copy className="h-4 w-4 text-[var(--text-secondary)]" strokeWidth={1.85} />
                Duplicate
              </DropdownMenu.Item>
              <DropdownMenu.Item
                onSelect={onReveal}
                className="flex cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2 font-medium outline-none transition-colors data-[highlighted]:bg-[var(--bg-hover)]"
              >
                <FolderOpen className="h-4 w-4 text-[var(--text-secondary)]" strokeWidth={1.85} />
                Reveal in Explorer
              </DropdownMenu.Item>

              <DropdownMenu.Separator className="my-1 h-px bg-[var(--border-subtle)]" />

              <DropdownMenu.Item
                onSelect={onDelete}
                className="flex cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2 font-medium text-rose-500 outline-none transition-colors data-[highlighted]:bg-rose-500/12"
              >
                <Trash2 className="h-4 w-4" strokeWidth={1.85} />
                Move to Trash
              </DropdownMenu.Item>
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>
      </div>

      {/* Page count & date subtitle (tabular-nums) */}
      <p className="mt-0.5 text-[11px] text-[var(--text-muted)] tabular-nums">
        {notebook.pageCount} {notebook.pageCount === 1 ? 'Page' : 'Pages'} ·{' '}
        {formatShortDate(manifest.updatedAt)}
      </p>
    </motion.div>
  )
}
