import { useEffect, useState } from 'react'
import { motion } from 'motion/react'
import { ChevronDown, ChevronUp, Search, X } from 'lucide-react'
import { useEditorStore } from '@renderer/stores/editorStore'
import { useAnnotationStore } from '@renderer/stores/annotationStore'
import { pdfCache } from '@renderer/lib/pdfCache'
import { TRANSITION_POPOVER } from '@renderer/lib/motion'

interface SearchHit {
  pageIndex: number
  snippet: string
}

interface DocSearchBarProps {
  onClose: () => void
}

export function DocSearchBar({ onClose }: DocSearchBarProps) {
  const activeDoc = useEditorStore((s) => s.activeDoc)
  const jumpToPage = useEditorStore((s) => s.jumpToPage)
  const pagesData = useAnnotationStore((s) => s.pages)

  const [query, setQuery] = useState('')
  const [hits, setHits] = useState<SearchHit[]>([])
  const [activeHitIdx, setActiveHitIdx] = useState(0)
  const [searching, setSearching] = useState(false)

  useEffect(() => {
    const q = query.trim().toLowerCase()
    if (!q || !activeDoc) {
      setHits([])
      setActiveHitIdx(0)
      return
    }

    let cancelled = false
    const timer = setTimeout(() => {
      void (async () => {
        setSearching(true)
        const found: SearchHit[] = []
        const pages = activeDoc.manifest.pages

        for (let i = 0; i < pages.length; i++) {
          if (cancelled) return
          const p = pages[i]
          let matched = false

          // 1. Check text boxes & sticky notes (load from disk if page isn't in memory yet!)
          let ann = pagesData[p.id]
          if (!ann && p.hasAnnotations) {
            try {
              ann = await window.notifyAPI.annotations.loadPage(
                activeDoc.entry.relDir,
                activeDoc.entry.id,
                p.id
              )
            } catch {
              // ignore unreadable annotation file
            }
          }
          if (cancelled) return
          if (ann) {
            const combinedNotes = [
              ...ann.textBoxes.map((t) => t.text),
              ...ann.stickyNotes.map((s) => s.text)
            ]
              .join(' ')
              .toLowerCase()
            if (combinedNotes.includes(q)) {
              found.push({ pageIndex: i, snippet: 'Annotation match' })
              matched = true
            }
          }

          // 2. Check PDF embedded text content
          if (!matched && p.kind === 'pdf' && activeDoc.pdfRelPath && typeof p.pdfPageIndex === 'number') {
            try {
              const { textContent } = await pdfCache.getPageTextContent(
                activeDoc.pdfRelPath,
                p.pdfPageIndex
              )
              const pageStr = textContent.items
                .map((it) => ('str' in it ? it.str : ''))
                .join(' ')
                .toLowerCase()
              if (pageStr.includes(q)) {
                found.push({ pageIndex: i, snippet: 'PDF text match' })
              }
            } catch {
              // ignore unreadable PDF text stream
            }
          }
        }

        if (!cancelled) {
          setHits(found)
          setActiveHitIdx(0)
          setSearching(false)
          if (found.length > 0) {
            jumpToPage(found[0].pageIndex)
          }
        }
      })()
    }, 220)

    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [activeDoc, jumpToPage, pagesData, query])

  const stepHit = (delta: 1 | -1) => {
    if (hits.length === 0) return
    const next = (activeHitIdx + delta + hits.length) % hits.length
    setActiveHitIdx(next)
    jumpToPage(hits[next].pageIndex)
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: -6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -6 }}
      transition={TRANSITION_POPOVER}
      className="notify-glass absolute right-4 top-3 z-40 flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-[12px]"
    >
      <Search className="h-3.5 w-3.5 text-[var(--accent)]" />
      <input
        autoFocus
        type="text"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') onClose()
          else if (e.key === 'Enter') stepHit(e.shiftKey ? -1 : 1)
        }}
        placeholder="Find in PDF & notes..."
        className="w-44 bg-transparent text-[12px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
      />
      <span className="min-w-[44px] text-right font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
        {searching ? '...' : hits.length > 0 ? `${activeHitIdx + 1}/${hits.length}` : query ? '0/0' : ''}
      </span>
      <button
        type="button"
        disabled={hits.length === 0}
        onClick={() => stepHit(-1)}
        className="rounded p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] disabled:opacity-30"
      >
        <ChevronUp className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        disabled={hits.length === 0}
        onClick={() => stepHit(1)}
        className="rounded p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] disabled:opacity-30"
      >
        <ChevronDown className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        onClick={onClose}
        aria-label="Close search"
        className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </motion.div>
  )
}
