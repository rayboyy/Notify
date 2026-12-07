import { useEffect, useState } from 'react'
import { Dialog, Popover } from 'radix-ui'
import { motion } from 'motion/react'
import { Check, ChevronDown, Copy, Folder, Home, Plus, X } from 'lucide-react'
import { FOLDER_COLORS, PAGE_SIZES, SPINE_COLORS, type PageSizeId } from '@shared/constants'
import type { CoverConfig, PaperTemplate, RevisionFlag } from '@shared/schemas'
import type { LibraryFolderEntry, LibraryNotebookEntry } from '@shared/types'
import { TRANSITION_MODAL } from '@renderer/lib/motion'
import { PAPER_COLOR_PRESETS } from '@renderer/lib/templates'
import { FolderGraphic } from './FolderCard'
import { BookCoverGraphic } from './NotebookCard'
import { FOLDER_ICON_OPTIONS } from './libraryHelpers'
import { PaperTemplatePreview } from '@renderer/components/shared/PaperTemplatePreview'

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
  onDuplicate?: () => Promise<void>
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
  onDuplicate,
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
  const [hoveredTemplate, setHoveredTemplate] = useState<PaperTemplate | null>(null)
  const [previewTab, setPreviewTab] = useState<'cover' | 'paper'>('cover')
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
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/50" />
        <Dialog.Content asChild>
          <div className="fixed inset-0 z-50 flex items-center justify-center p-5">
            <motion.form
              onSubmit={(e) => void handleSave(e)}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={TRANSITION_MODAL}
              className="notify-material max-h-[92vh] w-full max-w-[780px] overflow-y-auto rounded-3xl p-5"
            >
              {/* Minimal Clean Header */}
              <div className="flex items-center justify-between pb-3.5">
                <Dialog.Title className="text-[19px] font-bold tracking-tight text-[var(--text-primary)]">
                  {editingNotebook ? 'Edit Notebook' : 'New Notebook'}
                </Dialog.Title>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close modal"
                  className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                >
                  <X className="h-4.5 w-4.5" />
                </button>
              </div>

              {/* Clean Spacious 2-Column Layout */}
              <div className="grid grid-cols-1 gap-7 sm:grid-cols-[230px_1fr]">
                {/* Left Minimal Preview Stage (Cover / Paper Live Toggle) */}
                <div className="flex flex-col items-center justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-5 py-5">
                  <div className="grid w-full grid-cols-2 gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1">
                    {(['cover', 'paper'] as const).map((tab) => (
                      <button
                        key={tab}
                        type="button"
                        onClick={() => setPreviewTab(tab)}
                        className={`cursor-pointer rounded-lg py-1 text-[11.5px] font-semibold capitalize transition-colors ${
                          previewTab === tab
                            ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                            : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {tab === 'cover' ? 'Cover' : 'Paper'}
                      </button>
                    ))}
                  </div>

                  <div className="my-4 flex flex-1 items-center justify-center">
                    {previewTab === 'cover' ? (
                      <BookCoverGraphic
                        cover={cover}
                        title={title || 'Untitled'}
                        kind={editingNotebook?.kind ?? 'notebook'}
                        className="w-[154px] drop-shadow-xl"
                      />
                    ) : (
                      <div className="w-[154px] aspect-[100/136] overflow-hidden rounded-xl shadow-xl">
                        <PaperTemplatePreview
                          template={hoveredTemplate ?? template}
                          paperColor={paperColor}
                          className="h-full w-full"
                        />
                      </div>
                    )}
                  </div>

                  <div className="w-full text-center">
                    <p className="max-w-full truncate text-[14px] font-semibold text-[var(--text-primary)]">
                      {title.trim() || 'Untitled Notebook'}
                    </p>
                    <p className="mt-0.5 text-[12px] text-[var(--text-muted)] tabular-nums">
                      {activeTemplateLabel} · {activeSizeInfo.label}
                    </p>
                  </div>
                </div>

                {/* Right Clean Minimal Fields */}
                <div className="space-y-3.5">
                  {/* Title */}
                  <div>
                    <label className="mb-1.5 block text-[12px] font-semibold text-[var(--text-secondary)]">
                      Title
                    </label>
                    <input
                      autoFocus
                      type="text"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="Enter notebook title..."
                      className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-4 py-2.5 text-[14px] font-medium text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
                    />
                  </div>

                  {/* Cover Style */}
                  <div>
                    <label className="mb-1.5 block text-[12px] font-semibold text-[var(--text-secondary)]">
                      Cover Style
                    </label>
                    <div className="grid grid-cols-7 gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-1">
                      {COVER_STYLES.map((s) => {
                        const active = cover.style === s.id
                        return (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => setCover({ ...cover, style: s.id, mode: 'tactile' })}
                            className={`cursor-pointer rounded-lg py-1.5 text-center text-[11.5px] font-semibold transition-colors ${
                              active
                                ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs ring-1 ring-[var(--border-strong)]'
                                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                            }`}
                          >
                            {s.label}
                          </button>
                        )
                      })}
                    </div>
                  </div>

                  {/* Cover & Spine Color Swatches */}
                  <div className="grid grid-cols-2 gap-5">
                    <div>
                      <label className="mb-2 block text-[12px] font-semibold text-[var(--text-secondary)]">
                        Cover Color
                      </label>
                      <div className="grid grid-cols-5 gap-2.5">
                        {COVER_COLORS.map((hex) => {
                          const selected = cover.coverColor === hex
                          return (
                            <button
                              key={hex}
                              type="button"
                              onClick={() => setCover({ ...cover, coverColor: hex })}
                              className={`flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border border-black/20 transition-transform hover:scale-110 ${
                                selected
                                  ? 'ring-2 ring-[var(--accent)] ring-offset-2 ring-offset-[var(--bg-material)]'
                                  : ''
                              }`}
                              style={{ backgroundColor: hex }}
                            >
                              {selected && <Check className="h-3.5 w-3.5 text-white" strokeWidth={3} />}
                            </button>
                          )
                        })}
                      </div>
                    </div>

                    <div>
                      <label className="mb-2 block text-[12px] font-semibold text-[var(--text-secondary)]">
                        Spine Color
                      </label>
                      <div className="grid grid-cols-5 gap-2.5">
                        {SPINE_COLORS.map((hex) => {
                          const selected = cover.spineColor === hex
                          return (
                            <button
                              key={hex}
                              type="button"
                              onClick={() => setCover({ ...cover, spineColor: hex })}
                              className={`flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border border-black/20 transition-transform hover:scale-110 ${
                                selected
                                  ? 'ring-2 ring-[var(--accent)] ring-offset-2 ring-offset-[var(--bg-material)]'
                                  : ''
                              }`}
                              style={{ backgroundColor: hex }}
                            >
                              {selected && <Check className="h-3.5 w-3.5 text-white" strokeWidth={3} />}
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  </div>

                  {/* Paper Color — Clearly Visible Labeled Swatch Row */}
                  <div>
                    <label className="mb-2 block text-[12px] font-semibold text-[var(--text-secondary)]">
                      Paper Color
                    </label>
                    <div className="flex flex-wrap items-center gap-2">
                      {PAPER_COLOR_PRESETS.map((p) => {
                        const selected = paperColor.toLowerCase() === p.hex.toLowerCase()
                        return (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => setPaperColor(p.hex)}
                            className={`flex cursor-pointer items-center gap-2 rounded-xl border px-2.5 py-1.5 text-[12px] font-medium transition-colors ${
                              selected
                                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                                : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                            }`}
                          >
                            <span
                              className="h-4 w-4 rounded-full border border-black/35 shadow-inner"
                              style={{ backgroundColor: p.hex }}
                            />
                            <span>{p.label}</span>
                          </button>
                        )
                      })}
                    </div>
                  </div>

                  {/* Template & Size / Label Popovers */}
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="mb-1.5 block text-[12px] font-semibold text-[var(--text-secondary)]">
                        Paper Template
                      </label>
                      <Popover.Root
                        open={templateMenuOpen}
                        onOpenChange={(o) => {
                          setTemplateMenuOpen(o)
                          if (!o) setHoveredTemplate(null)
                        }}
                      >
                        <Popover.Trigger asChild>
                          <button
                            type="button"
                            className="flex w-full cursor-pointer items-center justify-between gap-2.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-[13px] font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--accent)]"
                          >
                            <span className="flex min-w-0 items-center gap-2.5">
                              <span className="h-6 w-[18px] shrink-0 overflow-hidden rounded-[3px] shadow-xs">
                                <PaperTemplatePreview template={template} paperColor={paperColor} />
                              </span>
                              <span className="truncate">{activeTemplateLabel}</span>
                            </span>
                            <ChevronDown className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                          </button>
                        </Popover.Trigger>
                        {templateMenuOpen && (
                          <Popover.Portal>
                            <Popover.Content
                              align="start"
                              sideOffset={8}
                              className="notify-material z-[70] w-[476px] rounded-2xl p-3.5 text-[12.5px] shadow-2xl outline-none"
                            >
                              <div className="grid grid-cols-[148px_1fr] gap-3.5">
                                {/* Large Live Paper Preview (Noteastic-style!) */}
                                <div className="flex flex-col items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3">
                                  <div className="w-[116px] aspect-[100/136] overflow-hidden rounded-lg shadow-md">
                                    <PaperTemplatePreview
                                      template={hoveredTemplate ?? template}
                                      paperColor={paperColor}
                                    />
                                  </div>
                                  <p className="mt-2.5 text-center text-[12px] font-semibold text-[var(--text-primary)]">
                                    {TEMPLATE_OPTIONS.find((x) => x.id === (hoveredTemplate ?? template))
                                      ?.label ?? activeTemplateLabel}
                                  </p>
                                </div>

                                {/* Crisp 3-Column Visual Paper Thumbnail Grid */}
                                <div className="grid max-h-[248px] grid-cols-3 gap-2 overflow-y-auto pr-1">
                                  {TEMPLATE_OPTIONS.map((t) => {
                                    const selected = template === t.id
                                    return (
                                      <button
                                        key={t.id}
                                        type="button"
                                        onMouseEnter={() => setHoveredTemplate(t.id)}
                                        onMouseLeave={() => setHoveredTemplate(null)}
                                        onClick={() => {
                                          setTemplate(t.id)
                                          setHoveredTemplate(null)
                                          setTemplateMenuOpen(false)
                                        }}
                                        className={`flex cursor-pointer flex-col items-center rounded-xl border p-1.5 transition-colors ${
                                          selected
                                            ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                                            : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:border-[var(--border-strong)]'
                                        }`}
                                      >
                                        <div className="w-full aspect-[100/136] overflow-hidden rounded-md shadow-xs">
                                          <PaperTemplatePreview
                                            template={t.id}
                                            paperColor={paperColor}
                                          />
                                        </div>
                                        <span
                                          className={`mt-1.5 w-full truncate text-center text-[10.5px] font-semibold ${
                                            selected
                                              ? 'text-[var(--accent)]'
                                              : 'text-[var(--text-secondary)]'
                                          }`}
                                        >
                                          {t.label}
                                        </span>
                                      </button>
                                    )
                                  })}
                                </div>
                              </div>
                            </Popover.Content>
                          </Popover.Portal>
                        )}
                      </Popover.Root>
                    </div>

                    {!editingNotebook ? (
                      <div>
                        <label className="mb-1.5 block text-[12px] font-semibold text-[var(--text-secondary)]">
                          Page Size
                        </label>
                        <Popover.Root open={sizeMenuOpen} onOpenChange={setSizeMenuOpen}>
                          <Popover.Trigger asChild>
                            <button
                              type="button"
                              className="flex w-full cursor-pointer items-center justify-between rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-[13px] font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--accent)]"
                            >
                              <span className="truncate">{activeSizeInfo.label}</span>
                              <ChevronDown className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                            </button>
                          </Popover.Trigger>
                        {sizeMenuOpen && (
                          <Popover.Portal>
                            <Popover.Content
                              align="end"
                              sideOffset={6}
                              className="notify-material z-[70] w-[240px] rounded-2xl p-1.5 text-[12.5px] shadow-2xl outline-none"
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
                                    className={`flex w-full cursor-pointer items-center justify-between rounded-xl px-3 py-2 text-left transition-colors ${
                                      selected
                                        ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                                        : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                                    }`}
                                  >
                                    <div>
                                      <div className="text-[12.5px] font-semibold">{info.label}</div>
                                      <div className="text-[11px] text-[var(--text-muted)] tabular-nums">
                                        {info.width} × {info.height} pt
                                      </div>
                                    </div>
                                    {selected && <Check className="h-3.5 w-3.5 shrink-0" strokeWidth={2.5} />}
                                  </button>
                                )
                              })}
                            </Popover.Content>
                          </Popover.Portal>
                        )}
                        </Popover.Root>
                      </div>
                    ) : (
                      <div>
                        <label className="mb-1.5 block text-[12px] font-semibold text-[var(--text-secondary)]">
                          Cover Label
                        </label>
                        <input
                          type="text"
                          value={cover.labelText ?? ''}
                          onChange={(e) => setCover({ ...cover, labelText: e.target.value })}
                          placeholder="Short spine/plate label"
                          className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-[13px] text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                        />
                      </div>
                    )}
                  </div>

                  {/* Tags */}
                  <div>
                    <label className="mb-1.5 block text-[12px] font-semibold text-[var(--text-secondary)]">
                      Tags
                    </label>
                    <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2">
                      {tags.map((t) => (
                        <span
                          key={t}
                          className="flex items-center gap-1 rounded-lg bg-[var(--accent-soft)] px-2 py-0.5 text-[12px] font-semibold text-[var(--accent)]"
                        >
                          #{t}
                          <button
                            type="button"
                            onClick={() => setTags(tags.filter((x) => x !== t))}
                            className="cursor-pointer hover:text-[var(--text-primary)]"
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
                        className="min-w-[120px] flex-1 bg-transparent px-1 py-0.5 text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Clean Footer with Duplicate Book button when editing */}
              <div className="mt-4 flex items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-3.5">
                <div>
                  {editingNotebook && onDuplicate && (
                    <button
                      type="button"
                      onClick={() => {
                        void onDuplicate().then(() => onClose())
                      }}
                      className="flex cursor-pointer items-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-4 py-2 text-[13px] font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--accent)] hover:bg-[var(--accent-soft)]"
                    >
                      <Copy className="h-3.5 w-3.5 text-[var(--accent)]" />
                      Duplicate Book
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={onClose}
                    className="cursor-pointer rounded-xl px-4 py-2.5 text-[13px] font-semibold text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={!title.trim() || saving}
                    className="cursor-pointer rounded-xl bg-[var(--accent)] px-6 py-2.5 text-[13px] font-semibold text-[var(--accent-fg)] shadow-sm transition-opacity hover:opacity-90 disabled:cursor-default disabled:opacity-40"
                  >
                    {saving ? 'Saving...' : editingNotebook ? 'Save Changes' : 'Create Notebook'}
                  </button>
                </div>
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
