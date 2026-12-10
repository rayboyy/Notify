import { useEffect, useRef, useState } from 'react'
import { Dialog } from 'radix-ui'
import { motion } from 'motion/react'
import * as pdfjsLib from 'pdfjs-dist'
import { Check, FileUp, Image as ImageIcon, Layers, Loader2, X } from 'lucide-react'
import { toast } from 'sonner'
import { getEffectivePageDimensions } from '@shared/pageDimensions'
import { useEditorStore } from '@renderer/stores/editorStore'
import { TRANSITION_MODAL } from '@renderer/lib/motion'

interface PreviewPage {
  index: number // 0-based
  width: number // canonical pts (preserving exact aspect ratio)
  height: number
  thumbUrl: string
  selected: boolean
}

function parseRangeString(input: string, total: number): Set<number> {
  const result = new Set<number>()
  for (const part of input.split(',')) {
    const trimmed = part.trim()
    if (!trimmed) continue
    if (trimmed.includes('-')) {
      const [aRaw, bRaw] = trimmed.split('-').map((n) => parseInt(n.trim(), 10))
      if (!Number.isNaN(aRaw) && !Number.isNaN(bRaw)) {
        const start = Math.max(1, Math.min(aRaw, bRaw))
        const end = Math.min(total, Math.max(aRaw, bRaw))
        for (let i = start; i <= end; i++) result.add(i - 1)
      }
    } else {
      const n = parseInt(trimmed, 10)
      if (!Number.isNaN(n) && n >= 1 && n <= total) result.add(n - 1)
    }
  }
  return result
}

export function ImportPagesModal({
  open,
  onClose
}: {
  open: boolean
  onClose: () => void
}) {
  const activeDoc = useEditorStore((s) => s.activeDoc)
  const currentPageIndex = useEditorStore((s) => s.currentPageIndex)
  const insertImportedPages = useEditorStore((s) => s.insertImportedPages)

  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const pdfDocRef = useRef<pdfjsLib.PDFDocumentProxy | null>(null)
  const imageFileRef = useRef<File | null>(null)

  const [sourceKind, setSourceKind] = useState<'none' | 'pdf' | 'image'>('none')
  const [sourceName, setSourceName] = useState('')
  const [loading, setLoading] = useState(false)
  const [importing, setImporting] = useState(false)
  const [importProgress, setImportProgress] = useState<{ done: number; total: number } | null>(null)
  const [visibleCount, setVisibleCount] = useState(80)
  const [pages, setPages] = useState<PreviewPage[]>([])
  const [rangeInput, setRangeInput] = useState('')
  const [insertPosition, setInsertPosition] = useState<'after-current' | 'end'>('after-current')

  const cleanupSource = () => {
    if (pdfDocRef.current) {
      void pdfDocRef.current.cleanup()
      pdfDocRef.current = null
    }
    imageFileRef.current = null
    setSourceKind('none')
    setSourceName('')
    setPages([])
    setRangeInput('')
    setVisibleCount(80)
    setImportProgress(null)
  }

  useEffect(() => {
    if (!open) {
      cleanupSource()
    }
  }, [open])

  const handleFileChosen = async (file: File) => {
    cleanupSource()
    setLoading(true)
    setSourceName(file.name)

    try {
      if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
        const bytes = new Uint8Array(await file.arrayBuffer())
        const doc = await pdfjsLib.getDocument({ data: bytes }).promise
        pdfDocRef.current = doc
        setSourceKind('pdf')

        const previews: PreviewPage[] = []
        const maxPreview = Math.min(doc.numPages, 40)
        let fallbackW = 595
        let fallbackH = 842
        for (let i = 1; i <= maxPreview; i++) {
          const pdfPage = await doc.getPage(i)
          const rawVp = pdfPage.getViewport({ scale: 1 })
          const eff = getEffectivePageDimensions({
            width: rawVp.width,
            height: rawVp.height,
            rotation: 0
          })
          if (i === 1) {
            fallbackW = eff.width
            fallbackH = eff.height
          }
          const thumbScale = Math.min(200 / Math.max(1, rawVp.width), 220 / Math.max(1, rawVp.height), 0.5)
          const thumbVp = pdfPage.getViewport({ scale: Math.max(0.02, thumbScale) })

          const canvas = document.createElement('canvas')
          canvas.width = Math.max(1, Math.round(thumbVp.width))
          canvas.height = Math.max(1, Math.round(thumbVp.height))
          const ctx = canvas.getContext('2d')
          if (ctx) {
            ctx.fillStyle = '#ffffff'
            ctx.fillRect(0, 0, canvas.width, canvas.height)
            await pdfPage.render({ canvasContext: ctx, viewport: thumbVp, canvas }).promise
          }

          previews.push({
            index: i - 1,
            width: eff.width,
            height: eff.height,
            thumbUrl: canvas.toDataURL('image/jpeg', 0.78),
            selected: i === 1
          })
        }

        // For large PDFs (1,000–2,000+ pages), avoid 2,000 sequential getPage() calls upfront;
        // populate lightweight entries immediately and read exact dimensions on import.
        for (let i = maxPreview + 1; i <= doc.numPages; i++) {
          previews.push({
            index: i - 1,
            width: fallbackW,
            height: fallbackH,
            thumbUrl: '',
            selected: false
          })
        }

        setPages(previews)
      } else if (file.type.startsWith('image/')) {
        imageFileRef.current = file
        setSourceKind('image')
        const url = URL.createObjectURL(file)
        const img = new Image()
        await new Promise<void>((resolve, reject) => {
          img.onload = () => resolve()
          img.onerror = () => reject(new Error('Could not load image'))
          img.src = url
        })
        // Preserve exact rectangle aspect ratio at comfortable canonical width
        const targetW = img.naturalWidth > img.naturalHeight ? 842 : 595
        const scale = targetW / Math.max(1, img.naturalWidth)
        const canonicalW = Math.round(img.naturalWidth * scale)
        const canonicalH = Math.round(img.naturalHeight * scale)

        setPages([
          {
            index: 0,
            width: canonicalW,
            height: canonicalH,
            thumbUrl: url,
            selected: true
          }
        ])
      } else {
        toast.error('Please choose a PDF or image file (PNG, JPG, WebP)')
      }
    } catch (err) {
      toast.error('Could not read file', {
        description: err instanceof Error ? err.message : undefined
      })
      cleanupSource()
    } finally {
      setLoading(false)
    }
  }

  const togglePage = (idx: number) => {
    setPages((prev) =>
      prev.map((p) => (p.index === idx ? { ...p, selected: !p.selected } : p))
    )
  }

  const selectAll = () => setPages((prev) => prev.map((p) => ({ ...p, selected: true })))
  const clearAll = () => setPages((prev) => prev.map((p) => ({ ...p, selected: false })))

  const applyRange = (val: string) => {
    setRangeInput(val)
    if (!val.trim()) return
    const set = parseRangeString(val, pages.length)
    setPages((prev) => prev.map((p) => ({ ...p, selected: set.has(p.index) })))
  }

  const selectedPages = pages.filter((p) => p.selected)

  const handleImportConfirm = async () => {
    if (!activeDoc || selectedPages.length === 0) return
    setImporting(true)

    try {
      const inserted: Array<{ imageAsset: string; width: number; height: number }> = []

      if (sourceKind === 'pdf' && pdfDocRef.current) {
        const doc = pdfDocRef.current
        setImportProgress({ done: 0, total: selectedPages.length })
        for (let idx = 0; idx < selectedPages.length; idx++) {
          const p = selectedPages[idx]
          const pdfPage = await doc.getPage(p.index + 1)
          const rawVp = pdfPage.getViewport({ scale: 1 })
          const eff = getEffectivePageDimensions({
            width: rawVp.width,
            height: rawVp.height,
            rotation: 0
          })
          // Render at crisp bounded HiDPI (~2000px max edge) regardless of oversized PDF MediaBox
          const renderScale = Math.min(2.2, 2000 / Math.max(1, rawVp.width, rawVp.height))
          const vp = pdfPage.getViewport({ scale: Math.max(0.05, renderScale) })
          const canvas = document.createElement('canvas')
          canvas.width = Math.max(1, Math.round(vp.width))
          canvas.height = Math.max(1, Math.round(vp.height))
          const ctx = canvas.getContext('2d')
          if (!ctx) continue
          ctx.fillStyle = '#ffffff'
          ctx.fillRect(0, 0, canvas.width, canvas.height)
          await pdfPage.render({ canvasContext: ctx, viewport: vp, canvas }).promise

          const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/png'))
          canvas.width = 0
          canvas.height = 0
          if (!blob) continue
          const bytes = new Uint8Array(await blob.arrayBuffer())
          const assetName = await window.notifyAPI.annotations.saveAsset(
            activeDoc.entry.relDir,
            activeDoc.entry.id,
            bytes,
            'png'
          )
          inserted.push({
            imageAsset: assetName,
            width: eff.width,
            height: eff.height
          })
          setImportProgress({ done: idx + 1, total: selectedPages.length })
          if ((idx + 1) % 4 === 0) {
            await new Promise((r) => setTimeout(r, 0))
          }
        }
      } else if (sourceKind === 'image' && imageFileRef.current) {
        const file = imageFileRef.current
        const bytes = new Uint8Array(await file.arrayBuffer())
        const ext = file.type.split('/')[1]?.replace('jpeg', 'jpg') || 'png'
        const assetName = await window.notifyAPI.annotations.saveAsset(
          activeDoc.entry.relDir,
          activeDoc.entry.id,
          bytes,
          ext
        )
        const p = selectedPages[0]
        inserted.push({
          imageAsset: assetName,
          width: p.width,
          height: p.height
        })
      }

      if (inserted.length > 0) {
        const afterIndex =
          insertPosition === 'after-current'
            ? currentPageIndex
            : activeDoc.manifest.pages.length - 1
        await insertImportedPages(afterIndex, inserted)
        onClose()
      }
    } catch (err) {
      toast.error('Failed to import pages', {
        description: err instanceof Error ? err.message : undefined
      })
    } finally {
      setImporting(false)
      setImportProgress(null)
    }
  }

  return (
    <Dialog.Root open={open} onOpenChange={(o) => !o && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm" />
        <Dialog.Content asChild>
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={TRANSITION_MODAL}
              className="notify-glass flex max-h-[88vh] w-full max-w-[780px] flex-col rounded-3xl p-6"
            >
              {/* Header */}
              <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-4">
                <div>
                  <Dialog.Title className="text-[17px] font-bold tracking-tight text-[var(--text-primary)]">
                    Import Specific Pages (PDF or Image)
                  </Dialog.Title>
                  <p className="mt-0.5 text-[12px] text-[var(--text-muted)]">
                    Preview pages and import exact page shapes—portrait, landscape, or widescreen rectangles.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close import modal"
                  className="rounded-xl p-1.5 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="application/pdf,image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  if (file) void handleFileChosen(file)
                  e.target.value = ''
                }}
              />

              {/* Body */}
              {sourceKind === 'none' && !loading ? (
                <div className="my-6 flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[var(--border-strong)] bg-[var(--bg-canvas)]/70 px-6 py-12 text-center">
                  <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)]">
                    <FileUp className="h-6 w-6" />
                  </div>
                  <h3 className="text-[14px] font-semibold text-[var(--text-primary)]">
                    Choose a PDF or Image to Review Pages
                  </h3>
                  <p className="mt-1 max-w-md text-[12px] text-[var(--text-muted)]">
                    Select individual slides, textbook pages, or diagrams. Each imported page keeps its exact original rectangle aspect ratio.
                  </p>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="mt-5 flex items-center gap-2 rounded-xl bg-[var(--accent)] px-5 py-2.5 text-[13px] font-semibold text-[var(--accent-fg)] shadow-sm transition-opacity hover:opacity-90"
                  >
                    <Layers className="h-4 w-4" />
                    Browse PDF or Image...
                  </button>
                </div>
              ) : loading ? (
                <div className="my-12 flex flex-col items-center justify-center gap-3 text-[13px] text-[var(--text-secondary)]">
                  <Loader2 className="h-6 w-6 animate-spin text-[var(--accent)]" />
                  <span>Rendering page previews for {sourceName}...</span>
                </div>
              ) : (
                <>
                  {/* Selection Controls Bar */}
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/80 px-3 py-2 text-[12px]">
                    <div className="flex items-center gap-2 min-w-0">
                      <ImageIcon className="h-4 w-4 shrink-0 text-[var(--accent)]" />
                      <span className="max-w-[200px] truncate font-semibold text-[var(--text-primary)]">
                        {sourceName}
                      </span>
                      <span className="rounded-md bg-[var(--bg-elevated)] px-2 py-0.5 font-mono text-[10.5px] text-[var(--text-muted)] tabular-nums">
                        {selectedPages.length} / {pages.length} selected
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {sourceKind === 'pdf' && pages.length > 1 && (
                        <input
                          type="text"
                          value={rangeInput}
                          onChange={(e) => applyRange(e.target.value)}
                          placeholder="Range: 1, 3-5"
                          className="w-28 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 font-mono text-[11px] text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                        />
                      )}
                      <button
                        type="button"
                        onClick={selectAll}
                        className="rounded-lg px-2 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                      >
                        Select All
                      </button>
                      <button
                        type="button"
                        onClick={clearAll}
                        className="rounded-lg px-2 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                      >
                        Clear
                      </button>
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="rounded-lg border border-[var(--border-subtle)] px-2.5 py-1 text-[11px] font-medium text-[var(--accent)] hover:bg-[var(--accent-soft)]"
                      >
                        Change File
                      </button>
                    </div>
                  </div>

                  {/* Page Thumbnail Grid (capped for instant rendering even on 2,000+ page PDFs!) */}
                  <div className="mt-4 grid flex-1 grid-cols-2 gap-3 overflow-y-auto pr-1 sm:grid-cols-3 md:grid-cols-4">
                    {pages.slice(0, visibleCount).map((p) => {
                      const isLandscape = p.width > p.height
                      return (
                        <button
                          key={p.index}
                          type="button"
                          onClick={() => togglePage(p.index)}
                          className={`group relative flex flex-col items-center justify-between rounded-2xl border p-2.5 transition-all ${
                            p.selected
                              ? 'border-[var(--accent)] bg-[var(--accent-soft)]/60 ring-1 ring-[var(--accent)]/40'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 hover:border-[var(--border-strong)]'
                          }`}
                        >
                          {/* Selection Check Badge */}
                          <span
                            className={`absolute right-2 top-2 z-10 flex h-5 w-5 items-center justify-center rounded-full border transition-colors ${
                              p.selected
                                ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
                                : 'border-[var(--border-strong)] bg-[var(--bg-surface)]/80 text-transparent'
                            }`}
                          >
                            <Check className="h-3 w-3" strokeWidth={3} />
                          </span>

                          <div className="flex h-32 w-full items-center justify-center overflow-hidden rounded-xl bg-[var(--bg-surface)] p-1.5">
                            {p.thumbUrl ? (
                              <img
                                src={p.thumbUrl}
                                alt={`Page ${p.index + 1}`}
                                className="max-h-full max-w-full rounded-sm object-contain shadow-sm"
                              />
                            ) : (
                              <div className="text-[11px] text-[var(--text-muted)]">
                                Page {p.index + 1}
                              </div>
                            )}
                          </div>

                          <div className="mt-2 flex w-full items-center justify-between text-[10.5px]">
                            <span className="font-semibold text-[var(--text-primary)] tabular-nums">
                              Page {p.index + 1}
                            </span>
                            <span className="font-mono text-[9.5px] text-[var(--text-muted)] tabular-nums">
                              {isLandscape ? 'Wide' : 'Tall'} · {p.width}×{p.height}
                            </span>
                          </div>
                        </button>
                      )
                    })}
                    {pages.length > visibleCount && (
                      <div className="col-span-full flex justify-center py-2">
                        <button
                          type="button"
                          onClick={() => setVisibleCount((c) => c + 80)}
                          className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-4 py-2 text-[12px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                        >
                          Show more pages ({visibleCount} of {pages.length} shown — or type a Range above)
                        </button>
                      </div>
                    )}
                  </div>
                </>
              )}

              {/* Footer */}
              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-4">
                <div className="flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/80 p-1 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setInsertPosition('after-current')}
                    className={`rounded-lg px-2.5 py-1 font-medium transition-colors ${
                      insertPosition === 'after-current'
                        ? 'bg-[var(--accent-soft)] text-[var(--text-primary)]'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    After Page {currentPageIndex + 1}
                  </button>
                  <button
                    type="button"
                    onClick={() => setInsertPosition('end')}
                    className={`rounded-lg px-2.5 py-1 font-medium transition-colors ${
                      insertPosition === 'end'
                        ? 'bg-[var(--accent-soft)] text-[var(--text-primary)]'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    At End
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="rounded-xl px-4 py-2 text-[13px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={selectedPages.length === 0 || importing}
                    onClick={() => void handleImportConfirm()}
                    className="flex items-center gap-2 rounded-xl bg-[var(--accent)] px-5 py-2 text-[13px] font-semibold text-[var(--accent-fg)] shadow-sm transition-opacity hover:opacity-90 disabled:opacity-40"
                  >
                    {importing && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    {importing
                      ? importProgress
                        ? `Importing ${importProgress.done} / ${importProgress.total}...`
                        : 'Importing...'
                      : `Import ${selectedPages.length || ''} ${selectedPages.length === 1 ? 'Page' : 'Pages'}`}
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
