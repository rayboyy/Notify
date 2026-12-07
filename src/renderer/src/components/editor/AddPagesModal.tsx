import { useEffect, useState } from 'react'
import { Dialog, Popover } from 'radix-ui'
import { motion } from 'motion/react'
import { Check, ChevronDown, ChevronUp, FileUp, X } from 'lucide-react'
import type { PaperTemplate } from '@shared/schemas'
import { useEditorStore } from '@renderer/stores/editorStore'
import { PAPER_COLOR_PRESETS, TEMPLATE_LABELS } from '@renderer/lib/templates'
import { PaperTemplatePreview } from '@renderer/components/shared/PaperTemplatePreview'

interface PaperFormatSpec {
  id: string
  label: string
  /** Portrait width in PDF points (72 pt = 1 in) */
  widthPt: number
  /** Portrait height in PDF points */
  heightPt: number
}

const PAPER_FORMATS: PaperFormatSpec[] = [
  { id: 'din-a3', label: 'DIN A3', widthPt: 842, heightPt: 1191 },
  { id: 'din-a4', label: 'DIN A4', widthPt: 595, heightPt: 842 },
  { id: 'din-a5', label: 'DIN A5', widthPt: 420, heightPt: 595 },
  { id: 'junior-legal', label: 'Junior Legal', widthPt: 360, heightPt: 576 },
  { id: 'letter', label: 'Letter', widthPt: 612, heightPt: 792 },
  { id: 'legal', label: 'Legal', widthPt: 612, heightPt: 1008 },
  { id: 'tabloid', label: 'Tabloid (Ledger)', widthPt: 792, heightPt: 1224 },
  { id: 'slide-16-9', label: '16:9 Slide', widthPt: 540, heightPt: 960 }
]

const FORMAT_SPRING = {
  type: 'spring' as const,
  stiffness: 420,
  damping: 30,
  mass: 0.75
}

/** Portrait page icon */
function PortraitIcon({ active }: { active: boolean }) {
  return (
    <svg
      viewBox="0 0 20 24"
      fill="none"
      className={`h-5 w-4 ${active ? 'text-[var(--text-primary)]' : 'text-[var(--text-muted)]'}`}
    >
      <path
        d="M3.5 2.5h8.2L16.5 7.3v14.2a1 1 0 0 1-1 1h-12a1 1 0 0 1-1-1v-18a1 1 0 0 1 1-1Z"
        stroke="currentColor"
        strokeWidth="1.65"
        strokeLinejoin="round"
      />
      <path d="M11.5 2.5v5h5" stroke="currentColor" strokeWidth="1.65" strokeLinejoin="round" />
    </svg>
  )
}

/** Landscape page icon */
function LandscapeIcon({ active }: { active: boolean }) {
  return (
    <svg
      viewBox="0 0 24 20"
      fill="none"
      className={`h-4 w-5 ${active ? 'text-[var(--text-primary)]' : 'text-[var(--text-muted)]'}`}
    >
      <path
        d="M2.5 3.5h14.2l4.8 4.8v8.2a1 1 0 0 1-1 1h-18a1 1 0 0 1-1-1v-12a1 1 0 0 1 1-1Z"
        stroke="currentColor"
        strokeWidth="1.65"
        strokeLinejoin="round"
      />
      <path d="M16.5 3.5v5h5" stroke="currentColor" strokeWidth="1.65" strokeLinejoin="round" />
    </svg>
  )
}

export function AddPagesModal({
  open,
  onClose,
  onOpenImportPages
}: {
  open: boolean
  onClose: () => void
  onOpenImportPages: () => void
}) {
  const activeDoc = useEditorStore((s) => s.activeDoc)
  const currentPageIndex = useEditorStore((s) => s.currentPageIndex)
  const insertTemplatePage = useEditorStore((s) => s.insertTemplatePage)

  const [orientation, setOrientation] = useState<'portrait' | 'landscape'>('portrait')
  const [formatId, setFormatId] = useState<string>('din-a4')
  const [pageCount, setPageCount] = useState<number>(1)
  const [template, setTemplate] = useState<PaperTemplate>('ruled-college')
  const [paperColor, setPaperColor] = useState<string>('#ffffff')
  const [formatMenuOpen, setFormatMenuOpen] = useState(false)
  const [templateMenuOpen, setTemplateMenuOpen] = useState(false)

  useEffect(() => {
    if (!open || !activeDoc) return
    const curPage = activeDoc.manifest.pages[currentPageIndex] ?? activeDoc.manifest.pages[0]
    setTemplate(activeDoc.manifest.defaultTemplate ?? 'ruled-college')
    setPaperColor(activeDoc.manifest.defaultPaperColor ?? '#1b1b22')
    setPageCount(1)
    if (curPage) {
      setOrientation(curPage.width > curPage.height ? 'landscape' : 'portrait')
    }
  }, [open, activeDoc, currentPageIndex])

  if (!activeDoc) return null

  const spec = PAPER_FORMATS.find((f) => f.id === formatId) ?? PAPER_FORMATS[1]
  const finalW = orientation === 'portrait' ? spec.widthPt : spec.heightPt
  const finalH = orientation === 'portrait' ? spec.heightPt : spec.widthPt

  // Proportional real-world scaling inside the 204x186 preview box!
  // Reference max dimension = Tabloid (1224 pt) -> 146 px, so A3 > A4 > A5 > Junior Legal visually!
  const MAX_REF_PT = 1224
  const MAX_BOX_PX = 148
  const scale = MAX_BOX_PX / MAX_REF_PT
  const previewW = Math.max(46, Math.round(finalW * scale))
  const previewH = Math.max(46, Math.round(finalH * scale))

  const handleCreate = async () => {
    await insertTemplatePage(currentPageIndex, {
      template,
      paperColor,
      width: finalW,
      height: finalH,
      count: pageCount
    })
    onClose()
  }

  return (
    <Dialog.Root open={open} onOpenChange={(o) => !o && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/50" />
        <Dialog.Content asChild>
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div className="notify-material w-full max-w-[492px] overflow-hidden rounded-2xl shadow-2xl outline-none">
              {/* Minimalist Body */}
              <div className="p-6">
                <div className="mb-5 flex items-center justify-between">
                  <Dialog.Title className="text-[19px] font-bold tracking-tight text-[var(--text-primary)]">
                    Add Pages
                  </Dialog.Title>
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close Add Pages"
                    className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                {/* Main 2-Column Stage: Left Morphing Proportional Preview | Right Controls */}
                <div className="grid grid-cols-[204px_1fr] items-center gap-6">
                  {/* Left: Real-Scale Spring-Morphing Format Preview Box */}
                  <div className="relative flex h-[196px] w-[204px] items-center justify-center rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)]">
                    <motion.div
                      animate={{ width: previewW, height: previewH }}
                      transition={FORMAT_SPRING}
                      className="overflow-hidden rounded-[6px] shadow-[0_10px_24px_-6px_rgba(0,0,0,0.35)] ring-2 ring-[var(--accent)]"
                      style={{ backgroundColor: paperColor }}
                    >
                      <PaperTemplatePreview
                        template={template}
                        paperColor={paperColor}
                        className="h-full w-full"
                      />
                    </motion.div>

                    {/* Subtle live dimension readout */}
                    <span className="pointer-events-none absolute bottom-2 right-2.5 text-[10.5px] font-medium text-[var(--text-muted)] tabular-nums">
                      {finalW} × {finalH} pt
                    </span>
                  </div>

                  {/* Right: Minimalist Controls */}
                  <div className="space-y-4">
                    {/* Orientation Radio Toggle (Portrait vs Landscape) */}
                    <div className="flex items-center justify-center gap-6 pb-1">
                      {(
                        [
                          { id: 'portrait', label: 'Portrait', Icon: PortraitIcon },
                          { id: 'landscape', label: 'Landscape', Icon: LandscapeIcon }
                        ] as const
                      ).map(({ id, label, Icon }) => {
                        const active = orientation === id
                        return (
                          <button
                            key={id}
                            type="button"
                            onClick={() => setOrientation(id)}
                            title={label}
                            className="flex cursor-pointer items-center gap-2.5 rounded-lg px-1.5 py-1 transition-colors hover:bg-[var(--bg-hover)]"
                          >
                            <span
                              className={`flex h-5 w-5 items-center justify-center rounded-full border-2 transition-colors ${
                                active
                                  ? 'border-[var(--accent)] bg-[var(--accent)]'
                                  : 'border-[var(--border-strong)] bg-transparent'
                              }`}
                            >
                              {active && (
                                <span className="h-2 w-2 rounded-full bg-[var(--accent-fg)]" />
                              )}
                            </span>
                            <Icon active={active} />
                          </button>
                        )
                      })}
                    </div>

                    <div className="h-px bg-[var(--border-subtle)]" />

                    {/* Format Dropdown */}
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-[13px] font-medium text-[var(--text-secondary)]">
                        Format
                      </span>
                      <Popover.Root open={formatMenuOpen} onOpenChange={setFormatMenuOpen}>
                        <Popover.Trigger asChild>
                          <button
                            type="button"
                            className="flex h-9 w-[156px] cursor-pointer items-center justify-between rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 text-[13px] font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--accent)]"
                          >
                            <span className="truncate">{spec.label}</span>
                            <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                          </button>
                        </Popover.Trigger>
                        {formatMenuOpen && (
                          <Popover.Portal>
                            <Popover.Content
                              align="end"
                              sideOffset={6}
                              className="notify-material z-[80] w-[184px] rounded-xl p-1.5 text-[13px] shadow-2xl outline-none"
                            >
                              {PAPER_FORMATS.map((fmt) => {
                                const selected = fmt.id === formatId
                                return (
                                  <button
                                    key={fmt.id}
                                    type="button"
                                    onClick={() => {
                                      setFormatId(fmt.id)
                                      setFormatMenuOpen(false)
                                    }}
                                    className={`relative flex w-full cursor-pointer items-center justify-between rounded-lg px-3 py-2 text-left text-[12.5px] font-medium transition-colors ${
                                      selected
                                        ? 'bg-[var(--accent-soft)] text-[var(--text-primary)]'
                                        : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                                    }`}
                                  >
                                    {selected && (
                                      <span className="absolute left-1 top-2 bottom-2 w-[3px] rounded-full bg-[var(--accent)]" />
                                    )}
                                    <span className="truncate pl-1">{fmt.label}</span>
                                    {selected && (
                                      <Check className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
                                    )}
                                  </button>
                                )
                              })}
                            </Popover.Content>
                          </Popover.Portal>
                        )}
                      </Popover.Root>
                    </div>

                    <div className="h-px bg-[var(--border-subtle)]" />

                    {/* Pages Count Stepper */}
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-[13px] font-medium text-[var(--text-secondary)]">
                        Pages
                      </span>
                      <div className="flex h-9 w-[112px] items-center justify-between rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-2.5">
                        <input
                          type="number"
                          min={1}
                          max={50}
                          value={pageCount}
                          onChange={(e) =>
                            setPageCount(
                              Math.max(1, Math.min(50, Number.parseInt(e.target.value, 10) || 1))
                            )
                          }
                          className="w-12 bg-transparent text-[13px] font-semibold text-[var(--text-primary)] tabular-nums outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                        />
                        <div className="flex flex-col">
                          <button
                            type="button"
                            onClick={() => setPageCount((c) => Math.min(50, c + 1))}
                            aria-label="Increase pages"
                            className="flex h-4 w-5 cursor-pointer items-center justify-center rounded text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                          >
                            <ChevronUp className="h-3 w-3" strokeWidth={2.4} />
                          </button>
                          <button
                            type="button"
                            onClick={() => setPageCount((c) => Math.max(1, c - 1))}
                            aria-label="Decrease pages"
                            className="flex h-4 w-5 cursor-pointer items-center justify-center rounded text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                          >
                            <ChevronDown className="h-3 w-3" strokeWidth={2.4} />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Compact Paper Template & Paper Color Row */}
                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5">
                  <Popover.Root open={templateMenuOpen} onOpenChange={setTemplateMenuOpen}>
                    <Popover.Trigger asChild>
                      <button
                        type="button"
                        className="flex cursor-pointer items-center gap-2 rounded-lg px-1.5 py-1 text-[12.5px] font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]"
                      >
                        <span className="h-5 w-4 overflow-hidden rounded-[2px] shadow-xs">
                          <PaperTemplatePreview template={template} paperColor={paperColor} />
                        </span>
                        <span>{TEMPLATE_LABELS[template]}</span>
                        <ChevronDown className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                      </button>
                    </Popover.Trigger>
                    {templateMenuOpen && (
                      <Popover.Portal>
                        <Popover.Content
                          align="start"
                          sideOffset={8}
                          className="notify-material z-[80] w-[348px] rounded-2xl p-3 text-[12px] shadow-2xl outline-none"
                        >
                          <div className="grid max-h-[228px] grid-cols-3 gap-2 overflow-y-auto pr-1">
                            {(Object.keys(TEMPLATE_LABELS) as PaperTemplate[]).map((tpl) => {
                              const active = template === tpl
                              return (
                                <button
                                  key={tpl}
                                  type="button"
                                  onClick={() => {
                                    setTemplate(tpl)
                                    setTemplateMenuOpen(false)
                                  }}
                                  className={`flex cursor-pointer flex-col items-center rounded-xl border p-1.5 transition-colors ${
                                    active
                                      ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                                      : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:border-[var(--border-strong)]'
                                  }`}
                                >
                                  <div className="w-full aspect-[100/136] overflow-hidden rounded-md shadow-xs">
                                    <PaperTemplatePreview template={tpl} paperColor={paperColor} />
                                  </div>
                                  <span
                                    className={`mt-1 w-full truncate text-center text-[10.5px] font-semibold ${
                                      active
                                        ? 'text-[var(--accent)]'
                                        : 'text-[var(--text-secondary)]'
                                    }`}
                                  >
                                    {TEMPLATE_LABELS[tpl]}
                                  </span>
                                </button>
                              )
                            })}
                          </div>
                        </Popover.Content>
                      </Popover.Portal>
                    )}
                  </Popover.Root>

                  <div className="flex items-center gap-1.5">
                    {PAPER_COLOR_PRESETS.map((c) => {
                      const active = paperColor.toLowerCase() === c.hex.toLowerCase()
                      return (
                        <button
                          key={c.id}
                          type="button"
                          title={c.label}
                          onClick={() => setPaperColor(c.hex)}
                          className={`h-5.5 w-5.5 cursor-pointer rounded-full border border-[var(--border-strong)] ${
                            active
                              ? 'ring-2 ring-[var(--accent)] ring-offset-2 ring-offset-[var(--bg-canvas)]'
                              : ''
                          }`}
                          style={{ backgroundColor: c.hex }}
                        />
                      )
                    })}
                  </div>
                </div>

                {/* Subtle Import PDF / Image Pages link */}
                <button
                  type="button"
                  onClick={() => {
                    onClose()
                    onOpenImportPages()
                  }}
                  className="mt-3 flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[var(--border-strong)] py-2 text-[12px] font-semibold text-[var(--text-secondary)] transition-colors hover:border-[var(--accent)] hover:bg-[var(--accent-soft)] hover:text-[var(--text-primary)]"
                >
                  <FileUp className="h-3.5 w-3.5 text-[var(--accent)]" />
                  Import Pages from PDF or Images...
                </button>
              </div>

              {/* Minimalist Bottom Action Strip (Create | Cancel) */}
              <div className="grid grid-cols-2 gap-3 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/70 px-6 py-4">
                <button
                  type="button"
                  onClick={() => void handleCreate()}
                  className="h-10 cursor-pointer rounded-xl bg-[var(--accent)] text-[13.5px] font-semibold text-[var(--accent-fg)] transition-opacity hover:opacity-90"
                >
                  Create
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="h-10 cursor-pointer rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] text-[13.5px] font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
