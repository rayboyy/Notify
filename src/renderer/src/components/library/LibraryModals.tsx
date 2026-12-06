import { useEffect, useState } from 'react'
import { Dialog } from 'radix-ui'
import { motion } from 'motion/react'
import { Check, Folder, Home, Plus, X } from 'lucide-react'
import { FOLDER_COLORS, PAGE_SIZES, SPINE_COLORS, type PageSizeId } from '@shared/constants'
import type { CoverConfig, PaperTemplate, RevisionFlag } from '@shared/schemas'
import type { LibraryFolderEntry, LibraryNotebookEntry } from '@shared/types'
import { TRANSITION_MODAL } from '@renderer/lib/motion'
import { FolderGraphic } from './FolderCard'
import { BookCoverGraphic } from './NotebookCard'
import { FOLDER_ICON_OPTIONS } from './libraryHelpers'

const COVER_STYLES: Array<{ id: CoverConfig['style']; label: string }> = [
  { id: 'kraft', label: 'Kraft' },
  { id: 'leather', label: 'Leather' },
  { id: 'linen', label: 'Linen' },
  { id: 'matte', label: 'Matte' },
  { id: 'pastel', label: 'Pastel' },
  { id: 'minimal-grid', label: 'Grid' },
  { id: 'gradient', label: 'Studio' }
]

const COVER_COLORS = [
  '#a8937f',
  '#2d3142',
  '#3a5a40',
  '#4a4e69',
  '#7f5539',
  '#354f52',
  '#6d597a',
  '#b5838d',
  '#d4a373',
  '#1e293b'
]

const TEMPLATE_OPTIONS: Array<{ id: PaperTemplate; label: string }> = [
  { id: 'blank', label: 'Blank' },
  { id: 'ruled-college', label: 'College Ruled' },
  { id: 'ruled-narrow', label: 'Narrow Ruled' },
  { id: 'ruled-wide', label: 'Wide Ruled' },
  { id: 'cornell', label: 'Cornell Study' },
  { id: 'separator-margin', label: 'Correction Margin' },
  { id: 'separator-split', label: 'Split Column' },
  { id: 'grid-5mm', label: '5mm Grid' },
  { id: 'grid-10mm', label: '10mm Grid' },
  { id: 'grid-engineering', label: 'Engineering Grid' },
  { id: 'dot-grid', label: 'Dot Grid' },
  { id: 'isometric', label: 'Isometric 3D' },
  { id: 'hex-chem', label: 'Organic Chem Hex' },
  { id: 'checklist', label: 'Checklist' },
  { id: 'weekly-planner', label: 'Weekly Planner' },
  { id: 'music-staff', label: 'Music Staff' }
]

/* ============================================================================
   CREATE / EDIT FOLDER MODAL
   ============================================================================ */

interface FolderDialogProps {
  open: boolean
  editingFolder: LibraryFolderEntry | null
  onClose: () => void
  onSubmit: (data: { name: string; color: string; icon: string | null }) => Promise<void>
}

export function FolderDialog({ open, editingFolder, onClose, onSubmit }: FolderDialogProps) {
  const [name, setName] = useState('')
  const [color, setColor] = useState<string>(FOLDER_COLORS[2].hex)
  const [icon, setIcon] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    if (editingFolder) {
      setName(editingFolder.name)
      setColor(editingFolder.meta.color ?? FOLDER_COLORS[4].hex)
      setIcon(editingFolder.meta.icon ?? null)
    } else {
      setName('')
      setColor(FOLDER_COLORS[Math.floor(Math.random() * 6)].hex)
      setIcon(null)
    }
  }, [open, editingFolder])

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return
    setSaving(true)
    try {
      await onSubmit({ name: name.trim(), color, icon })
      onClose()
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog.Root open={open} onOpenChange={(o) => !o && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs" />
        <Dialog.Content asChild>
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.form
              onSubmit={(e) => void handleSave(e)}
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={TRANSITION_MODAL}
              className="notify-glass w-full max-w-[460px] rounded-2xl p-6"
            >
              <div className="flex items-center justify-between">
                <Dialog.Title className="text-[16px] font-semibold text-[var(--text-primary)]">
                  {editingFolder ? 'Edit Folder' : 'New Folder'}
                </Dialog.Title>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close modal"
                  className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-5 flex flex-col items-center">
                <FolderGraphic color={color} icon={icon} className="w-[126px]" />
              </div>

              <div className="mt-5 space-y-4">
                <div>
                  <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Folder Name
                  </label>
                  <input
                    autoFocus
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Physical Chem Notes"
                    className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-2 block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Folder Color
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    {FOLDER_COLORS.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        title={c.label}
                        onClick={() => setColor(c.hex)}
                        className={`flex h-6.5 w-6.5 items-center justify-center rounded-full transition-transform hover:scale-110 ${
                          color.toLowerCase() === c.hex.toLowerCase()
                            ? 'ring-2 ring-[var(--text-primary)] ring-offset-2 ring-offset-[var(--bg-surface)]'
                            : ''
                        }`}
                        style={{ backgroundColor: c.hex }}
                      >
                        {color.toLowerCase() === c.hex.toLowerCase() && (
                          <Check className="h-3.5 w-3.5 text-black/75" strokeWidth={2.75} />
                        )}
                      </button>
                    ))}
                    <label
                      title="Custom color"
                      className="flex h-6.5 w-6.5 cursor-pointer items-center justify-center rounded-full border border-dashed border-[var(--border-strong)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <input
                        type="color"
                        value={color}
                        onChange={(e) => setColor(e.target.value)}
                        className="sr-only"
                      />
                    </label>
                  </div>
                </div>

                <div>
                  <label className="mb-2 block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Optional Badge Icon
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => setIcon(null)}
                      className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-colors ${
                        icon === null
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                      }`}
                    >
                      None
                    </button>
                    {FOLDER_ICON_OPTIONS.map(({ id, label, Icon }) => (
                      <button
                        key={id}
                        type="button"
                        title={label}
                        onClick={() => setIcon(id)}
                        className={`flex h-8 w-8 items-center justify-center rounded-lg border transition-colors ${
                          icon === id
                            ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                        }`}
                      >
                        <Icon className="h-4 w-4" strokeWidth={1.75} />
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="mt-6 flex justify-end gap-2 border-t border-[var(--border-subtle)] pt-4">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl px-3.5 py-2 text-[13px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!name.trim() || saving}
                  className="rounded-xl bg-[var(--accent)] px-4 py-2 text-[13px] font-semibold text-[var(--accent-fg)] transition-opacity hover:opacity-90 disabled:opacity-40"
                >
                  {saving ? 'Saving...' : editingFolder ? 'Save Changes' : 'Create Folder'}
                </button>
              </div>
            </motion.form>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

/* ============================================================================
   CREATE / EDIT NOTEBOOK MODAL
   ============================================================================ */

interface NotebookDialogProps {
  open: boolean
  editingNotebook: LibraryNotebookEntry | null
  onClose: () => void
  onSubmit: (data: {
    title: string
    cover: CoverConfig
    defaultTemplate: PaperTemplate
    defaultPaperColor: string
    pageSize: PageSizeId
    tags: string[]
    favorite: boolean
    flag: RevisionFlag
  }) => Promise<void>
}

export function NotebookDialog({
  open,
  editingNotebook,
  onClose,
  onSubmit
}: NotebookDialogProps) {
  const [title, setTitle] = useState('')
  const [cover, setCover] = useState<CoverConfig>({
    mode: 'tactile',
    style: 'kraft',
    coverColor: '#a8937f',
    spineColor: '#e0483e',
    labelText: '',
    showLabel: true
  })
  const [template, setTemplate] = useState<PaperTemplate>('ruled-college')
  const [paperColor, setPaperColor] = useState('#1b1b22')
  const [pageSize, setPageSize] = useState<PageSizeId>('a4')
  const [tags, setTags] = useState<string[]>([])
  const [tagInput, setTagInput] = useState('')
  const [favorite, setFavorite] = useState(false)
  const [flag, setFlag] = useState<RevisionFlag>('none')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    if (editingNotebook) {
      const m = editingNotebook.manifest
      setTitle(m.title)
      setCover(m.cover)
      setTemplate(m.defaultTemplate)
      setPaperColor(m.defaultPaperColor)
      setTags(m.tags)
      setFavorite(m.favorite)
      setFlag(m.flag)
      setTagInput('')
    } else {
      setTitle('')
      setCover({
        mode: 'tactile',
        style: 'kraft',
        coverColor: '#a8937f',
        spineColor: SPINE_COLORS[Math.floor(Math.random() * 6)],
        labelText: '',
        showLabel: true
      })
      setTemplate('ruled-college')
      setPaperColor('#1b1b22')
      setPageSize('a4')
      setTags([])
      setFavorite(false)
      setFlag('none')
      setTagInput('')
    }
  }, [open, editingNotebook])

  const handleAddTag = () => {
    const clean = tagInput.trim().replace(/^#/, '')
    if (!clean || tags.includes(clean)) {
      setTagInput('')
      return
    }
    setTags([...tags, clean])
    setTagInput('')
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim()) return
    setSaving(true)
    try {
      await onSubmit({
        title: title.trim(),
        cover,
        defaultTemplate: template,
        defaultPaperColor: paperColor,
        pageSize,
        tags,
        favorite,
        flag
      })
      onClose()
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog.Root open={open} onOpenChange={(o) => !o && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs" />
        <Dialog.Content asChild>
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.form
              onSubmit={(e) => void handleSave(e)}
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={TRANSITION_MODAL}
              className="notify-glass max-h-[88vh] w-full max-w-[600px] overflow-y-auto rounded-2xl p-6"
            >
              <div className="flex items-center justify-between">
                <Dialog.Title className="text-[16px] font-semibold text-[var(--text-primary)]">
                  {editingNotebook ? 'Edit Book & Cover' : 'New Blank Notebook'}
                </Dialog.Title>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close modal"
                  className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-5 grid grid-cols-1 gap-6 sm:grid-cols-[150px_1fr]">
                {/* Live Book Preview */}
                <div className="flex flex-col items-center justify-start pt-1">
                  <BookCoverGraphic
                    cover={cover}
                    title={title || 'Notebook'}
                    kind={editingNotebook?.kind ?? 'notebook'}
                    className="w-[132px]"
                  />
                  <p className="mt-2.5 text-center text-[11px] text-[var(--text-muted)]">
                    Live Cover Preview
                  </p>
                </div>

                {/* Form Fields */}
                <div className="space-y-4">
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      Title
                    </label>
                    <input
                      autoFocus
                      type="text"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="e.g. Electrochemistry Notes"
                      className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-[13px] text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      Cover Style
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {COVER_STYLES.map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => setCover({ ...cover, style: s.id, mode: 'tactile' })}
                          className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                            cover.style === s.id
                              ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                          }`}
                        >
                          {s.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                        Cover Color
                      </label>
                      <div className="flex flex-wrap gap-1.5">
                        {COVER_COLORS.map((hex) => (
                          <button
                            key={hex}
                            type="button"
                            onClick={() => setCover({ ...cover, coverColor: hex })}
                            className={`h-5.5 w-5.5 rounded-full ${
                              cover.coverColor === hex
                                ? 'ring-2 ring-[var(--text-primary)] ring-offset-1 ring-offset-[var(--bg-surface)]'
                                : ''
                            }`}
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                        Spine Color
                      </label>
                      <div className="flex flex-wrap gap-1.5">
                        {SPINE_COLORS.map((hex) => (
                          <button
                            key={hex}
                            type="button"
                            onClick={() => setCover({ ...cover, spineColor: hex })}
                            className={`h-5.5 w-5.5 rounded-full ${
                              cover.spineColor === hex
                                ? 'ring-2 ring-[var(--text-primary)] ring-offset-1 ring-offset-[var(--bg-surface)]'
                                : ''
                            }`}
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                        Default Paper Template
                      </label>
                      <select
                        value={template}
                        onChange={(e) => setTemplate(e.target.value as PaperTemplate)}
                        className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-2.5 py-2 text-[12px] text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                      >
                        {TEMPLATE_OPTIONS.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    {!editingNotebook ? (
                      <div>
                        <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                          Page Size
                        </label>
                        <select
                          value={pageSize}
                          onChange={(e) => setPageSize(e.target.value as PageSizeId)}
                          className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-2.5 py-2 text-[12px] text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                        >
                          {(Object.keys(PAGE_SIZES) as PageSizeId[]).map((id) => (
                            <option key={id} value={id}>
                              {PAGE_SIZES[id].label}
                            </option>
                          ))}
                        </select>
                      </div>
                    ) : (
                      <div>
                        <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                          Cover Label Text
                        </label>
                        <input
                          type="text"
                          value={cover.labelText ?? ''}
                          onChange={(e) => setCover({ ...cover, labelText: e.target.value })}
                          placeholder="Optional plate text"
                          className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-2.5 py-2 text-[12px] text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                        />
                      </div>
                    )}
                  </div>

                  {/* Tags */}
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      Tags
                    </label>
                    <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-2">
                      {tags.map((t) => (
                        <span
                          key={t}
                          className="flex items-center gap-1 rounded-md bg-[var(--accent-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--accent)]"
                        >
                          #{t}
                          <button
                            type="button"
                            onClick={() => setTags(tags.filter((x) => x !== t))}
                            className="hover:text-[var(--text-primary)]"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </span>
                      ))}
                      <input
                        type="text"
                        value={tagInput}
                        onChange={(e) => setTagInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ',') {
                            e.preventDefault()
                            handleAddTag()
                          }
                        }}
                        placeholder="Add tag + Enter..."
                        className="min-w-[110px] flex-1 bg-transparent px-1 text-[12px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-6 flex justify-end gap-2 border-t border-[var(--border-subtle)] pt-4">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl px-3.5 py-2 text-[13px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!title.trim() || saving}
                  className="rounded-xl bg-[var(--accent)] px-4 py-2 text-[13px] font-semibold text-[var(--accent-fg)] transition-opacity hover:opacity-90 disabled:opacity-40"
                >
                  {saving ? 'Saving...' : editingNotebook ? 'Save Book' : 'Create Notebook'}
                </button>
              </div>
            </motion.form>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

/* ============================================================================
   MOVE TO FOLDER MODAL
   ============================================================================ */

interface MoveDialogProps {
  open: boolean
  itemCount: number
  allFolders: LibraryFolderEntry[]
  onClose: () => void
  onMove: (destRelPath: string) => Promise<void>
}

export function MoveDialog({ open, itemCount, allFolders, onClose, onMove }: MoveDialogProps) {
  const [dest, setDest] = useState('')
  const [moving, setMoving] = useState(false)

  useEffect(() => {
    if (open) setDest('')
  }, [open])

  const handleConfirm = async () => {
    setMoving(true)
    try {
      await onMove(dest)
      onClose()
    } finally {
      setMoving(false)
    }
  }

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
              className="notify-glass w-full max-w-[420px] rounded-2xl p-5"
            >
              <div className="flex items-center justify-between">
                <Dialog.Title className="text-[15px] font-semibold text-[var(--text-primary)]">
                  Move {itemCount} {itemCount === 1 ? 'item' : 'items'} to...
                </Dialog.Title>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close modal"
                  className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-4 max-h-64 space-y-1 overflow-y-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-2">
                <button
                  type="button"
                  onClick={() => setDest('')}
                  className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[13px] font-medium transition-colors ${
                    dest === ''
                      ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                  }`}
                >
                  <Home className="h-4 w-4" />
                  Library Root
                </button>

                {allFolders.map((f) => {
                  const depth = f.relPath.split('/').length - 1
                  return (
                    <button
                      key={f.relPath}
                      type="button"
                      onClick={() => setDest(f.relPath)}
                      style={{ paddingLeft: `${10 + depth * 16}px` }}
                      className={`flex w-full items-center gap-2 rounded-lg py-2 pr-2.5 text-left text-[13px] transition-colors ${
                        dest === f.relPath
                          ? 'bg-[var(--accent-soft)] font-semibold text-[var(--accent)]'
                          : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <Folder
                        className="h-4 w-4 shrink-0"
                        style={{
                          color: f.meta.color ?? '#5b7cfa',
                          fill: f.meta.color ?? '#5b7cfa'
                        }}
                      />
                      <span className="truncate">{f.name}</span>
                    </button>
                  )
                })}
              </div>

              <div className="mt-5 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl px-3.5 py-2 text-[13px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={moving}
                  onClick={() => void handleConfirm()}
                  className="rounded-xl bg-[var(--accent)] px-4 py-2 text-[13px] font-semibold text-[var(--accent-fg)] hover:opacity-90 disabled:opacity-40"
                >
                  {moving ? 'Moving...' : 'Move Here'}
                </button>
              </div>
            </motion.div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
