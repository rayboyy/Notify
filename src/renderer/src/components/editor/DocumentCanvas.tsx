import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { defaultRangeExtractor, useVirtualizer } from '@tanstack/react-virtual'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowUp, ChevronLeft, ChevronRight } from 'lucide-react'
import { useEditorStore, type ZoomAnchor, type ZoomMode } from '@renderer/stores/editorStore'
import { useToolStore } from '@renderer/stores/toolStore'
import { SPRING_SNAPPY, TRANSITION_VIEW } from '@renderer/lib/motion'
import type { PageRef } from '@shared/schemas'
import { getEffectivePageDimensions, VirtualPage } from './VirtualPage'

const EMPTY_PAGES: PageRef[] = []
const BASE_PAGE_GAP = 24
const pageGapAtZoom = (z: number) => Math.round(BASE_PAGE_GAP * z)

interface PendingCommitAnchor {
  pageIndex: number
  localRatioX: number
  localRatioY: number
  vpX: number
  vpY: number
  vpClientX: number
  vpClientY: number
  targetZoom: number
}

export function DocumentCanvas() {
  const activeDoc = useEditorStore((s) => s.activeDoc)
  const currentPageIndex = useEditorStore((s) => s.currentPageIndex)
  const scrollToPageRequest = useEditorStore((s) => s.scrollToPageRequest)
  const zoom = useEditorStore((s) => s.zoom)
  const zoomRequest = useEditorStore((s) => s.zoomRequest)
  const zoomMode = useEditorStore((s) => s.zoomMode)
  const layoutMode = useEditorStore((s) => s.layoutMode)
  const pdfFilter = useEditorStore((s) => s.pdfFilter)
  const panningLock = useEditorStore((s) => s.panningLock)
  const setCurrentPageIndex = useEditorStore((s) => s.setCurrentPageIndex)
  const jumpToPage = useEditorStore((s) => s.jumpToPage)
  const setZoom = useEditorStore((s) => s.setZoom)
  const setVisualZoom = useEditorStore((s) => s.setVisualZoom)
  const requestSmoothZoom = useEditorStore((s) => s.requestSmoothZoom)
  const zoomBy = useEditorStore((s) => s.zoomBy)
  const insertTemplatePage = useEditorStore((s) => s.insertTemplatePage)
  const duplicatePage = useEditorStore((s) => s.duplicatePage)
  const toggleBookmark = useEditorStore((s) => s.toggleBookmark)
  const setPageFlag = useEditorStore((s) => s.setPageFlag)
  const rotatePage = useEditorStore((s) => s.rotatePage)
  const deletePage = useEditorStore((s) => s.deletePage)

  const activeTool = useToolStore((s) => s.activeTool)
  const toolbarDock = useToolStore((s) => s.toolbarDock)
  const topClearance = toolbarDock === 'top' ? 84 : 24
  const scrollRef = useRef<HTMLDivElement | null>(null)
  const zoomContentRef = useRef<HTMLDivElement | null>(null)
  const committedZoomRef = useRef(zoom)
  committedZoomRef.current = zoom
  const lastFitDocIdRef = useRef<string | null>(null)
  const lastMeasuredZoomRef = useRef(zoom)
  const lastMeasuredPagesRef = useRef<PageRef[]>(EMPTY_PAGES)
  const pendingCommitAnchorRef = useRef<PendingCommitAnchor | null>(null)
  const pinnedZoomPageRef = useRef<number | null>(null)
  const zoomAnimRef = useRef<{
    active: boolean
    rafId: number | null
    lastTime: number
    currentZoom: number
    targetZoom: number
    targetMode: ZoomMode
    baseZoom: number
    ratio: number
    tx: number
    ty: number
    startScrollLeft: number
    startScrollTop: number
    anchorContentX: number
    anchorContentY: number
    vpClientX: number
    vpClientY: number
    lastEmittedPct: number
  }>({
    active: false,
    rafId: null,
    lastTime: 0,
    currentZoom: zoom,
    targetZoom: zoom,
    targetMode: zoomMode,
    baseZoom: zoom,
    ratio: 1,
    tx: 0,
    ty: 0,
    startScrollLeft: 0,
    startScrollTop: 0,
    anchorContentX: 0,
    anchorContentY: 0,
    vpClientX: 0,
    vpClientY: 0,
    lastEmittedPct: Math.round(zoom * 100)
  })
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

  const pages = activeDoc?.manifest.pages ?? EMPTY_PAGES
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

  // Keep page horizontally centered on document open, layout/lock switch, or viewport resize
  useEffect(() => {
    const el = scrollRef.current
    if (!el || zoomAnimRef.current.active) return
    requestAnimationFrame(() => {
      if (el.scrollWidth > el.clientWidth) {
        el.scrollLeft = Math.round((el.scrollWidth - el.clientWidth) / 2)
      } else {
        el.scrollLeft = 0
      }
    })
  }, [activeDoc?.entry.id, layoutMode, panningLock, viewportSize.width])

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
    const isInitialDocFit = lastFitDocIdRef.current !== activeDoc.entry.id
    lastFitDocIdRef.current = activeDoc.entry.id

    if (zoomMode === 'fit-width') {
      const targetW = Math.max(240, viewportSize.width - padX)
      const computed = Math.min(2.4, Math.max(0.28, targetW / totalW))
      if (isInitialDocFit) {
        setZoom(computed, 'fit-width')
      } else if (Math.abs(computed - committedZoomRef.current) > 0.005) {
        requestSmoothZoom(computed, 'fit-width')
      }
    } else if (zoomMode === 'fit-page') {
      const targetW = Math.max(240, viewportSize.width - padX)
      const targetH = Math.max(240, viewportSize.height - padY)
      const computed = Math.min(2.4, Math.max(0.28, Math.min(targetW / totalW, targetH / maxH)))
      if (isInitialDocFit) {
        setZoom(computed, 'fit-page')
      } else if (Math.abs(computed - committedZoomRef.current) > 0.005) {
        requestSmoothZoom(computed, 'fit-page')
      }
    }
  }, [activeDoc, currentPageIndex, layoutMode, pages, requestSmoothZoom, setZoom, viewportSize.height, viewportSize.width, zoomMode])

  // Virtualizer for Continuous Vertical Scroll (scales effortlessly to 500+ pages!)
  const virtualizer = useVirtualizer({
    count: layoutMode === 'vertical' ? pages.length : 0,
    getScrollElement: () => scrollRef.current,
    estimateSize: (index) => {
      const p = pages[index]
      if (!p) return 900
      const eff = getEffectivePageDimensions(p)
      return Math.round(eff.height * zoom) + pageGapAtZoom(zoom)
    },
    // Keep the anchored page + its immediate neighbors mounted across zoom commits so their canvases NEVER flash blank!
    rangeExtractor: (range) => {
      const base = defaultRangeExtractor(range)
      const pinned = pinnedZoomPageRef.current
      if (pinned === null || pages.length === 0) return base
      const set = new Set(base)
      const from = Math.max(0, pinned - 1)
      const to = Math.min(pages.length - 1, pinned + 1)
      for (let i = from; i <= to; i++) set.add(i)
      return Array.from(set).sort((a, b) => a - b)
    },
    overscan: 2
  })

  // Helper: exact deterministic vertical layout width for any zoom level
  const getVerticalContentWidth = useCallback(
    (z: number) => {
      const maxW = pages.reduce((max, p) => {
        const eff = getEffectivePageDimensions(p)
        return Math.max(max, Math.round(eff.width * z))
      }, 0)
      return panningLock
        ? Math.max(viewportSize.width, maxW + 48)
        : Math.max(viewportSize.width + 360, 1200, maxW + 160)
    },
    [pages, panningLock, viewportSize.width]
  )

  // Exact deterministic total vertical height at the current zoom (available on render 1, never stale!)
  const totalVerticalHeight = useMemo(() => {
    if (layoutMode !== 'vertical') return 0
    const gap = pageGapAtZoom(zoom)
    let total = 0
    for (let i = 0; i < pages.length; i++) {
      const eff = getEffectivePageDimensions(pages[i])
      total += Math.round(eff.height * zoom) + gap
    }
    return total
  }, [layoutMode, pages, zoom])

  // Re-measure virtualizer and restore exact scroll anchor synchronously before paint (never loses page on deep zoom!)
  useLayoutEffect(() => {
    const content = zoomContentRef.current
    if (content && !zoomAnimRef.current.active) {
      content.style.transform = ''
      content.style.willChange = ''
      content.style.removeProperty('--zoom-inv-scale')
    }

    if (!activeDoc || pages.length === 0) return

    const anchor = pendingCommitAnchorRef.current
    const el = scrollRef.current

    if (anchor && el && Math.abs(zoom - anchor.targetZoom) <= 0.002) {
      if (layoutMode === 'vertical' && pages[anchor.pageIndex]) {
        // Pure-math exact position of anchor.pageIndex at the new zoom.
        // Because the DOM container ALREADY uses exact `totalVerticalHeight` on this render,
        // setting el.scrollTop BEFORE virtualizer.measure() is NEVER clamped and NEVER jumps pages!
        const gap = pageGapAtZoom(zoom)
        let pageTopY = topClearance
        for (let i = 0; i < anchor.pageIndex; i++) {
          const eff = getEffectivePageDimensions(pages[i])
          pageTopY += Math.round(eff.height * zoom) + gap
        }
        const targetEff = getEffectivePageDimensions(pages[anchor.pageIndex])
        const pageW = Math.round(targetEff.width * zoom)
        const pageH = Math.round(targetEff.height * zoom)
        const contentW = getVerticalContentWidth(zoom)
        const pageLeftX = (contentW - pageW) / 2

        const targetContentX = pageLeftX + anchor.localRatioX * pageW
        const targetContentY = pageTopY + anchor.localRatioY * pageH

        el.scrollLeft = Math.max(0, targetContentX - anchor.vpX)
        el.scrollTop = Math.max(0, targetContentY - anchor.vpY)
        lastMeasuredZoomRef.current = zoom
        lastMeasuredPagesRef.current = pages
        virtualizer.measure()
        setCurrentPageIndex(anchor.pageIndex)
        pendingCommitAnchorRef.current = null
        // Release the page pin on the next frame after virtualizer settles at the new scrollTop
        requestAnimationFrame(() => {
          if (!zoomAnimRef.current.active && !pendingCommitAnchorRef.current) {
            pinnedZoomPageRef.current = null
          }
        })
        return
      }

      const pageEl = el.querySelector<HTMLElement>(`[data-page-index="${anchor.pageIndex}"]`)
      if (pageEl) {
        const newRect = pageEl.getBoundingClientRect()
        const targetClientX = newRect.left + anchor.localRatioX * newRect.width
        const targetClientY = newRect.top + anchor.localRatioY * newRect.height
        el.scrollLeft += targetClientX - anchor.vpClientX
        el.scrollTop += targetClientY - anchor.vpClientY
      }
      pendingCommitAnchorRef.current = null
      pinnedZoomPageRef.current = null
    }

    if (
      layoutMode === 'vertical' &&
      (lastMeasuredZoomRef.current !== zoom || lastMeasuredPagesRef.current !== pages)
    ) {
      lastMeasuredZoomRef.current = zoom
      lastMeasuredPagesRef.current = pages
      virtualizer.measure()
    }
  }, [activeDoc, getVerticalContentWidth, layoutMode, pages, setCurrentPageIndex, topClearance, virtualizer, zoom])

  // Cancel any in-flight GPU zoom animation on document switch or unmount
  useEffect(() => {
    const anim = zoomAnimRef.current
    if (anim.rafId !== null) {
      cancelAnimationFrame(anim.rafId)
      anim.rafId = null
    }
    anim.active = false
    pendingCommitAnchorRef.current = null
    pinnedZoomPageRef.current = null
    if (zoomContentRef.current) {
      zoomContentRef.current.style.transform = ''
      zoomContentRef.current.style.willChange = ''
      zoomContentRef.current.style.removeProperty('--zoom-inv-scale')
    }
    return () => {
      if (zoomAnimRef.current.rafId !== null) {
        cancelAnimationFrame(zoomAnimRef.current.rafId)
        zoomAnimRef.current.rafId = null
      }
      zoomAnimRef.current.active = false
    }
  }, [activeDoc?.entry.id])

  // Silky 120fps GPU-composited smooth zoom engine locked strictly in-place (zero left/right or up/down drift)
  const startSmoothZoom = useCallback(
    (nextTarget: number, mode: ZoomMode, _anchor?: ZoomAnchor) => {
      const el = scrollRef.current
      const content = zoomContentRef.current
      if (!el || !content) {
        setZoom(nextTarget, mode)
        return
      }

      const rect = el.getBoundingClientRect()
      // Always anchor to the exact visible viewport center so the PDF only moves in & out, never shifting left/right
      const vpX = el.clientWidth / 2
      const vpY = el.clientHeight / 2
      const vpClientX = rect.left + vpX
      const vpClientY = rect.top + vpY

      const anim = zoomAnimRef.current
      const clampedTarget = Math.min(5, Math.max(0.25, nextTarget))

      if (!anim.active) {
        const base = committedZoomRef.current
        const contentRect = content.getBoundingClientRect()
        anim.active = true
        anim.baseZoom = base
        anim.currentZoom = base
        anim.ratio = 1
        anim.tx = 0
        anim.ty = 0
        anim.startScrollLeft = el.scrollLeft
        anim.startScrollTop = el.scrollTop
        anim.anchorContentX = vpClientX - contentRect.left
        anim.anchorContentY = vpClientY - contentRect.top
        anim.vpClientX = vpClientX
        anim.vpClientY = vpClientY
        anim.lastTime = performance.now()
        anim.lastEmittedPct = Math.round(base * 100)
        content.style.willChange = 'transform'
        content.style.transformOrigin = '0 0'
      }

      anim.targetZoom = clampedTarget
      anim.targetMode = mode

      const step = (now: number) => {
        const dt = Math.min(0.05, Math.max(0.001, (now - anim.lastTime) / 1000))
        anim.lastTime = now

        // Exponential critically-damped easing: instant response + silky deceleration (~190ms settle)
        const alpha = 1 - Math.exp(-16 * dt)
        anim.currentZoom += (anim.targetZoom - anim.currentZoom) * alpha

        const settled = Math.abs(anim.targetZoom - anim.currentZoom) < 0.0025
        if (settled) {
          anim.currentZoom = anim.targetZoom
        }

        const ratio = anim.currentZoom / anim.baseZoom
        // Compensate for any browser scrollbar clamp while keeping anchorContentX/Y pinned to exact viewport center
        const tx = anim.anchorContentX * (1 - ratio) + (el.scrollLeft - anim.startScrollLeft)
        const ty = anim.anchorContentY * (1 - ratio) + (el.scrollTop - anim.startScrollTop)
        anim.ratio = ratio
        anim.tx = tx
        anim.ty = ty

        content.style.transform = `translate3d(${tx}px, ${ty}px, 0) scale(${ratio})`
        content.style.setProperty('--zoom-inv-scale', String(1 / ratio))

        const pct = Math.round(anim.currentZoom * 100)
        if (pct !== anim.lastEmittedPct) {
          anim.lastEmittedPct = pct
          setVisualZoom(anim.currentZoom)
        }

        if (!settled) {
          anim.rafId = requestAnimationFrame(step)
          return
        }

        anim.rafId = null
        anim.active = false

        const finalZoom = Math.round(anim.targetZoom * 1000) / 1000
        if (Math.abs(finalZoom - committedZoomRef.current) < 0.001) {
          content.style.transform = ''
          content.style.willChange = ''
          content.style.removeProperty('--zoom-inv-scale')
          setVisualZoom(committedZoomRef.current)
          return
        }

        // Capture exact normalized anchor inside the closest visible page BEFORE committing layout zoom
        const pageEls = el.querySelectorAll<HTMLElement>('[data-page-index]')
        let bestEl: HTMLElement | null = null
        let bestDist = Infinity
        pageEls.forEach((pe) => {
          const r = pe.getBoundingClientRect()
          const dy =
            anim.vpClientY < r.top
              ? r.top - anim.vpClientY
              : anim.vpClientY > r.bottom
                ? anim.vpClientY - r.bottom
                : 0
          const dx =
            anim.vpClientX < r.left
              ? r.left - anim.vpClientX
              : anim.vpClientX > r.right
                ? anim.vpClientX - r.right
                : 0
          const d = Math.hypot(dx, dy)
          if (d < bestDist) {
            bestDist = d
            bestEl = pe
          }
        })

        if (bestEl) {
          const targetEl = bestEl as HTMLElement
          const r = targetEl.getBoundingClientRect()
          const idx = Number.parseInt(targetEl.dataset.pageIndex ?? '0', 10)
          const safeIdx = Number.isNaN(idx) ? 0 : idx
          pinnedZoomPageRef.current = safeIdx
          pendingCommitAnchorRef.current = {
            pageIndex: safeIdx,
            localRatioX: (anim.vpClientX - r.left) / Math.max(1, r.width),
            localRatioY: (anim.vpClientY - r.top) / Math.max(1, r.height),
            vpX: el.clientWidth / 2,
            vpY: el.clientHeight / 2,
            vpClientX: anim.vpClientX,
            vpClientY: anim.vpClientY,
            targetZoom: finalZoom
          }
        } else {
          content.style.transform = ''
          content.style.willChange = ''
          content.style.removeProperty('--zoom-inv-scale')
        }

        setZoom(finalZoom, anim.targetMode)
      }

      if (anim.rafId === null) {
        anim.lastTime = performance.now()
        anim.rafId = requestAnimationFrame(step)
      }
    },
    [setVisualZoom, setZoom]
  )

  // Trigger smooth GPU zoom whenever any toolbar button, shortcut, or wheel requests a zoom
  useEffect(() => {
    if (!zoomRequest) return
    startSmoothZoom(zoomRequest.target, zoomRequest.mode, zoomRequest.anchor)
  }, [zoomRequest, startSmoothZoom])

  // Native non-passive wheel listener for buttery Ctrl+Wheel & Trackpad Pinch-to-Zoom anchored to cursor
  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return
      e.preventDefault()
      const store = useEditorStore.getState()
      if (store.zoomLock) return
      const rawDelta = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY
      const clampedDelta = Math.max(-140, Math.min(140, rawDelta))
      const sensitivity = Math.abs(rawDelta) < 40 ? 0.0085 : 0.0022
      const factor = Math.exp(-clampedDelta * sensitivity)
      const baseTarget = zoomAnimRef.current.active ? zoomAnimRef.current.targetZoom : store.targetZoom
      const nextTarget = Math.min(5, Math.max(0.25, Math.round(baseTarget * factor * 1000) / 1000))
      store.requestSmoothZoom(nextTarget, 'custom')
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [activeDoc?.entry.id])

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
    if (zoomAnimRef.current.active || pendingCommitAnchorRef.current !== null) return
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
        requestSmoothZoom(1, 'custom')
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
  }, [currentPageIndex, jumpToPage, layoutMode, requestSmoothZoom, zoomBy])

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

  const verticalContentWidth = getVerticalContentWidth(zoom)

  const spreadLeftIdx = layoutMode === 'spread' ? Math.floor(currentPageIndex / 2) * 2 : currentPageIndex
  const spreadRightIdx = spreadLeftIdx + 1 < pages.length ? spreadLeftIdx + 1 : null

  const isPanCursor = spacePanning || activeTool === 'pan'

  return (
    <div className="relative flex-1 overflow-hidden">
      <div
        ref={scrollRef}
        data-doc-scroll="true"
        onScroll={handleScroll}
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
        <div
          ref={zoomContentRef}
          className="min-h-full origin-top-left"
          style={layoutMode === 'vertical' ? { width: `${verticalContentWidth}px` } : undefined}
        >
        {layoutMode === 'vertical' ? (
          <div
            className="relative mx-auto py-8"
            style={{
              height: totalVerticalHeight + topClearance + 96,
              width: `${verticalContentWidth}px`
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
        </div>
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
