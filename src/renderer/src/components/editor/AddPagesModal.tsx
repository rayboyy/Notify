import { useEffect, useState } from 'react'
import { Dialog, Popover } from 'radix-ui'
import { motion } from 'motion/react'
import { Check, ChevronDown, FileUp, Minus, Plus, X } from 'lucide-react'
import type { PaperTemplate } from '@shared/schemas'
import { useEditorStore } from '@renderer/stores/editorStore'
import { PAPER_COLOR_PRESETS, TEMPLATE_LABELS } from '@renderer/lib/templates'
import { PaperTemplatePreview } from '@renderer/components/shared/PaperTemplatePreview'

interface PaperFormatSpec {
  id: string
  label: string
  subtitle: string
  /** Portrait width in PDF points (72 pt = 1 in) */
  widthPt: number
  /** Portrait height in PDF points */
  heightPt: number
}

const MATCH_CURRENT_FORMAT_ID = 'match-current'

const PAPER_FORMATS: PaperFormatSpec[] = [
  { id: 'din-a3', label: 'DIN A3', subtitle: '297 × 420 mm', widthPt: 842, heightPt: 1191 },
  { id: 'din-a4', label: 'DIN A4', subtitle: '210 × 297 mm', widthPt: 595, heightPt: 842 },
  { id: 'din-a5', label: 'DIN A5', subtitle: '148 × 210 mm', widthPt: 420, heightPt: 595 },
  { id: 'junior-legal', label: 'Junior Legal', subtitle: '5 × 8 in', widthPt: 360, heightPt: 576 },
  { id: 'letter', label: 'Letter', subtitle: '8.5 × 11 in', widthPt: 612, heightPt: 792 },
  { id: 'legal', label: 'Legal', subtitle: '8.5 × 14 in', widthPt: 612, heightPt: 1008 },
  { id: 'tabloid', label: 'Tabloid', subtitle: '11 × 17 in', widthPt: 792, heightPt: 1224 },
  { id: 'slide-16-9', label: '16:9 Slide', subtitle: 'Widescreen', widthPt: 540, heightPt: 960 }
]

/** Apple-style interruptible spring — snappy, crisp, zero wobble */
const FORMAT_SPRING = {
  type: 'spring' as const,
  duration: 0.34,
  bounce: 0.14
}

/** Portrait page icon */
function PortraitIcon({ active }: { active: boolean }) {
  return (
    <svg
      viewBox="0 0 18 22"
      fill="none"
      className={`h-4 w-3.5 shrink-0 ${active ? 'text-current' : 'text-[var(--text-muted)]'}`}
    >
      <path
        d="M3 2h7.6L15 6.4V19a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1Z"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      <path d="M10.5 2v4.5H15" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
    </svg>
  )
}

/** Landscape page icon */
function LandscapeIcon({ active }: { active: boolean }) {
  return (
    <svg
      viewBox="0 0 22 18"
      fill="none"
      className={`h-3.5 w-4 shrink-0 ${active ? 'text-current' : 'text-[var(--text-muted)]'}`}
    >
      <path
        d="M2 3h12.6L19 7.4V15a1 1 0 0 1-1 1H2a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Z"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      <path d="M14.5 3v4.5H19" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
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
  const [formatId, setFormatId] = useState<string>(MATCH_CURRENT_FORMAT_ID)
  const [pageCount, setPageCount] = useState<number>(1)
  const [template, setTemplate] = useState<PaperTemplate>('ruled-college')
  const [paperColor, setPaperColor] = useState<string>('#ffffff')
  const [formatMenuOpen, setFormatMenuOpen] = useState(false)
  const [templateMenuOpen, setTemplateMenuOpen] = useState(false)

  const curPage = activeDoc?.manifest.pages[currentPageIndex] ?? activeDoc?.manifest.pages[0] ?? null
  const curPageRotated = curPage ? curPage.rotation === 90 || curPage.rotation === 270 : false
  const curPageW = curPage ? Math.max(120, Math.round(curPageRotated ? curPage.height : curPage.width)) : 595
  const curPageH = curPage ? Math.max(120, Math.round(curPageRotated ? curPage.width : curPage.height)) : 842
  const isPdfCurrentPage = curPage?.kind === 'pdf' || activeDoc?.manifest.kind === 'pdf'

  const matchCurrentSpec: PaperFormatSpec | null = curPage
    ? {
        id: MATCH_CURRENT_FORMAT_ID,
        label: isPdfCurrentPage ? 'Same as PDF Page' : 'Same as Current Page',
        subtitle: `${curPageW} × ${curPageH} pt`,
        widthPt: Math.min(curPageW, curPageH),
        heightPt: Math.max(curPageW, curPageH)
      }
    : null

  useEffect(() => {
    if (!open || !activeDoc) return
    const page = activeDoc.manifest.pages[currentPageIndex] ?? activeDoc.manifest.pages[0]
    setTemplate(activeDoc.manifest.defaultTemplate ?? 'ruled-college')
    setPaperColor(activeDoc.manifest.defaultPaperColor ?? '#1b1b22')
    setPageCount(1)
    if (page) {
      const rotated = page.rotation === 90 || page.rotation === 270
      const w = rotated ? page.height : page.width
      const h = rotated ? page.width : page.height
      setFormatId(MATCH_CURRENT_FORMAT_ID)
      setOrientation(w > h ? 'landscape' : 'portrait')
    } else {
      setFormatId('din-a4')
      setOrientation('portrait')
    }
  }, [open, activeDoc, currentPageIndex])

  if (!activeDoc) return null

  const spec =
    formatId === MATCH_CURRENT_FORMAT_ID && matchCurrentSpec
      ? matchCurrentSpec
      : PAPER_FORMATS.find((f) => f.id === formatId) ?? PAPER_FORMATS[1]
  const finalW = orientation === 'portrait' ? spec.widthPt : spec.heightPt
  const finalH = orientation === 'portrait' ? spec.heightPt : spec.widthPt
  const aspectRatio = finalW / finalH

  // Perceptual real-scale sizing inside the 256×236 stage:
  // A4 fills a bold ~170×120px, A3/Tabloid grows up to ~208×148px, A5/Junior Legal shrinks to ~128×90px!
  // Uses a gentle sqrt blend so relative physical sizes feel unmistakable while A4 looks substantial & crisp.
  const longestPt = Math.max(finalW, finalH)
  const normalizedSize = Math.sqrt(longestPt / 1224) // Tabloid=1.0, A4=0.83, A5=0.70, JuniorLegal=0.68
  const targetLongestPx = Math.round(normalizedSize * 204)
  const clampedLongest = Math.min(aspectRatio >= 1 ? 212 : 184, Math.max(96, targetLongestPx))
  let previewW = aspectRatio >= 1 ? clampedLongest : Math.round(clampedLongest * aspectRatio)
  let previewH = aspectRatio >= 1 ? Math.round(clampedLongest / aspectRatio) : clampedLongest
  if (previewH > 184) {
    previewH = 184
    previewW = Math.round(184 * aspectRatio)
  }
  if (previewW > 212) {
    previewW = 212
    previewH = Math.round(212 / aspectRatio)
  }
  previewW = Math.max(60, previewW)
  previewH = Math.max(60, previewH)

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
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 6 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
              className="notify-material w-full max-w-[548px] overflow-hidden rounded-3xl shadow-2xl outline-none"
            >
              {/* Main Content */}
              <div className="p-6">
                {/* Clean Header */}
                <div className="mb-5 flex items-center justify-between">
                  <div>
                    <Dialog.Title className="text-[19px] font-bold tracking-tight text-[var(--text-primary)]">
                      Add Pages
                    </Dialog.Title>
                    <p className="mt-0.5 text-[12px] text-[var(--text-muted)]">
                      Inserting after Page {currentPageIndex + 1}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close Add Pages"
                    className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] active:scale-95"
                  >
                    <X className="h-4.5 w-4.5" />
                  </button>
                </div>

                {/* 2-Column Hero Stage: Left Generous Morphing Sheet | Right Tactile Controls */}
                <div className="grid grid-cols-1 items-stretch gap-5 sm:grid-cols-[256px_1fr]">
                  {/* Left: Tactile Dot-Grid Stage with Large Real-Aspect Morphing Paper Sheet */}
                  <div
                    className="relative flex h-[236px] w-full items-center justify-center overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                    style={{
                      backgroundImage:
                        'radial-gradient(circle, color-mix(in srgb, var(--text-muted) 22%, transparent) 1px, transparent 1px)',
                      backgroundSize: '14px 14px'
                    }}
                  >
                    {/* Top-left subtle format pill */}
                    <span className="pointer-events-none absolute left-2.5 top-2.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--text-secondary)]">
                      {spec.label}
                    </span>

                    {/* Live Spring-Morphing Proportional Sheet */}
                    <motion.div
                      animate={{ width: previewW, height: previewH }}
                      transition={FORMAT_SPRING}
                      className="overflow-hidden rounded-[7px] shadow-[0_14px_30px_-8px_rgba(0,0,0,0.34),0_0_0_2px_var(--accent)]"
                      style={{ backgroundColor: paperColor }}
                    >
                      <PaperTemplatePreview
                        template={template}
                        paperColor={paperColor}
                        aspectRatio={aspectRatio}
                        className="h-full w-full"
                      />
                    </motion.div>

                    {/* Bottom-right crisp dimensions badge */}
                    <span className="pointer-events-none absolute bottom-2 right-2.5 rounded-md bg-[var(--bg-surface)]/90 px-2 py-0.5 text-[10.5px] font-medium text-[var(--text-muted)] tabular-nums">
                      {finalW} × {finalH} pt
                    </span>
                  </div>

                  {/* Right: Clean Studio Controls */}
                  <div className="flex flex-col justify-between gap-4 py-0.5">
                    {/* Orientation Segmented Pill (Portrait | Landscape) */}
                    <div>
                      <span className="mb-1.5 block text-[11.5px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                        Orientation
                      </span>
                      <div className="grid grid-cols-2 gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-1">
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
                              className={`flex h-9 cursor-pointer items-center justify-center gap-2 rounded-lg text-[12.5px] font-semibold transition-all active:scale-[0.97] ${
                                active
                                  ? 'bg-[var(--accent)] text-[var(--accent-fg)] shadow-xs'
                                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                              }`}
                            >
                              <Icon active={active} />
                              <span>{label}</span>
                            </button>
                          )
                        })}
                      </div>
                    </div>

                    {/* Format Selector */}
                    <div>
                      <span className="mb-1.5 block text-[11.5px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                        Paper Format
                      </span>
                      <Popover.Root open={formatMenuOpen} onOpenChange={setFormatMenuOpen}>
                        <Popover.Trigger asChild>
                          <button
                            type="button"
                            className="flex h-10 w-full cursor-pointer items-center justify-between rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3.5 text-[13px] font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--accent)]"
                          >
                            <span className="flex items-center gap-2 truncate">
                              <span>{spec.label}</span>
                              <span className="text-[11.5px] font-normal text-[var(--text-muted)]">
                                {spec.subtitle}
                              </span>
                            </span>
                            <ChevronDown className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                          </button>
                        </Popover.Trigger>
                        {formatMenuOpen && (
                          <Popover.Portal>
                            <Popover.Content
                              align="end"
                              sideOffset={6}
                              collisionPadding={16}
                              className="notify-material notify-menu-animated z-[80] w-[312px] rounded-2xl p-2 text-[12.5px] shadow-2xl outline-none"
                            >
                              <div className="grid grid-cols-2 gap-1.5">
                                {matchCurrentSpec && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setFormatId(MATCH_CURRENT_FORMAT_ID)
                                      setOrientation(curPageW > curPageH ? 'landscape' : 'portrait')
                                      setFormatMenuOpen(false)
                                    }}
                                    className={`col-span-2 flex cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition-colors active:scale-[0.98] ${
                                      formatId === MATCH_CURRENT_FORMAT_ID
                                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                                        : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                                    }`}
                                  >
                                    <div className="min-w-0">
                                      <div className="truncate text-[12px] font-semibold">
                                        {matchCurrentSpec.label}
                                      </div>
                                      <div className="truncate text-[10.5px] text-[var(--text-muted)] tabular-nums">
                                        Matches Page {currentPageIndex + 1} · {matchCurrentSpec.subtitle}
                                      </div>
                                    </div>
                                    {formatId === MATCH_CURRENT_FORMAT_ID && (
                                      <Check
                                        className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]"
                                        strokeWidth={2.6}
                                      />
                                    )}
                                  </button>
                                )}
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
                                      className={`flex cursor-pointer items-center justify-between gap-1.5 rounded-xl border px-2.5 py-2 text-left transition-colors active:scale-[0.98] ${
                                        selected
                                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                                          : 'border-transparent bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                                      }`}
                                    >
                                      <div className="min-w-0">
                                        <div className="truncate text-[12px] font-semibold">
                                          {fmt.label}
                                        </div>
                                        <div className="truncate text-[10.5px] text-[var(--text-muted)] tabular-nums">
                                          {fmt.subtitle}
                                        </div>
                                      </div>
                                      {selected && (
                                        <Check
                                          className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]"
                                          strokeWidth={2.6}
                                        />
                                      )}
                                    </button>
                                  )
                                })}
                              </div>
                            </Popover.Content>
                          </Popover.Portal>
                        )}
                      </Popover.Root>
                    </div>

                    {/* Stylus-Friendly Pages Count Stepper */}
                    <div>
                      <span className="mb-1.5 block text-[11.5px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                        Number of Pages
                      </span>
                      <div className="flex h-10 items-center justify-between rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] p-1">
                        <button
                          type="button"
                          disabled={pageCount <= 1}
                          onClick={() => setPageCount((c) => Math.max(1, c - 1))}
                          aria-label="Decrease pages"
                          className="flex h-8 w-9 cursor-pointer items-center justify-center rounded-lg text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)] active:scale-95 disabled:cursor-default disabled:opacity-30"
                        >
                          <Minus className="h-4 w-4" strokeWidth={2.2} />
                        </button>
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
                          className="w-16 bg-transparent text-center text-[14px] font-bold text-[var(--text-primary)] tabular-nums outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                        />
                        <button
                          type="button"
                          disabled={pageCount >= 50}
                          onClick={() => setPageCount((c) => Math.min(50, c + 1))}
                          aria-label="Increase pages"
                          className="flex h-8 w-9 cursor-pointer items-center justify-center rounded-lg text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)] active:scale-95 disabled:cursor-default disabled:opacity-30"
                        >
                          <Plus className="h-4 w-4" strokeWidth={2.2} />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Paper Template + Paper Color Bar */}
                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5">
                  <Popover.Root open={templateMenuOpen} onOpenChange={setTemplateMenuOpen}>
                    <Popover.Trigger asChild>
                      <button
                        type="button"
                        className="flex cursor-pointer items-center gap-2.5 rounded-xl px-2 py-1.5 text-[13px] font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]"
                      >
                        <span
                          className="shrink-0 overflow-hidden rounded-[3px] shadow-xs"
                          style={{
                            width: orientation === 'landscape' ? 24 : 18,
                            height: orientation === 'landscape' ? 18 : 24
                          }}
                        >
                          <PaperTemplatePreview
                            template={template}
                            paperColor={paperColor}
                            aspectRatio={aspectRatio}
                          />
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
                          className="notify-material z-[80] w-[364px] rounded-2xl p-3 text-[12px] shadow-2xl outline-none"
                        >
                          <div className="grid max-h-[244px] grid-cols-3 gap-2 overflow-y-auto pr-1">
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
                                  <div
                                    className="w-full overflow-hidden rounded-md shadow-xs"
                                    style={{
                                      aspectRatio: orientation === 'landscape' ? '136 / 100' : '100 / 136'
                                    }}
                                  >
                                    <PaperTemplatePreview
                                      template={tpl}
                                      paperColor={paperColor}
                                      aspectRatio={aspectRatio}
                                    />
                                  </div>
                                  <span
                                    className={`mt-1.5 w-full truncate text-center text-[10.5px] font-semibold ${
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

                  {/* Paper Color Swatches */}
                  <div className="flex items-center gap-2">
                    {PAPER_COLOR_PRESETS.map((c) => {
                      const active = paperColor.toLowerCase() === c.hex.toLowerCase()
                      return (
                        <button
                          key={c.id}
                          type="button"
                          title={c.label}
                          onClick={() => setPaperColor(c.hex)}
                          className={`h-6 w-6 cursor-pointer rounded-full border border-black/25 transition-shadow ${
                            active
                              ? 'ring-2 ring-[var(--accent)] ring-offset-2 ring-offset-[var(--bg-canvas)]'
                              : 'hover:ring-2 hover:ring-[var(--border-strong)] hover:ring-offset-1 hover:ring-offset-[var(--bg-canvas)]'
                          }`}
                          style={{ backgroundColor: c.hex }}
                        />
                      )
                    })}
                  </div>
                </div>

                {/* Import PDF / Image Pages Action */}
                <button
                  type="button"
                  onClick={() => {
                    onClose()
                    onOpenImportPages()
                  }}
                  className="mt-3 flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[var(--border-strong)] text-[12.5px] font-semibold text-[var(--text-secondary)] transition-colors hover:border-[var(--accent)] hover:bg-[var(--accent-soft)] hover:text-[var(--text-primary)] active:scale-[0.99]"
                >
                  <FileUp className="h-4 w-4 text-[var(--accent)]" />
                  Import Pages from PDF or Images...
                </button>
              </div>

              {/* Crisp Footer Actions */}
              <div className="grid grid-cols-2 gap-3 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 px-6 py-4">
                <button
                  type="button"
                  onClick={() => void handleCreate()}
                  className="h-10.5 cursor-pointer rounded-xl bg-[var(--accent)] text-[13.5px] font-semibold text-[var(--accent-fg)] transition-all hover:opacity-92 active:scale-[0.98]"
                >
                  {pageCount === 1 ? 'Create Page' : `Create ${pageCount} Pages`}
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="h-10.5 cursor-pointer rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] text-[13.5px] font-semibold text-[var(--text-primary)] transition-all hover:bg-[var(--bg-hover)] active:scale-[0.98]"
                >
                  Cancel
                </button>
              </div>
            </motion.div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
