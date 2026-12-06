import { useEffect, useState } from 'react'
import { Dialog, Popover } from 'radix-ui'
import { AnimatePresence, motion } from 'motion/react'
import { Check, ChevronDown, Folder, Home, Plus, X } from 'lucide-react'
import { FOLDER_COLORS, PAGE_SIZES, SPINE_COLORS, type PageSizeId } from '@shared/constants'
import type { CoverConfig, PaperTemplate, RevisionFlag } from '@shared/schemas'
import type { LibraryFolderEntry, LibraryNotebookEntry } from '@shared/types'
import { TRANSITION_MODAL, TRANSITION_POPOVER } from '@renderer/lib/motion'
import { PAPER_COLOR_PRESETS } from '@renderer/lib/templates'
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
  const [templateMenuOpen, setTemplateMenuOpen] = useState(false)
  const [sizeMenuOpen, setSizeMenuOpen] = useState(false)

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

  const activeTemplateLabel =
    TEMPLATE_OPTIONS.find((t) => t.id === template)?.label ?? 'College Ruled'
  const activeSizeInfo = PAGE_SIZES[pageSize]

  return (
    <Dialog.Root open={open} onOpenChange={(o) => !o && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm" />
        <Dialog.Content asChild>
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.form
              onSubmit={(e) => void handleSave(e)}
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={TRANSITION_MODAL}
              className="notify-glass max-h-[90vh] w-full max-w-[700px] overflow-y-auto rounded-3xl p-6"
            >
              <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-4">
                <div>
                  <Dialog.Title className="text-[17px] font-bold tracking-tight text-[var(--text-primary)]">
                    {editingNotebook ? 'Edit Notebook & Cover' : 'New Blank Notebook'}
                  </Dialog.Title>
                  <p className="mt-0.5 text-[12px] text-[var(--text-muted)]">
                    Customize your tactile cover, paper template, and dimensions.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close modal"
                  className="rounded-xl p-1.5 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-5 grid grid-cols-1 gap-6 sm:grid-cols-[204px_1fr]">
                {/* Left Studio Showcase Column */}
                <div className="flex flex-col items-center justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/75 p-5">
                  <div className="flex flex-col items-center">
                    <BookCoverGraphic
                      cover={cover}
                      title={title || 'Untitled Notebook'}
                      kind={editingNotebook?.kind ?? 'notebook'}
                      className="w-[144px] drop-shadow-xl"
                    />
                    <span className="mt-3 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      {COVER_STYLES.find((s) => s.id === cover.style)?.label ?? 'Kraft'} Cover
                    </span>
                  </div>

                  {/* Live Paper Summary Pill */}
                  <div className="mt-5 w-full space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 p-3 text-[11px]">
                    <div className="flex items-center justify-between">
                      <span className="text-[var(--text-muted)]">Template</span>
                      <span className="font-semibold text-[var(--text-primary)]">
                        {activeTemplateLabel}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[var(--text-muted)]">Format</span>
                      <span className="font-mono text-[10px] text-[var(--text-secondary)] tabular-nums">
                        {activeSizeInfo.width} × {activeSizeInfo.height} pt
                      </span>
                    </div>
                    <div className="pt-1.5 border-t border-[var(--border-subtle)]">
                      <div className="mb-1.5 text-[10px] text-[var(--text-muted)]">Paper Color</div>
                      <div className="flex items-center justify-between gap-1">
                        {PAPER_COLOR_PRESETS.map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            title={p.label}
                            onClick={() => setPaperColor(p.hex)}
                            className={`h-4.5 w-4.5 rounded-full border border-[var(--border-strong)] transition-transform hover:scale-110 ${
                              paperColor === p.hex
                                ? 'ring-2 ring-[var(--accent)] ring-offset-1 ring-offset-[var(--bg-surface)]'
                                : ''
                            }`}
                            style={{ backgroundColor: p.hex }}
                          />
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Right Configuration Column */}
                <div className="space-y-4">
                  <div>
                    <label className="mb-1.5 block text-[10.5px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      Notebook Title
                    </label>
                    <input
                      autoFocus
                      type="text"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="e.g. Organic Chemistry — Week 4"
                      className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-[13px] font-medium text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-colors focus:border-[var(--accent)] focus:outline-none"
                    />
                  </div>

                  {/* Single clean row for Cover Style — no awkward orphan wrap */}
                  <div>
                    <label className="mb-1.5 block text-[10.5px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      Cover Material
                    </label>
                    <div className="grid grid-cols-7 gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/80 p-1">
                      {COVER_STYLES.map((s) => {
                        const active = cover.style === s.id
                        return (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => setCover({ ...cover, style: s.id, mode: 'tactile' })}
                            className={`rounded-lg py-1.5 text-center text-[10.5px] font-medium transition-all ${
                              active
                                ? 'bg-[var(--accent-soft)] text-[var(--text-primary)] shadow-xs ring-1 ring-[var(--accent)]/50'
                                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                            }`}
                          >
                            {s.label}
                          </button>
                        )
                      })}
                    </div>
                  </div>

                  {/* Even 5x2 Color Grids with Active Checkmarks */}
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="mb-2 block text-[10.5px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                        Cover Color
                      </label>
                      <div className="grid grid-cols-5 gap-2">
                        {COVER_COLORS.map((hex) => {
                          const selected = cover.coverColor === hex
                          return (
                            <button
                              key={hex}
                              type="button"
                              onClick={() => setCover({ ...cover, coverColor: hex })}
                              className={`flex h-6.5 w-6.5 items-center justify-center rounded-full border border-white/15 transition-transform hover:scale-110 ${
                                selected
                                  ? 'ring-2 ring-[var(--accent)] ring-offset-2 ring-offset-[var(--bg-surface)]'
                                  : ''
                              }`}
                              style={{ backgroundColor: hex }}
                            >
                              {selected && <Check className="h-3.5 w-3.5 text-white drop-shadow-xs" strokeWidth={2.75} />}
                            </button>
                          )
                        })}
                      </div>
                    </div>

                    <div>
                      <label className="mb-2 block text-[10.5px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                        Spine Accent
                      </label>
                      <div className="grid grid-cols-5 gap-2">
                        {SPINE_COLORS.map((hex) => {
                          const selected = cover.spineColor === hex
                          return (
                            <button
                              key={hex}
                              type="button"
                              onClick={() => setCover({ ...cover, spineColor: hex })}
                              className={`flex h-6.5 w-6.5 items-center justify-center rounded-full border border-white/15 transition-transform hover:scale-110 ${
                                selected
                                  ? 'ring-2 ring-[var(--accent)] ring-offset-2 ring-offset-[var(--bg-surface)]'
                                  : ''
                              }`}
                              style={{ backgroundColor: hex }}
                            >
                              {selected && <Check className="h-3.5 w-3.5 text-white drop-shadow-xs" strokeWidth={2.75} />}
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  </div>

                  {/* Custom Studio Popover Dropdowns (replacing native <select>) */}
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1.5 block text-[10.5px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                        Paper Template
                      </label>
                      <Popover.Root open={templateMenuOpen} onOpenChange={setTemplateMenuOpen}>
                        <Popover.Trigger asChild>
                          <button
                            type="button"
                            className="flex w-full items-center justify-between rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-[12px] font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--accent)]/60"
                          >
                            <span className="truncate">{activeTemplateLabel}</span>
                            <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                          </button>
                        </Popover.Trigger>
                        <AnimatePresence>
                          {templateMenuOpen && (
                            <Popover.Portal forceMount>
                              <Popover.Content align="start" sideOffset={6} asChild>
                                <motion.div
                                  initial={{ opacity: 0, scale: 0.96, y: -4 }}
                                  animate={{ opacity: 1, scale: 1, y: 0 }}
                                  exit={{ opacity: 0, scale: 0.96, y: -4 }}
                                  transition={TRANSITION_POPOVER}
                                  className="notify-glass z-[70] w-[300px] rounded-2xl p-2 text-[12px]"
                                >
                                  <div className="grid max-h-56 grid-cols-2 gap-1 overflow-y-auto pr-0.5">
                                    {TEMPLATE_OPTIONS.map((t) => {
                                      const selected = template === t.id
                                      return (
                                        <button
                                          key={t.id}
                                          type="button"
                                          onClick={() => {
                                            setTemplate(t.id)
                                            setTemplateMenuOpen(false)
                                          }}
                                          className={`flex items-center justify-between rounded-xl px-2.5 py-2 text-left text-[11.5px] font-medium transition-colors ${
                                            selected
                                              ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                                              : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                                          }`}
                                        >
                                          <span className="truncate">{t.label}</span>
                                          {selected && <Check className="h-3 w-3 shrink-0" strokeWidth={2.5} />}
                                        </button>
                                      )
                                    })}
                                  </div>
                                </motion.div>
                              </Popover.Content>
                            </Popover.Portal>
                          )}
                        </AnimatePresence>
                      </Popover.Root>
                    </div>

                    {!editingNotebook ? (
                      <div>
                        <label className="mb-1.5 block text-[10.5px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                          Page Size
                        </label>
                        <Popover.Root open={sizeMenuOpen} onOpenChange={setSizeMenuOpen}>
                          <Popover.Trigger asChild>
                            <button
                              type="button"
                              className="flex w-full items-center justify-between rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-[12px] font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--accent)]/60"
                            >
                              <span className="truncate">{activeSizeInfo.label}</span>
                              <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                            </button>
                          </Popover.Trigger>
                          <AnimatePresence>
                            {sizeMenuOpen && (
                              <Popover.Portal forceMount>
                                <Popover.Content align="end" sideOffset={6} asChild>
                                  <motion.div
                                    initial={{ opacity: 0, scale: 0.96, y: -4 }}
                                    animate={{ opacity: 1, scale: 1, y: 0 }}
                                    exit={{ opacity: 0, scale: 0.96, y: -4 }}
                                    transition={TRANSITION_POPOVER}
                                    className="notify-glass z-[70] w-[228px] rounded-2xl p-1.5 text-[12px]"
                                  >
                                    {(Object.keys(PAGE_SIZES) as PageSizeId[]).map((id) => {
                                      const info = PAGE_SIZES[id]
                                      const selected = pageSize === id
                                      return (
                                        <button
                                          key={id}
                                          type="button"
                                          onClick={() => {
                                            setPageSize(id)
                                            setSizeMenuOpen(false)
                                          }}
                                          className={`flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left transition-colors ${
                                            selected
                                              ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                                              : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                                          }`}
                                        >
                                          <div>
                                            <div className="text-[12px] font-medium">{info.label}</div>
                                            <div className="font-mono text-[10px] text-[var(--text-muted)] tabular-nums">
                                              {info.width} × {info.height} pt
                                            </div>
                                          </div>
                                          {selected && <Check className="h-3.5 w-3.5 shrink-0" strokeWidth={2.5} />}
                                        </button>
                                      )
                                    })}
                                  </motion.div>
                                </Popover.Content>
                              </Popover.Portal>
                            )}
                          </AnimatePresence>
                        </Popover.Root>
                      </div>
                    ) : (
                      <div>
                        <label className="mb-1.5 block text-[10.5px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                          Cover Label Text
                        </label>
                        <input
                          type="text"
                          value={cover.labelText ?? ''}
                          onChange={(e) => setCover({ ...cover, labelText: e.target.value })}
                          placeholder="Optional plate text"
                          className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-[12px] text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                        />
                      </div>
                    )}
                  </div>

                  {/* Tags */}
                  <div>
                    <label className="mb-1.5 block text-[10.5px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      Tags
                    </label>
                    <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-2">
                      {tags.map((t) => (
                        <span
                          key={t}
                          className="flex items-center gap-1 rounded-lg bg-[var(--accent-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--accent)]"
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
                        className="min-w-[110px] flex-1 bg-transparent px-1.5 text-[12px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-6 flex justify-end gap-2.5 border-t border-[var(--border-subtle)] pt-4">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl px-4 py-2 text-[13px] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!title.trim() || saving}
                  className="rounded-xl bg-[var(--accent)] px-5 py-2 text-[13px] font-semibold text-[var(--accent-fg)] shadow-sm transition-opacity hover:opacity-90 disabled:opacity-40"
                >
                  {saving ? 'Saving...' : editingNotebook ? 'Save Changes' : 'Create Notebook'}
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
