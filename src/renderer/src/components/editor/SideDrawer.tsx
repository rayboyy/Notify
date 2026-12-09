import { useRef } from 'react'
import { useVirtualizer } from '@tanstack/react-virtual'
import { motion } from 'motion/react'
import { Bookmark, FileText, FileUp, Image as ImageIcon, Layers, ListTree, X } from 'lucide-react'
import { useEditorStore, type SideDrawerTab } from '@renderer/stores/editorStore'
import type { PdfOutlineItem } from '@renderer/lib/pdfCache'
import { TEMPLATE_LABELS } from '@renderer/lib/templates'
import { PaperTemplatePreview } from '@renderer/components/shared/PaperTemplatePreview'

const FLAG_HEX = {
  red: '#f43f5e',
  amber: '#f59e0b',
  green: '#10b981'
} as const

function OutlineTree({
  items,
  depth = 0,
  onSelect
}: {
  items: PdfOutlineItem[]
  depth?: number
  onSelect: (pageIndex: number) => void
}) {
  return (
    <div className="space-y-0.5">
      {items.map((item, idx) => (
        <div key={`${item.title}-${idx}`}>
          <button
            type="button"
            disabled={item.pageIndex === null}
            onClick={() => item.pageIndex !== null && onSelect(item.pageIndex)}
            style={{ paddingLeft: `${10 + depth * 14}px` }}
            className="flex w-full cursor-pointer items-center justify-between rounded-xl py-2 pr-3 text-left text-[12.5px] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:cursor-default disabled:opacity-45"
          >
            <span className="truncate">{item.title}</span>
            {item.pageIndex !== null && (
              <span className="ml-2 shrink-0 rounded-md bg-[var(--bg-canvas)] px-1.5 py-0.5 text-[10.5px] font-semibold text-[var(--text-muted)] tabular-nums">
                {item.pageIndex + 1}
              </span>
            )}
          </button>
          {item.children.length > 0 && (
            <OutlineTree items={item.children} depth={depth + 1} onSelect={onSelect} />
          )}
        </div>
      ))}
    </div>
  )
}

export function SideDrawer({ onOpenImportPages }: { onOpenImportPages?: () => void }) {
  const activeDoc = useEditorStore((s) => s.activeDoc)
  const currentPageIndex = useEditorStore((s) => s.currentPageIndex)
  const sideDrawerTab = useEditorStore((s) => s.sideDrawerTab)
  const outline = useEditorStore((s) => s.outline)
  const setSideDrawer = useEditorStore((s) => s.setSideDrawer)
  const jumpToPage = useEditorStore((s) => s.jumpToPage)

  const pagesListRef = useRef<HTMLDivElement | null>(null)
  const pages = activeDoc?.manifest.pages ?? []

  const pageVirtualizer = useVirtualizer({
    count: sideDrawerTab === 'pages' ? pages.length : 0,
    getScrollElement: () => pagesListRef.current,
    estimateSize: () => 56,
    overscan: 8
  })

  if (!activeDoc) return null

  const bookmarkedOrFlagged = pages
    .map((p, idx) => ({ page: p, idx }))
    .filter(({ page }) => page.bookmarked || page.flag !== 'none')

  const tabs: Array<{ id: SideDrawerTab; label: string; Icon: typeof Layers; badge?: number }> = [
    { id: 'pages', label: 'Pages', Icon: Layers, badge: pages.length },
    { id: 'outline', label: 'Outline', Icon: ListTree },
    {
      id: 'bookmarks',
      label: 'Marks',
      Icon: Bookmark,
      badge: bookmarkedOrFlagged.length > 0 ? bookmarkedOrFlagged.length : undefined
    }
  ]

  return (
    <motion.aside
      initial={{ width: 0, opacity: 0 }}
      animate={{ width: 276, opacity: 1 }}
      exit={{ width: 0, opacity: 0 }}
      transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
      className="h-full shrink-0 overflow-hidden border-r border-[var(--border-subtle)] bg-[var(--bg-surface)]"
    >
      <div className="flex h-full w-[276px] flex-col">
        {/* Clean Header + Segmented Pill Tabs */}
        <div className="border-b border-[var(--border-subtle)] px-3 pb-2.5 pt-3">
          <div className="mb-2.5 flex items-center justify-between px-0.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Document Navigator
            </span>
            <button
              type="button"
              onClick={() => setSideDrawer(false)}
              aria-label="Close sidebar"
              className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] active:scale-95"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-3 gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-1">
            {tabs.map(({ id, label, Icon, badge }) => {
              const active = sideDrawerTab === id
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setSideDrawer(true, id)}
                  className={`flex h-8 cursor-pointer items-center justify-center gap-1.5 rounded-lg text-[11.5px] font-semibold transition-all active:scale-[0.97] ${
                    active
                      ? 'bg-[var(--accent)] text-[var(--accent-fg)] shadow-xs'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" strokeWidth={1.9} />
                  <span>{label}</span>
                  {badge !== undefined && !active && (
                    <span className="text-[10px] opacity-65 tabular-nums">{badge}</span>
                  )}
                </button>
              )
            })}
          </div>
        </div>

        {/* Scrollable Tab Body */}
        <div ref={pagesListRef} className="flex-1 overflow-y-auto p-3">
          {sideDrawerTab === 'pages' && (
            <>
              {onOpenImportPages && (
                <button
                  type="button"
                  onClick={onOpenImportPages}
                  className="mb-3 flex h-9 w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-canvas)] text-[12px] font-semibold text-[var(--text-secondary)] transition-colors hover:border-[var(--accent)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent)] active:scale-[0.98]"
                >
                  <FileUp className="h-3.5 w-3.5" />
                  Import PDF / Image Page
                </button>
              )}

              <div className="relative w-full" style={{ height: pageVirtualizer.getTotalSize() }}>
                {pageVirtualizer.getVirtualItems().map((row) => {
                  const p = pages[row.index]
                  if (!p) return null
                  const active = row.index === currentPageIndex
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => jumpToPage(row.index)}
                      style={{
                        position: 'absolute',
                        top: 0,
                        left: 0,
                        width: '100%',
                        height: 50,
                        transform: `translateY(${row.start}px)`
                      }}
                      className={`group relative flex cursor-pointer items-center justify-between gap-2.5 rounded-xl border px-2.5 text-left transition-colors ${
                        active
                          ? 'border-[var(--accent)]/45 bg-[var(--accent-soft)] text-[var(--text-primary)]'
                          : 'border-transparent text-[var(--text-secondary)] hover:border-[var(--border-subtle)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {active && (
                        <span className="absolute left-0 top-2.5 bottom-2.5 w-[3px] rounded-r-full bg-[var(--accent)]" />
                      )}

                      <div className="flex min-w-0 items-center gap-2.5 pl-1">
                        {/* Mini Page Sheet Thumbnail */}
                        {p.kind === 'template' ? (
                          <div className="h-9 w-7 shrink-0 overflow-hidden rounded-[4px] shadow-xs">
                            <PaperTemplatePreview
                              template={p.template ?? 'blank'}
                              paperColor={p.paperColor ?? '#ffffff'}
                              aspectRatio={p.width / Math.max(1, p.height)}
                            />
                          </div>
                        ) : (
                          <div className="flex h-9 w-7 shrink-0 items-center justify-center rounded-[4px] border border-[var(--border-strong)] bg-[var(--bg-canvas)] text-[var(--text-muted)]">
                            {p.kind === 'image' ? (
                              <ImageIcon className="h-3.5 w-3.5" />
                            ) : (
                              <FileText className="h-3.5 w-3.5" />
                            )}
                          </div>
                        )}

                        <div className="min-w-0">
                          <div className="truncate text-[12.5px] font-semibold tabular-nums">
                            Page {row.index + 1}
                          </div>
                          <div className="truncate text-[10.5px] text-[var(--text-muted)]">
                            {p.kind === 'pdf'
                              ? 'PDF Page'
                              : p.kind === 'image'
                                ? 'Imported Image'
                                : TEMPLATE_LABELS[p.template ?? 'blank']}
                          </div>
                        </div>
                      </div>

                      <span className="flex shrink-0 items-center gap-1.5">
                        {p.bookmarked && (
                          <Bookmark className="h-3.5 w-3.5 fill-[var(--accent)] text-[var(--accent)]" />
                        )}
                        {p.flag !== 'none' && (
                          <span
                            className="h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: FLAG_HEX[p.flag] }}
                          />
                        )}
                      </span>
                    </button>
                  )
                })}
              </div>
            </>
          )}

          {sideDrawerTab === 'outline' && (
            <>
              {outline.length === 0 ? (
                <div className="flex flex-col items-center px-4 py-12 text-center">
                  <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-2xl bg-[var(--bg-canvas)] text-[var(--text-muted)] ring-1 ring-[var(--border-subtle)]">
                    <ListTree className="h-4.5 w-4.5" />
                  </div>
                  <p className="text-[12.5px] font-semibold text-[var(--text-primary)]">
                    No Outline Available
                  </p>
                  <p className="mt-1 text-[11.5px] leading-relaxed text-[var(--text-muted)]">
                    This document doesn&apos;t contain an embedded table of contents.
                  </p>
                </div>
              ) : (
                <OutlineTree items={outline} onSelect={(idx) => jumpToPage(idx)} />
              )}
            </>
          )}

          {sideDrawerTab === 'bookmarks' && (
            <>
              {bookmarkedOrFlagged.length === 0 ? (
                <div className="flex flex-col items-center px-4 py-12 text-center">
                  <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-2xl bg-[var(--bg-canvas)] text-[var(--text-muted)] ring-1 ring-[var(--border-subtle)]">
                    <Bookmark className="h-4.5 w-4.5" />
                  </div>
                  <p className="text-[12.5px] font-semibold text-[var(--text-primary)]">
                    No Bookmarks or Flags
                  </p>
                  <p className="mt-1 text-[11.5px] leading-relaxed text-[var(--text-muted)]">
                    Use the bookmark or flag icons above any page to save quick jump marks here.
                  </p>
                </div>
              ) : (
                <div className="space-y-1.5">
                  {bookmarkedOrFlagged.map(({ page, idx }) => {
                    const active = idx === currentPageIndex
                    return (
                      <button
                        key={page.id}
                        type="button"
                        onClick={() => jumpToPage(idx)}
                        className={`flex w-full cursor-pointer items-center justify-between rounded-xl border px-3 py-2.5 text-left text-[12.5px] transition-colors ${
                          active
                            ? 'border-[var(--accent)]/45 bg-[var(--accent-soft)] font-semibold text-[var(--text-primary)]'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        <span className="font-semibold tabular-nums">Page {idx + 1}</span>
                        <span className="flex items-center gap-2">
                          {page.bookmarked && (
                            <Bookmark className="h-3.5 w-3.5 fill-[var(--accent)] text-[var(--accent)]" />
                          )}
                          {page.flag !== 'none' && (
                            <span
                              className="h-2.5 w-2.5 rounded-full"
                              style={{ backgroundColor: FLAG_HEX[page.flag] }}
                            />
                          )}
                        </span>
                      </button>
                    )
                  })}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </motion.aside>
  )
}
