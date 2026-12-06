import { useRef } from 'react'
import { useVirtualizer } from '@tanstack/react-virtual'
import { motion } from 'motion/react'
import { Bookmark, FileText, FileUp, Layers, ListTree, X } from 'lucide-react'
import { useEditorStore, type SideDrawerTab } from '@renderer/stores/editorStore'
import type { PdfOutlineItem } from '@renderer/lib/pdfCache'
import { TEMPLATE_LABELS } from '@renderer/lib/templates'
import { EASE_OUT_EXPO } from '@renderer/lib/motion'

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
            className="flex w-full items-center justify-between rounded-lg py-1.5 pr-2.5 text-left text-[12px] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-45"
          >
            <span className="truncate">{item.title}</span>
            {item.pageIndex !== null && (
              <span className="ml-2 shrink-0 font-mono text-[10px] text-[var(--text-muted)] tabular-nums">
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
  const {
    activeDoc,
    currentPageIndex,
    sideDrawerTab,
    outline,
    setSideDrawer,
    jumpToPage
  } = useEditorStore()

  const pagesListRef = useRef<HTMLDivElement | null>(null)
  const pages = activeDoc?.manifest.pages ?? []

  const pageVirtualizer = useVirtualizer({
    count: sideDrawerTab === 'pages' ? pages.length : 0,
    getScrollElement: () => pagesListRef.current,
    estimateSize: () => 46,
    overscan: 8
  })

  if (!activeDoc) return null

  const bookmarkedOrFlagged = pages
    .map((p, idx) => ({ page: p, idx }))
    .filter(({ page }) => page.bookmarked || page.flag !== 'none')

  const tabs: Array<{ id: SideDrawerTab; label: string; Icon: typeof Layers }> = [
    { id: 'pages', label: 'Pages', Icon: Layers },
    { id: 'outline', label: 'Outline', Icon: ListTree },
    { id: 'bookmarks', label: 'Marks', Icon: Bookmark }
  ]

  return (
    <motion.aside
      initial={{ width: 0, opacity: 0 }}
      animate={{ width: 264, opacity: 1 }}
      exit={{ width: 0, opacity: 0 }}
      transition={{ duration: 0.22, ease: EASE_OUT_EXPO }}
      className="flex h-full shrink-0 flex-col overflow-hidden border-r border-[var(--border-subtle)] bg-[var(--bg-surface)]/85 backdrop-blur-md"
    >
      {/* Tabs Header */}
      <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-2.5 py-2">
        <div className="flex items-center gap-1">
          {tabs.map(({ id, label, Icon }) => {
            const active = sideDrawerTab === id
            return (
              <button
                key={id}
                type="button"
                onClick={() => setSideDrawer(true, id)}
                className={`flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-[11px] font-semibold transition-colors ${
                  active
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" strokeWidth={1.75} />
                {label}
              </button>
            )
          })}
        </div>
        <button
          type="button"
          onClick={() => setSideDrawer(false)}
          aria-label="Close drawer"
          className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Tab Body */}
      <div ref={pagesListRef} className="flex-1 overflow-y-auto p-2.5">
        {sideDrawerTab === 'pages' && (
          <>
            {onOpenImportPages && (
              <button
                type="button"
                onClick={onOpenImportPages}
                className="mb-2.5 flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-canvas)]/70 py-2 text-[11.5px] font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--accent)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent)]"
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
                    height: 42,
                    transform: `translateY(${row.start}px)`
                  }}
                  className={`flex items-center justify-between rounded-xl px-3 text-left text-[12px] transition-colors ${
                    active
                      ? 'bg-[var(--accent-soft)] font-semibold text-[var(--text-primary)] ring-1 ring-[var(--accent)]/40'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <FileText className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                    <span className="font-mono tabular-nums">Page {row.index + 1}</span>
                    <span className="truncate text-[10px] text-[var(--text-muted)]">
                      {p.kind === 'pdf'
                        ? 'PDF'
                        : p.kind === 'image'
                          ? 'Imported'
                          : TEMPLATE_LABELS[p.template ?? 'blank']}
                    </span>
                  </span>
                  <span className="flex items-center gap-1.5">
                    {p.bookmarked && (
                      <Bookmark className="h-3 w-3 fill-[var(--accent)] text-[var(--accent)]" />
                    )}
                    {p.flag !== 'none' && (
                      <span
                        className="h-2 w-2 rounded-full"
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
              <div className="px-3 py-10 text-center text-[12px] text-[var(--text-muted)]">
                No embedded PDF table of contents found in this document.
              </div>
            ) : (
              <OutlineTree items={outline} onSelect={(idx) => jumpToPage(idx)} />
            )}
          </>
        )}

        {sideDrawerTab === 'bookmarks' && (
          <>
            {bookmarkedOrFlagged.length === 0 ? (
              <div className="px-3 py-10 text-center text-[12px] text-[var(--text-muted)]">
                Hover over any page header to bookmark it or add a revision flag.
              </div>
            ) : (
              <div className="space-y-1">
                {bookmarkedOrFlagged.map(({ page, idx }) => (
                  <button
                    key={page.id}
                    type="button"
                    onClick={() => jumpToPage(idx)}
                    className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-[12px] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                  >
                    <span className="font-mono font-medium tabular-nums">Page {idx + 1}</span>
                    <span className="flex items-center gap-1.5">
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
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </motion.aside>
  )
}
