import { useState } from 'react'
import { Dialog } from 'radix-ui'
import { motion } from 'motion/react'
import { Archive, FileDown, Printer, X } from 'lucide-react'
import { toast } from 'sonner'
import { useEditorStore } from '@renderer/stores/editorStore'
import { useAnnotationStore } from '@renderer/stores/annotationStore'
import { TRANSITION_MODAL } from '@renderer/lib/motion'

interface ExportModalProps {
  open: boolean
  onClose: () => void
}

type RangeMode = 'all' | 'current' | 'bookmarked' | 'annotated' | 'custom'

export function ExportModal({ open, onClose }: ExportModalProps) {
  const activeDoc = useEditorStore((s) => s.activeDoc)
  const currentPageIndex = useEditorStore((s) => s.currentPageIndex)
  const flushAllDirty = useAnnotationStore((s) => s.flushAllDirty)

  const [rangeMode, setRangeMode] = useState<RangeMode>('all')
  const [customRange, setCustomRange] = useState('1-5')
  const [exporting, setExporting] = useState(false)

  if (!activeDoc) return null
  const { entry, manifest } = activeDoc

  const handleExportPdf = async () => {
    setExporting(true)
    try {
      await flushAllDirty()
      const res = await window.notifyAPI.export.pdf({
        relDir: entry.relDir,
        notebookId: entry.id,
        defaultFileName: manifest.title,
        rangeMode,
        currentPageIndex,
        customRange: rangeMode === 'custom' ? customRange : undefined
      })
      if (res.canceled) return
      if (!res.ok) {
        toast.error('PDF export failed', { description: res.error })
        return
      }
      toast.success(`Exported ${res.exportedPages} page(s) to vector PDF`, {
        description: res.filePath,
        action: res.filePath
          ? {
              label: 'Open',
              onClick: () => void window.notifyAPI.vault.revealInExplorer(res.filePath!)
            }
          : undefined
      })
      onClose()
    } finally {
      setExporting(false)
    }
  }

  const handleExportArchive = async () => {
    setExporting(true)
    try {
      await flushAllDirty()
      const res = await window.notifyAPI.export.archive(entry.relDir, entry.id, manifest.title)
      if (res.canceled) return
      if (!res.ok) {
        toast.error('Archive export failed', { description: res.error })
        return
      }
      toast.success('Exported editable .notify.zip archive', { description: res.filePath })
      onClose()
    } finally {
      setExporting(false)
    }
  }

  const handlePrint = async () => {
    onClose()
    await window.notifyAPI.export.printWindow()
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
              className="notify-glass w-full max-w-[480px] rounded-2xl p-6 text-[13px]"
            >
              <div className="flex items-center justify-between">
                <Dialog.Title className="text-[16px] font-semibold text-[var(--text-primary)]">
                  Export &amp; Print — {manifest.title}
                </Dialog.Title>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close export modal"
                  className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Vector PDF Section */}
              <div className="mt-5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 p-4">
                <div className="flex items-center gap-2 font-semibold text-[var(--text-primary)]">
                  <FileDown className="h-4 w-4 text-[var(--accent)]" />
                  Flattened Vector Annotated PDF
                </div>
                <p className="mt-1 text-[12px] text-[var(--text-secondary)]">
                  Embeds vector ink, shapes, text boxes &amp; inserted pages while preserving selectable
                  original PDF text.
                </p>

                <div className="mt-3 flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: 'all', label: `All (${manifest.pages.length})` },
                      { id: 'current', label: `Current (p.${currentPageIndex + 1})` },
                      { id: 'bookmarked', label: 'Bookmarked' },
                      { id: 'annotated', label: 'Annotated' },
                      { id: 'custom', label: 'Custom Range' }
                    ] as Array<{ id: RangeMode; label: string }>
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setRangeMode(opt.id)}
                      className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                        rangeMode === opt.id
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                {rangeMode === 'custom' && (
                  <input
                    type="text"
                    value={customRange}
                    onChange={(e) => setCustomRange(e.target.value)}
                    placeholder="e.g. 1-5, 8, 12-15"
                    className="mt-2.5 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-1.5 font-mono text-[12px] text-[var(--text-primary)]"
                  />
                )}

                <button
                  type="button"
                  disabled={exporting}
                  onClick={() => void handleExportPdf()}
                  className="mt-3.5 w-full rounded-xl bg-[var(--accent)] py-2 text-[13px] font-semibold text-[var(--accent-fg)] transition-opacity hover:opacity-90 disabled:opacity-40"
                >
                  {exporting ? 'Exporting...' : 'Export Annotated PDF...'}
                </button>
              </div>

              {/* Editable Archive + Print Row */}
              <div className="mt-3 grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={exporting}
                  onClick={() => void handleExportArchive()}
                  className="flex items-center justify-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] py-2.5 text-[12px] font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-active)]"
                >
                  <Archive className="h-4 w-4 text-[var(--accent)]" />
                  Export .notify.zip
                </button>
                <button
                  type="button"
                  onClick={() => void handlePrint()}
                  className="flex items-center justify-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] py-2.5 text-[12px] font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-active)]"
                >
                  <Printer className="h-4 w-4 text-[var(--text-secondary)]" />
                  Print (Ctrl+P)
                </button>
              </div>
            </motion.div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
