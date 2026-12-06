import { BookOpen, FileText, X } from 'lucide-react'
import { useTabsStore } from '@renderer/stores/tabsStore'
import { useEditorStore } from '@renderer/stores/editorStore'

export function TabBar() {
  const openTabs = useTabsStore((s) => s.openTabs)
  const removeTab = useTabsStore((s) => s.removeTab)
  const activeDoc = useEditorStore((s) => s.activeDoc)
  const openDocument = useEditorStore((s) => s.openDocument)
  const closeDocument = useEditorStore((s) => s.closeDocument)

  if (openTabs.length <= 1) return null

  const handleCloseTab = async (id: string) => {
    const isClosingActive = activeDoc?.entry.id === id
    const fallback = removeTab(id)
    if (isClosingActive) {
      if (fallback) {
        await openDocument(fallback)
      } else {
        await closeDocument()
      }
    }
  }

  return (
    <div className="flex h-9 shrink-0 items-center gap-1 overflow-x-auto border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/80 px-2.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {openTabs.map((tab) => {
        const active = activeDoc?.entry.id === tab.id
        return (
          <div
            key={tab.id}
            onClick={() => !active && void openDocument(tab)}
            onMouseDown={(e) => {
              if (e.button === 1) {
                e.preventDefault()
                void handleCloseTab(tab.id)
              }
            }}
            className={`group flex h-7 max-w-[200px] shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 text-[12px] transition-colors ${
              active
                ? 'border-[var(--accent)]/40 bg-[var(--accent-soft)] font-semibold text-[var(--text-primary)]'
                : 'border-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
            }`}
          >
            {tab.kind === 'pdf' ? (
              <FileText className="h-3.5 w-3.5 shrink-0 text-rose-400" />
            ) : (
              <BookOpen className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
            )}
            <span className="truncate">{tab.title}</span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                void handleCloseTab(tab.id)
              }}
              aria-label={`Close ${tab.title}`}
              className="ml-0.5 rounded p-0.5 text-[var(--text-muted)] opacity-60 hover:bg-[var(--bg-active)] hover:text-[var(--text-primary)] group-hover:opacity-100"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        )
      })}
    </div>
  )
}
