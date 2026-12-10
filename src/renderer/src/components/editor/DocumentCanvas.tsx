import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { defaultRangeExtractor, useVirtualizer } from '@tanstack/react-virtual'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowUp, ChevronLeft, ChevronRight } from 'lucide-react'
import {
  getDocScrollPosition,
  saveDocScrollPosition,
  useEditorStore,
  type ZoomAnchor,
  type ZoomMode
} from '@renderer/stores/editorStore'
import { useToolStore } from '@renderer/stores/toolStore'
import { EASE_OUT_EXPO, SPRING_SNAPPY, TRANSITION_VIEW } from '@renderer/lib/motion'
import { pdfCache } from '@renderer/lib/pdfCache'
import { scrollState } from '@renderer/lib/scrollState'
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
  const minimalTopBar = useEditorStore((s) => s.minimalTopBar)
  const setCurrentPageIndex = useEditorStore((s) => s.setCurrentPageIndex)
  const jumpToPage = useEditorStore((s) => s.jumpToPage)
  const setZoom = useEditorStore((s) => s.setZoom)
  const setVisualZoom = useEditorStore((s) => s.setVisualZoom)
  const requestSmoothZoom = useEditorStore((s) => s.requestSmoothZoom)
  const zoomBy = useEditorStore((s) => s.zoomBy)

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
  const prevMinimalTopBarRef = useRef(minimalTopBar)
  const chromeTransitionUntilRef = useRef(0)
  if (prevMinimalTopBarRef.current !== minimalTopBar) {
    prevMinimalTopBarRef.current = minimalTopBar
    // Suppress fit-page/fit-width auto-zoom & horizontal re-centering while Hide/Show animates
    chromeTransitionUntilRef.current = performance.now() + 420
  }
  const panMomentumRafRef = useRef<number | null>(null)
  const smoothScrollRafRef = useRef<number | null>(null)
  const scrollEventRafRef = useRef<number | null>(null)
  const lastPageIdxUpdateRef = useRef(0)
  // Center-relative horizontal pan offset (px). Always 0 unless the user explicitly pans left/right!
  const userPanOffsetXRef = useRef(0)
  const programmaticScrollLeftUntilRef = useRef(0)
  const lastCenteredDocIdRef = useRef<string | null>(null)
  const lastCenteredLayoutRef = useRef(layoutMode)
  const wheelSmoothRef = useRef<{
    active: boolean
    rafId: number | null
    targetTop: number
    targetLeft: number
    currentTop: number
    currentLeft: number
    lastTime: number
  }>({
    active: false,
    rafId: null,
    targetTop: 0,
    targetLeft: 0,
    currentTop: 0,
    currentLeft: 0,
    lastTime: 0
  })
  const panDragRef = useRef<{
    pointerId: number
    x: number
    y: number
    scrollLeft: number
    scrollTop: number
    lastX: number
    lastY: number
    lastTime: number
    vx: number
    vy: number
  } | null>(null)

  const cancelPanMomentum = useCallback(() => {
    if (panMomentumRafRef.current !== null) {
      cancelAnimationFrame(panMomentumRafRef.current)
      panMomentumRafRef.current = null
    }
    if (smoothScrollRafRef.current !== null) {
      cancelAnimationFrame(smoothScrollRafRef.current)
      smoothScrollRafRef.current = null
    }
    if (wheelSmoothRef.current.rafId !== null) {
      cancelAnimationFrame(wheelSmoothRef.current.rafId)
      wheelSmoothRef.current.rafId = null
    }
    wheelSmoothRef.current.active = false
  }, [])

  const pages = activeDoc?.manifest.pages ?? EMPTY_PAGES
  const pdfRelPath = activeDoc?.pdfRelPath ?? null

  // Track viewport size for Fit Width & Fit Page zoom modes
  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect
      if (rect && rect.width > 0 && rect.height > 0) {
        const nextW = Math.round(rect.width)
        const nextH = Math.round(rect.height)
        setViewportSize((prev) =>
          prev.width === nextW && prev.height === nextH ? prev : { width: nextW, height: nextH }
        )
      }
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // Helper: synchronously set el.scrollLeft relative to exact horizontal center (never triggers user-pan drift!)
  const applyCenteredScrollLeft = useCallback((el: HTMLElement, offsetX: number) => {
    const maxLeft = Math.max(0, el.scrollWidth - el.clientWidth)
    const centerLeft = Math.round(maxLeft / 2)
    const targetLeft = Math.max(0, Math.min(maxLeft, centerLeft + Math.round(offsetX)))
    programmaticScrollLeftUntilRef.current = performance.now() + 80
    if (el.scrollLeft !== targetLeft) {
      el.scrollLeft = targetLeft
    }
  }, [])

  // Helper: record user's explicit center-relative horizontal offset after cursor pan or horizontal scroll
  const recordUserPanOffsetX = useCallback((el: HTMLElement) => {
    const maxLeft = Math.max(0, el.scrollWidth - el.clientWidth)
    const centerLeft = Math.round(maxLeft / 2)
    userPanOffsetXRef.current = Math.round(el.scrollLeft - centerLeft)
  }, [])

  // Auto-calculate zoom when Fit Width or Fit Page is active (including exact 2-page rectangular spreads!)
  useEffect(() => {
    if (!activeDoc || pages.length === 0 || zoomMode === 'custom') return
    const isInitialDocFit = lastFitDocIdRef.current !== activeDoc.entry.id
    // Never change zoom because the user clicked Hide/Show on the top bar!
    if (!isInitialDocFit && performance.now() < chromeTransitionUntilRef.current) return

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
    lastFitDocIdRef.current = activeDoc.entry.id

    if (zoomMode === 'fit-width') {
      const targetW = Math.max(240, viewportSize.width - padX)
      const computed = Math.min(2.4, Math.max(0.25, targetW / totalW))
      if (isInitialDocFit) {
        setZoom(computed, 'fit-width')
      } else if (Math.abs(computed - committedZoomRef.current) > 0.02) {
        requestSmoothZoom(computed, 'fit-width')
      }
    } else if (zoomMode === 'fit-page') {
      const targetW = Math.max(240, viewportSize.width - padX)
      const targetH = Math.max(240, viewportSize.height - padY)
      const computed = Math.min(2.4, Math.max(0.25, Math.min(targetW / totalW, targetH / maxH)))
      if (isInitialDocFit) {
        setZoom(computed, 'fit-page')
      } else if (Math.abs(computed - committedZoomRef.current) > 0.02) {
        requestSmoothZoom(computed, 'fit-page')
      }
    }
  }, [activeDoc, currentPageIndex, layoutMode, pages, requestSmoothZoom, setZoom, viewportSize.height, viewportSize.width, zoomMode])

  // Virtualizer for Continuous Vertical Scroll (scales effortlessly to 500+ pages!)
  const virtualizer = useVirtualizer({
    count: layoutMode === 'vertical' ? pages.length : 0,
    getScrollElement: () => scrollRef.current,
    getItemKey: (index) => pages[index]?.id ?? index,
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

  // Memoize widest logical page once per document so getVerticalContentWidth is O(1) even for 2,000+ pages
  const maxEffectivePageWidth = useMemo(() => {
    let max = 0
    for (let i = 0; i < pages.length; i++) {
      const w = getEffectivePageDimensions(pages[i]).width
      if (w > max) max = w
    }
    return max
  }, [pages])

  // Helper: exact deterministic vertical layout width for any zoom level
  const getVerticalContentWidth = useCallback(
    (z: number) => {
      const maxW = Math.round(maxEffectivePageWidth * z)
      return panningLock
        ? Math.max(viewportSize.width, maxW + 96)
        : Math.max(viewportSize.width + 360, 1200, maxW + 160)
    },
    [maxEffectivePageWidth, panningLock, viewportSize.width]
  )

  // Exact deterministic per-page Y offsets & total vertical height at current zoom (available on render 1, never stale!)
  const { pageOffsets, totalVerticalHeight } = useMemo(() => {
    if (layoutMode !== 'vertical') return { pageOffsets: [] as number[], totalVerticalHeight: 0 }
    const gap = pageGapAtZoom(zoom)
    const offsets = new Array<number>(pages.length)
    let total = 0
    for (let i = 0; i < pages.length; i++) {
      offsets[i] = total
      const eff = getEffectivePageDimensions(pages[i])
      total += Math.round(eff.height * zoom) + gap
    }
    return { pageOffsets: offsets, totalVerticalHeight: total }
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
        // Pure-math exact position of anchor.pageIndex at the new zoom (O(1) via precomputed pageOffsets!).
        // Because the DOM container ALREADY uses exact `totalVerticalHeight` on this render,
        // setting el.scrollTop BEFORE virtualizer.measure() is NEVER clamped and NEVER jumps pages!
        const pageTopY = topClearance + (pageOffsets[anchor.pageIndex] ?? 0)
        const targetEff = getEffectivePageDimensions(pages[anchor.pageIndex])
        const pageW = Math.round(targetEff.width * zoom)
        const pageH = Math.round(targetEff.height * zoom)
        const contentW = getVerticalContentWidth(zoom)
        const pageLeftX = (contentW - pageW) / 2

        const targetContentX = pageLeftX + anchor.localRatioX * pageW
        const targetContentY = pageTopY + anchor.localRatioY * pageH

        const maxLeft = Math.max(0, contentW - el.clientWidth)
        const centerLeft = Math.round(maxLeft / 2)
        if (panningLock || Math.abs(userPanOffsetXRef.current) < 2) {
          userPanOffsetXRef.current = 0
          programmaticScrollLeftUntilRef.current = performance.now() + 80
          el.scrollLeft = centerLeft
        } else {
          programmaticScrollLeftUntilRef.current = performance.now() + 80
          el.scrollLeft = Math.max(0, Math.min(maxLeft, targetContentX - anchor.vpX))
          userPanOffsetXRef.current = Math.round(el.scrollLeft - centerLeft)
        }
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
        if (panningLock || Math.abs(userPanOffsetXRef.current) < 2) {
          userPanOffsetXRef.current = 0
          applyCenteredScrollLeft(el, 0)
        } else {
          programmaticScrollLeftUntilRef.current = performance.now() + 80
          el.scrollLeft += targetClientX - anchor.vpClientX
          recordUserPanOffsetX(el)
        }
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
  }, [activeDoc, applyCenteredScrollLeft, getVerticalContentWidth, layoutMode, pageOffsets, pages, panningLock, recordUserPanOffsetX, setCurrentPageIndex, topClearance, virtualizer, zoom])

  const verticalContentWidth = getVerticalContentWidth(zoom)

  // Deterministic pre-paint Center-Relative Panning:
  // Keeps the page dead-center synchronously BEFORE browser paint whenever panning is locked/unlocked,
  // content width changes, layout switches, or viewport resizes. Only shifts off-center when the user
  // explicitly pans horizontally with their cursor!
  useLayoutEffect(() => {
    const el = scrollRef.current
    if (!el || zoomAnimRef.current.active) return

    const docId = activeDoc?.entry.id ?? null
    const docChanged = lastCenteredDocIdRef.current !== docId
    const layoutChanged = lastCenteredLayoutRef.current !== layoutMode
    lastCenteredDocIdRef.current = docId
    lastCenteredLayoutRef.current = layoutMode

    if (docChanged || layoutChanged || panningLock) {
      userPanOffsetXRef.current = 0
    }

    applyCenteredScrollLeft(el, panningLock ? 0 : userPanOffsetXRef.current)
  }, [activeDoc?.entry.id, applyCenteredScrollLeft, layoutMode, panningLock, verticalContentWidth, viewportSize.width])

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
      cancelPanMomentum()
      if (zoomAnimRef.current.rafId !== null) {
        cancelAnimationFrame(zoomAnimRef.current.rafId)
        zoomAnimRef.current.rafId = null
      }
      zoomAnimRef.current.active = false
    }
  }, [activeDoc?.entry.id, cancelPanMomentum])

  // Silky 120fps GPU-composited smooth zoom engine locked strictly in-place (zero left/right or up/down drift)
  const startSmoothZoom = useCallback(
    (nextTarget: number, mode: ZoomMode, _anchor?: ZoomAnchor) => {
      cancelPanMomentum()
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

        // Crisp critically-damped exponential easing: snappy response + silky deceleration (~155ms settle at any zoom)
        const alpha = 1 - Math.exp(-19 * dt)
        anim.currentZoom += (anim.targetZoom - anim.currentZoom) * alpha

        const settleThreshold = 0.0025 * Math.max(1, anim.targetZoom)
        const settled = Math.abs(anim.targetZoom - anim.currentZoom) < settleThreshold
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
    [cancelPanMomentum, setVisualZoom, setZoom]
  )

  // Trigger smooth GPU zoom whenever any toolbar button, shortcut, or wheel requests a zoom
  useEffect(() => {
    if (!zoomRequest) return
    startSmoothZoom(zoomRequest.target, zoomRequest.mode, zoomRequest.anchor)
  }, [zoomRequest, startSmoothZoom])

  // Native non-passive wheel listener:
  // 1) Ctrl+Wheel / Trackpad Pinch -> 120fps GPU-composited smooth zoom
  // 2) Mouse Wheel -> buttery critically-damped inertial smooth scroll (Lenis / Samsung Notes feel!)
  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) {
        cancelPanMomentum()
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
        return
      }

      // Cancel pan/jump animations on any manual wheel input
      if (panMomentumRafRef.current !== null) {
        cancelAnimationFrame(panMomentumRafRef.current)
        panMomentumRafRef.current = null
      }
      if (smoothScrollRafRef.current !== null) {
        cancelAnimationFrame(smoothScrollRafRef.current)
        smoothScrollRafRef.current = null
      }

      // Detect ONLY genuine discrete mouse-wheel notches (never hijack fast Windows trackpad swipes!)
      const absY = Math.abs(e.deltaY)
      const isDiscreteWheel =
        e.deltaMode !== 0 ||
        (e.deltaX === 0 &&
          absY >= 100 &&
          Number.isInteger(e.deltaY) &&
          (absY % 100 === 0 || absY % 120 === 0))

      if (!isDiscreteWheel) {
        // Precision trackpad already has native OS 1:1 momentum — don't double-smooth it!
        if (wheelSmoothRef.current.rafId !== null) {
          cancelAnimationFrame(wheelSmoothRef.current.rafId)
          wheelSmoothRef.current.rafId = null
        }
        wheelSmoothRef.current.active = false
        return
      }

      e.preventDefault()
      const store = useEditorStore.getState()
      const unitScale = e.deltaMode === 1 ? 38 : e.deltaMode === 2 ? el.clientHeight * 0.85 : 1.15
      let dx = e.deltaX * unitScale
      let dy = e.deltaY * unitScale
      if (e.shiftKey && dx === 0 && dy !== 0) {
        dx = dy
        dy = 0
      }
      if (store.panningLock) dx = 0

      const ws = wheelSmoothRef.current
      const maxTop = Math.max(0, el.scrollHeight - el.clientHeight)
      const maxLeft = Math.max(0, el.scrollWidth - el.clientWidth)

      if (!ws.active) {
        ws.active = true
        ws.currentTop = el.scrollTop
        ws.currentLeft = el.scrollLeft
        ws.targetTop = el.scrollTop
        ws.targetLeft = el.scrollLeft
        ws.lastTime = performance.now()
      }

      ws.targetTop = Math.max(0, Math.min(maxTop, ws.targetTop + dy))
      ws.targetLeft = Math.max(0, Math.min(maxLeft, ws.targetLeft + dx))

      const stepScroll = (now: number) => {
        const dt = Math.min(0.05, Math.max(0.001, (now - ws.lastTime) / 1000))
        ws.lastTime = now

        // Buttery critically-damped exponential ease-out (instant response + feather-soft glide)
        const alpha = 1 - Math.exp(-14 * dt)
        ws.currentTop += (ws.targetTop - ws.currentTop) * alpha
        ws.currentLeft += (ws.targetLeft - ws.currentLeft) * alpha

        const remY = Math.abs(ws.targetTop - ws.currentTop)
        const remX = Math.abs(ws.targetLeft - ws.currentLeft)

        if (remY < 0.5 && remX < 0.5) {
          if (Math.abs(el.scrollTop - ws.targetTop) >= 0.5) el.scrollTop = ws.targetTop
          if (!useEditorStore.getState().panningLock && Math.abs(el.scrollLeft - ws.targetLeft) >= 0.5) {
            el.scrollLeft = ws.targetLeft
            recordUserPanOffsetX(el)
          }
          ws.active = false
          ws.rafId = null
          return
        }

        if (remY >= 0.5) el.scrollTop = ws.currentTop
        if (!useEditorStore.getState().panningLock && remX >= 0.5) {
          el.scrollLeft = ws.currentLeft
          recordUserPanOffsetX(el)
        }
        ws.rafId = requestAnimationFrame(stepScroll)
      }

      if (ws.rafId === null) {
        ws.lastTime = performance.now()
        ws.rafId = requestAnimationFrame(stepScroll)
      }
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [activeDoc?.entry.id, cancelPanMomentum, recordUserPanOffsetX])

  // Restore exact pixel scroll position synchronously BEFORE first paint when switching between open notes
  useLayoutEffect(() => {
    const docId = activeDoc?.entry.id
    const el = scrollRef.current
    if (!docId || !el) return
    const saved = getDocScrollPosition(docId)
    if (saved) {
      el.scrollTop = saved.scrollTop
      userPanOffsetXRef.current = 0
      applyCenteredScrollLeft(el, 0)
      if (layoutMode === 'vertical') {
        virtualizer.measure()
      }
    }
    return () => {
      if (el) {
        saveDocScrollPosition(docId, el.scrollTop, el.scrollLeft)
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeDoc?.entry.id])

  const lastHandledScrollNonceRef = useRef<number | null>(null)

  // Handle programmatic Jump-to-Page requests (instant for doc load, silky interruptible ease-out glide for duplicate/insert!)
  useLayoutEffect(() => {
    if (!scrollToPageRequest) return
    if (lastHandledScrollNonceRef.current === scrollToPageRequest.nonce) return
    lastHandledScrollNonceRef.current = scrollToPageRequest.nonce
    if (layoutMode === 'vertical') {
      const el = scrollRef.current
      const targetOffset = pageOffsets[scrollToPageRequest.index]
      if (el && typeof targetOffset === 'number') {
        virtualizer.measure()
        const maxTop = Math.max(0, el.scrollHeight - el.clientHeight)
        const clampedTarget = Math.min(maxTop, Math.max(0, targetOffset))

        if (scrollToPageRequest.behavior === 'smooth') {
          cancelPanMomentum()
          const startTop = el.scrollTop
          const delta = clampedTarget - startTop
          if (Math.abs(delta) < 2) {
            el.scrollTop = clampedTarget
            return
          }
          // Silky quartic ease-out glide (380–540ms), immediately interruptible by user wheel/drag/zoom
          const duration = Math.min(540, Math.max(380, 320 + Math.abs(delta) * 0.14))
          const startTime = performance.now()
          const animateScroll = (now: number) => {
            const t = Math.min(1, (now - startTime) / duration)
            const eased = 1 - Math.pow(1 - t, 4)
            el.scrollTop = startTop + delta * eased
            if (t < 1) {
              smoothScrollRafRef.current = requestAnimationFrame(animateScroll)
            } else {
              smoothScrollRafRef.current = null
            }
          }
          smoothScrollRafRef.current = requestAnimationFrame(animateScroll)
        } else {
          cancelPanMomentum()
          el.scrollTop = clampedTarget
        }
      } else {
        virtualizer.scrollToIndex(scrollToPageRequest.index, { align: 'start' })
      }
    }
  }, [cancelPanMomentum, layoutMode, pageOffsets, scrollToPageRequest, virtualizer])

  const syncVisiblePageIndex = useCallback(() => {
    const el = scrollRef.current
    if (!el || layoutMode !== 'vertical') return
    if (zoomAnimRef.current.active || pendingCommitAnchorRef.current !== null || smoothScrollRafRef.current !== null) return
    const items = virtualizer.getVirtualItems()
    if (items.length === 0) return
    const viewMid = el.scrollTop + viewportSize.height * 0.35
    const activeItem = items.find((it) => it.start <= viewMid && it.end >= viewMid) ?? items[0]
    if (activeItem && useEditorStore.getState().currentPageIndex !== activeItem.index) {
      setCurrentPageIndex(activeItem.index)
    }
  }, [layoutMode, setCurrentPageIndex, viewportSize.height, virtualizer])

  // Track visible page index during vertical scroll & remember exact scroll position (rAF-throttled for 120fps)
  const handleScroll = useCallback(() => {
    const el = scrollRef.current
    if (el) {
      scrollState.notifyScroll(el.scrollTop)
      // If user dragged the horizontal scrollbar or swiped horizontally on trackpad (not our programmatic centering),
      // record their explicit center-relative horizontal pan offset
      if (
        !useEditorStore.getState().panningLock &&
        !zoomAnimRef.current.active &&
        performance.now() > programmaticScrollLeftUntilRef.current
      ) {
        recordUserPanOffsetX(el)
      }
    }

    if (scrollEventRafRef.current !== null) return
    scrollEventRafRef.current = requestAnimationFrame(() => {
      scrollEventRafRef.current = null
      const scrollEl = scrollRef.current
      if (scrollEl && activeDoc?.entry.id && !zoomAnimRef.current.active && pendingCommitAnchorRef.current === null) {
        saveDocScrollPosition(activeDoc.entry.id, scrollEl.scrollTop, scrollEl.scrollLeft)
      }
      if (layoutMode !== 'vertical') return
      const now = performance.now()
      // During rapid 300–2,000+ page flings, throttle currentPageIndex store updates to ~80ms
      // to avoid 100+ React re-renders/sec; scroll-idle listener syncs the exact final page immediately!
      if (scrollState.isFastScrolling() && now - lastPageIdxUpdateRef.current < 80) {
        return
      }
      lastPageIdxUpdateRef.current = now
      syncVisiblePageIndex()
    })
  }, [activeDoc?.entry.id, layoutMode, recordUserPanOffsetX, syncVisiblePageIndex])

  // On scroll settle: sync exact visible page index AND quietly prefetch adjacent PDF pages at low priority!
  useEffect(() => {
    return scrollState.onScrollIdle(() => {
      syncVisiblePageIndex()
      const state = useEditorStore.getState()
      const doc = state.activeDoc
      if (!doc?.pdfRelPath) return
      const docPages = doc.manifest.pages
      const curIdx = state.currentPageIndex
      for (const delta of [1, -1]) {
        const neighbor = docPages[curIdx + delta]
        if (neighbor && neighbor.kind === 'pdf' && typeof neighbor.pdfPageIndex === 'number') {
          const eff = getEffectivePageDimensions(neighbor)
          pdfCache.prefetchPageBitmap(
            doc.pdfRelPath,
            neighbor.pdfPageIndex,
            state.zoom * eff.scale,
            neighbor.rotation
          )
        }
      }
    })
  }, [syncVisiblePageIndex])

  useEffect(() => {
    return () => {
      scrollState.reset()
      if (scrollEventRafRef.current !== null) {
        cancelAnimationFrame(scrollEventRafRef.current)
        scrollEventRafRef.current = null
      }
    }
  }, [])

  // Keyboard navigation + Ctrl+Wheel Zoom + Space Panning
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        document.activeElement instanceof HTMLInputElement ||
        document.activeElement instanceof HTMLTextAreaElement ||
        (document.activeElement as HTMLElement | null)?.isContentEditable
      ) {
        return
      }
      if (e.code === 'Space') {
        e.preventDefault()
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

    const onWindowBlur = () => {
      setSpacePanning(false)
      panDragRef.current = null
    }

    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', onWindowBlur)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', onWindowBlur)
    }
  }, [currentPageIndex, jumpToPage, layoutMode, requestSmoothZoom, zoomBy])

  const handlePanPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    cancelPanMomentum()
    const wantsPan =
      e.button === 1 || (e.button === 0 && (spacePanning || activeTool === 'pan'))
    if (!wantsPan) return
    e.preventDefault()
    const el = scrollRef.current
    if (!el) return
    el.setPointerCapture(e.pointerId)
    const now = performance.now()
    panDragRef.current = {
      pointerId: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      scrollLeft: el.scrollLeft,
      scrollTop: el.scrollTop,
      lastX: e.clientX,
      lastY: e.clientY,
      lastTime: now,
      vx: 0,
      vy: 0
    }
  }

  const handlePanPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = panDragRef.current
    const el = scrollRef.current
    if (!drag || drag.pointerId !== e.pointerId || !el) return
    const now = performance.now()
    const dt = Math.max(0.001, (now - drag.lastTime) / 1000)
    const instVx = -(e.clientX - drag.lastX) / dt
    const instVy = -(e.clientY - drag.lastY) / dt
    // Low-pass filter velocity for silky, jitter-free inertial release
    drag.vx = drag.vx * 0.45 + instVx * 0.55
    drag.vy = drag.vy * 0.45 + instVy * 0.55
    drag.lastX = e.clientX
    drag.lastY = e.clientY
    drag.lastTime = now

    if (!panningLock) {
      el.scrollLeft = drag.scrollLeft - (e.clientX - drag.x)
      recordUserPanOffsetX(el)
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

    // Smooth inertial momentum glide if released while moving (skipped if user paused before lifting)
    const el = scrollRef.current
    const staleMs = performance.now() - drag.lastTime
    if (!el || staleMs > 60) return
    let vx = panningLock ? 0 : drag.vx
    let vy = drag.vy
    if (Math.hypot(vx, vy) < 45) return

    let lastTime = performance.now()
    const glide = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000))
      lastTime = now
      const decay = Math.exp(-10.5 * dt)
      vx *= decay
      vy *= decay
      if (!panningLock && Math.abs(vx) > 0.5) {
        el.scrollLeft += vx * dt
        recordUserPanOffsetX(el)
      }
      if (Math.abs(vy) > 0.5) {
        el.scrollTop += vy * dt
      }
      if (Math.hypot(vx, vy) > 10) {
        panMomentumRafRef.current = requestAnimationFrame(glide)
      } else {
        panMomentumRafRef.current = null
      }
    }
    panMomentumRafRef.current = requestAnimationFrame(glide)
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
          initial={{ opacity: 0, y: 5 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.18, ease: EASE_OUT_EXPO }}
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
              const rowY = (pageOffsets[vRow.index] ?? vRow.start) + topClearance
              return (
                <div
                  key={page.id}
                  style={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    width: '100%',
                    transform: `translateY(${rowY}px)`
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
                  />
                </div>
              )
            })}
          </div>
        ) : (
          /* Single-Page Flip & Two-Page Book Spread */
          <div
            className={`flex min-h-full w-fit min-w-full items-center justify-center px-8 ${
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
