import { useCallback, useEffect, useRef, useState } from 'react'
import { useVirtualizer } from '@tanstack/react-virtual'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowUp, ChevronLeft, ChevronRight } from 'lucide-react'
import { useEditorStore } from '@renderer/stores/editorStore'
import { useToolStore } from '@renderer/stores/toolStore'
import { SPRING_SNAPPY, TRANSITION_VIEW } from '@renderer/lib/motion'
import { getEffectivePageDimensions, VirtualPage } from './VirtualPage'

const PAGE_GAP = 32

export function DocumentCanvas() {
  const {
    activeDoc,
    currentPageIndex,
    scrollToPageRequest,
    zoom,
    zoomMode,
    layoutMode,
    pdfFilter,
    zoomLock,
    panningLock,
    setCurrentPageIndex,
    jumpToPage,
    setZoom,
    zoomBy,
    insertTemplatePage,
    duplicatePage,
    toggleBookmark,
    setPageFlag,
    rotatePage,
    deletePage
  } = useEditorStore()

  const activeTool = useToolStore((s) => s.activeTool)
  const toolbarDock = useToolStore((s) => s.toolbarDock)
  const topClearance = toolbarDock === 'top' ? 84 : 24
  const scrollRef = useRef<HTMLDivElement | null>(null)
  const [viewportSize, setViewportSize] = useState({ width: 1000, height: 700 })
  const [editingPageNum, setEditingPageNum] = useState(false)
  const [pageInput, setPageInput] = useState('')
  const [spacePanning, setSpacePanning] = useState(false)
  const panDragRef = useRef<{
    pointerId: number
    x: number
    y: number
    scrollLeft: number
    scrollTop: number
  } | null>(null)

  const pages = activeDoc?.manifest.pages ?? []
  const pdfRelPath = activeDoc?.pdfRelPath ?? null

  // Track viewport size for Fit Width & Fit Page zoom modes
  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect
      if (rect && rect.width > 0 && rect.height > 0) {
        setViewportSize({ width: rect.width, height: rect.height })
      }
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // Keep page horizontally centered inside the free-pan workspace on open
  useEffect(() => {
    const el = scrollRef.current
    if (!el || panningLock) return
    requestAnimationFrame(() => {
      if (el.scrollWidth > el.clientWidth) {
        el.scrollLeft = Math.round((el.scrollWidth - el.clientWidth) / 2)
      }
    })
  }, [activeDoc?.entry.id, layoutMode, panningLock])

  // Auto-calculate zoom when Fit Width or Fit Page is active (including exact 2-page rectangular spreads!)
  useEffect(() => {
    if (!activeDoc || pages.length === 0 || zoomMode === 'custom') return
    const spreadLeft =
      layoutMode === 'spread' ? Math.floor(currentPageIndex / 2) * 2 : currentPageIndex
    const leftPage = pages[spreadLeft] ?? pages[0]
    const rightPage =
      layoutMode === 'spread' && spreadLeft + 1 < pages.length ? pages[spreadLeft + 1] : null
    const leftEff = getEffectivePageDimensions(leftPage)
    const rightEff = rightPage ? getEffectivePageDimensions(rightPage) : null

    const totalW =
      layoutMode === 'spread' && rightEff
        ? leftEff.width + rightEff.width + 24
        : leftEff.width
    const maxH =
      layoutMode === 'spread' && rightEff
        ? Math.max(leftEff.height, rightEff.height)
        : leftEff.height

    const padX = layoutMode === 'spread' ? 140 : 88
    const padY = 128

    if (zoomMode === 'fit-width') {
      const targetW = Math.max(240, viewportSize.width - padX)
      const computed = Math.min(2.4, Math.max(0.28, targetW / totalW))
      setZoom(computed, 'fit-width')
    } else if (zoomMode === 'fit-page') {
      const targetW = Math.max(240, viewportSize.width - padX)
      const targetH = Math.max(240, viewportSize.height - padY)
      const computed = Math.min(2.4, Math.max(0.28, Math.min(targetW / totalW, targetH / maxH)))
      setZoom(computed, 'fit-page')
    }
  }, [activeDoc, currentPageIndex, layoutMode, pages, setZoom, viewportSize.height, viewportSize.width, zoomMode])

  // Virtualizer for Continuous Vertical Scroll (scales effortlessly to 500+ pages!)
  const virtualizer = useVirtualizer({
    count: layoutMode === 'vertical' ? pages.length : 0,
    getScrollElement: () => scrollRef.current,
    estimateSize: (index) => {
      const p = pages[index]
      if (!p) return 900
      const eff = getEffectivePageDimensions(p)
      return Math.round(eff.height * zoom) + PAGE_GAP + 28
    },
    overscan: 2
  })

  // Re-measure virtualizer when zoom or page dimensions change
  useEffect(() => {
    if (layoutMode === 'vertical') {
      virtualizer.measure()
    }
  }, [layoutMode, pages, virtualizer, zoom])

  // Handle programmatic Jump-to-Page requests
  useEffect(() => {
    if (!scrollToPageRequest) return
    if (layoutMode === 'vertical') {
      virtualizer.scrollToIndex(scrollToPageRequest.index, { align: 'start' })
    }
  }, [layoutMode, scrollToPageRequest, virtualizer])

  // Track visible page index during vertical scroll
  const handleScroll = useCallback(() => {
    if (layoutMode !== 'vertical') return
    const items = virtualizer.getVirtualItems()
    if (items.length === 0) return
    const scrollTop = scrollRef.current?.scrollTop ?? 0
    const viewMid = scrollTop + viewportSize.height * 0.35
    const activeItem =
      items.find((it) => it.start <= viewMid && it.end >= viewMid) ?? items[0]
    if (activeItem) {
      setCurrentPageIndex(activeItem.index)
    }
  }, [layoutMode, setCurrentPageIndex, viewportSize.height, virtualizer])

  // Keyboard navigation + Ctrl+Wheel Zoom + Space Panning
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        document.activeElement instanceof HTMLInputElement ||
        document.activeElement instanceof HTMLTextAreaElement
      ) {
        return
      }
      if (e.code === 'Space') {
        setSpacePanning(true)
      } else if (layoutMode !== 'vertical' && e.key === 'ArrowRight') {
        e.preventDefault()
        jumpToPage(currentPageIndex + (layoutMode === 'spread' ? 2 : 1))
      } else if (layoutMode !== 'vertical' && e.key === 'ArrowLeft') {
        e.preventDefault()
        jumpToPage(currentPageIndex - (layoutMode === 'spread' ? 2 : 1))
      } else if ((e.ctrlKey || e.metaKey) && (e.key === '=' || e.key === '+')) {
        e.preventDefault()
        zoomBy(0.15)
      } else if ((e.ctrlKey || e.metaKey) && e.key === '-') {
        e.preventDefault()
        zoomBy(-0.15)
      } else if ((e.ctrlKey || e.metaKey) && e.key === '0') {
        e.preventDefault()
        setZoom(1, 'custom')
      }
    }

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        setSpacePanning(false)
        panDragRef.current = null
      }
    }

    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
    }
  }, [currentPageIndex, jumpToPage, layoutMode, setZoom, zoomBy])

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault()
      if (zoomLock) return
      const delta = e.deltaY < 0 ? 0.12 : -0.12
      zoomBy(delta)
    }
  }

  const handlePanPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const wantsPan =
      e.button === 1 || (e.button === 0 && (spacePanning || activeTool === 'pan'))
    if (!wantsPan) return
    e.preventDefault()
    const el = scrollRef.current
    if (!el) return
    el.setPointerCapture(e.pointerId)
    panDragRef.current = {
      pointerId: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      scrollLeft: el.scrollLeft,
      scrollTop: el.scrollTop
    }
  }

  const handlePanPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = panDragRef.current
    const el = scrollRef.current
    if (!drag || drag.pointerId !== e.pointerId || !el) return
    if (!panningLock) {
      el.scrollLeft = drag.scrollLeft - (e.clientX - drag.x)
    }
    el.scrollTop = drag.scrollTop - (e.clientY - drag.y)
  }

  const handlePanPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = panDragRef.current
    if (!drag || drag.pointerId !== e.pointerId) return
    panDragRef.current = null
    try {
      e.currentTarget.releasePointerCapture(e.pointerId)
    } catch {
      // Ignore if already released
    }
  }

  const handlePageJumpSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const num = Number.parseInt(pageInput, 10)
    if (!Number.isNaN(num) && num >= 1 && num <= pages.length) {
      jumpToPage(num - 1)
    }
    setEditingPageNum(false)
  }

  if (!activeDoc) return null

  const spreadLeftIdx = layoutMode === 'spread' ? Math.floor(currentPageIndex / 2) * 2 : currentPageIndex
  const spreadRightIdx = spreadLeftIdx + 1 < pages.length ? spreadLeftIdx + 1 : null

  const isPanCursor = spacePanning || activeTool === 'pan'

  return (
    <div className="relative flex-1 overflow-hidden">
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        onWheel={handleWheel}
        onPointerDown={handlePanPointerDown}
        onPointerMove={handlePanPointerMove}
        onPointerUp={handlePanPointerUp}
        onPointerCancel={handlePanPointerUp}
        style={{ touchAction: isPanCursor ? 'none' : undefined }}
        className={`h-full w-full overflow-auto ${
          panningLock ? 'overflow-x-hidden' : ''
        } ${isPanCursor ? 'cursor-grab active:cursor-grabbing' : ''}`}
      >
        <motion.div
          key={activeDoc.entry.id}
          initial={{ opacity: 0.72 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
          className="min-h-full"
        >
        {layoutMode === 'vertical' ? (
          <div
            className="relative mx-auto py-8"
            style={{
              height: virtualizer.getTotalSize() + topClearance + 96,
              minWidth: panningLock ? '100%' : `${Math.max(viewportSize.width + 360, 1200)}px`
            }}
          >
            {virtualizer.getVirtualItems().map((vRow) => {
              const page = pages[vRow.index]
              if (!page) return null
              return (
                <div
                  key={page.id}
                  style={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    width: '100%',
                    transform: `translateY(${vRow.start + topClearance}px)`
                  }}
                  className="flex justify-center px-12"
                >
                  <VirtualPage
                    page={page}
                    pageIndex={vRow.index}
                    pdfRelPath={pdfRelPath}
                    zoom={zoom}
                    pdfFilter={pdfFilter}
                    canDelete={pages.length > 1}
                    onDuplicate={() => void duplicatePage(vRow.index)}
                    onInsertBelow={() => void insertTemplatePage(vRow.index)}
                    onToggleBookmark={() => void toggleBookmark(page.id)}
                    onCycleFlag={(flag) => void setPageFlag(page.id, flag)}
                    onRotate={() => void rotatePage(page.id, 90)}
                    onDelete={() => void deletePage(page.id)}
                  />
                </div>
              )
            })}
          </div>
        ) : (
          /* Single-Page Flip & Two-Page Book Spread */
          <div
            className={`flex min-h-full items-center justify-center px-8 ${
              toolbarDock === 'top' ? 'pb-10 pt-24' : 'pb-24 pt-8'
            }`}
          >
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={`${layoutMode}-${spreadLeftIdx}`}
                initial={{ opacity: 0, x: 14 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -14 }}
                transition={TRANSITION_VIEW}
                className="flex items-start justify-center gap-6"
              >
                {pages[spreadLeftIdx] && (
                  <VirtualPage
                    page={pages[spreadLeftIdx]}
                    pageIndex={spreadLeftIdx}
                    pdfRelPath={pdfRelPath}
                    zoom={zoom}
                    pdfFilter={pdfFilter}
                    canDelete={pages.length > 1}
                    onDuplicate={() => void duplicatePage(spreadLeftIdx)}
                    onInsertBelow={() => void insertTemplatePage(spreadLeftIdx)}
                    onToggleBookmark={() => void toggleBookmark(pages[spreadLeftIdx].id)}
                    onCycleFlag={(flag) => void setPageFlag(pages[spreadLeftIdx].id, flag)}
                    onRotate={() => void rotatePage(pages[spreadLeftIdx].id, 90)}
                    onDelete={() => void deletePage(pages[spreadLeftIdx].id)}
                  />
                )}
                {layoutMode === 'spread' && spreadRightIdx !== null && pages[spreadRightIdx] && (
                  <VirtualPage
                    page={pages[spreadRightIdx]}
                    pageIndex={spreadRightIdx}
                    pdfRelPath={pdfRelPath}
                    zoom={zoom}
                    pdfFilter={pdfFilter}
                    canDelete={pages.length > 1}
                    onDuplicate={() => void duplicatePage(spreadRightIdx)}
                    onInsertBelow={() => void insertTemplatePage(spreadRightIdx)}
                    onToggleBookmark={() => void toggleBookmark(pages[spreadRightIdx].id)}
                    onCycleFlag={(flag) => void setPageFlag(pages[spreadRightIdx].id, flag)}
                    onRotate={() => void rotatePage(pages[spreadRightIdx].id, 90)}
                    onDelete={() => void deletePage(pages[spreadRightIdx].id)}
                  />
                )}
              </motion.div>
            </AnimatePresence>
          </div>
        )}
        </motion.div>
      </div>

      {/* Horizontal / Spread Prev-Next Floating Arrows */}
      {layoutMode !== 'vertical' && pages.length > 1 && (
        <>
          <button
            type="button"
            disabled={currentPageIndex === 0}
            onClick={() => jumpToPage(currentPageIndex - (layoutMode === 'spread' ? 2 : 1))}
            aria-label="Previous page"
            className="notify-material absolute left-4 top-1/2 z-30 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full text-[var(--text-primary)] transition-transform hover:scale-105 disabled:opacity-25"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <button
            type="button"
            disabled={
              layoutMode === 'spread'
                ? spreadRightIdx === null || spreadRightIdx >= pages.length - 1
                : currentPageIndex >= pages.length - 1
            }
            onClick={() => jumpToPage(currentPageIndex + (layoutMode === 'spread' ? 2 : 1))}
            aria-label="Next page"
            className="notify-material absolute right-4 top-1/2 z-30 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full text-[var(--text-primary)] transition-transform hover:scale-105 disabled:opacity-25"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </>
      )}

      {/* Bottom-Right Floating Controls: Jump-to-Top (v1.5) + Clickable Page Number Pill (v1.11) */}
      <div className="absolute bottom-5 right-6 z-30 flex items-center gap-2">
        <AnimatePresence>
          {currentPageIndex >= 2 && (
            <motion.button
              type="button"
              initial={{ opacity: 0, scale: 0.9, y: 6 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 6 }}
              transition={SPRING_SNAPPY}
              onClick={() => jumpToPage(0)}
              title="Jump to Top (Page 1)"
              aria-label="Jump to first page"
              className="notify-glass flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
            >
              <ArrowUp className="h-3.5 w-3.5" strokeWidth={2} />
            </motion.button>
          )}
        </AnimatePresence>

        <div className="notify-glass flex h-8 items-center rounded-full px-3 text-[12px] font-medium text-[var(--text-primary)] tabular-nums">
          {editingPageNum ? (
            <form onSubmit={handlePageJumpSubmit} className="flex items-center gap-1">
              <input
                autoFocus
                type="number"
                min={1}
                max={pages.length}
                value={pageInput}
                onChange={(e) => setPageInput(e.target.value)}
                onBlur={() => setEditingPageNum(false)}
                className="w-12 rounded bg-[var(--bg-canvas)] px-1.5 py-0.5 text-center font-mono text-[12px] text-[var(--text-primary)] focus:outline-none"
              />
              <span className="text-[var(--text-muted)]">/ {pages.length}</span>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => {
                setPageInput(String(currentPageIndex + 1))
                setEditingPageNum(true)
              }}
              title="Click to jump to a specific page"
              className="font-mono text-[12px] hover:text-[var(--accent)]"
            >
              {currentPageIndex + 1} <span className="text-[var(--text-muted)]">/ {pages.length}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
