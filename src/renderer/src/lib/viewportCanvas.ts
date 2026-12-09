import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'

export interface PageTileRect {
  /** Left offset in page-local CSS pixels (0 .. pageWidth) */
  x: number
  /** Top offset in page-local CSS pixels (0 .. pageHeight) */
  y: number
  /** Width in CSS pixels */
  width: number
  /** Height in CSS pixels */
  height: number
  /** Effective device pixel ratio for this tile's backing buffer */
  dpr: number
  /** Backing canvas width in physical pixels */
  backingWidth: number
  /** Backing canvas height in physical pixels */
  backingHeight: number
  /** True when the tile covers only a viewport-clipped region of the page */
  isClipped: boolean
}

export interface RectLike {
  left: number
  top: number
  right: number
  bottom: number
  width: number
  height: number
}

export interface ComputePageTileOptions {
  /** Max physical edge (px) before switching from full-page canvas to viewport-clipped tile */
  fullPageMaxEdge?: number
  /** Max physical edge (px) for a viewport-clipped tile (safety cap for huge 4K/ultrawide screens) */
  tileMaxEdge?: number
  /** Extra CSS px rendered around the visible viewport so small pans are instant */
  overscanPx?: number
  /** Minimum CSS px remaining before shifting an existing clipped tile */
  hysteresisPx?: number
  /** Minimum supersampling DPR for crisp vector ink & text */
  minDpr?: number
  /** Maximum native DPR to honor */
  maxDpr?: number
  /** Whether the target container is currently mounted/active (defaults to true) */
  enabled?: boolean
  /** Optional scroll-idle settle delay (ms) before shifting a clipped tile — prevents mid-scroll 4K re-renders */
  scrollDebounceMs?: number
}

const DEFAULT_FULL_PAGE_MAX_EDGE = 2560
const DEFAULT_TILE_MAX_EDGE = 4096
const DEFAULT_OVERSCAN_PX = 220
const DEFAULT_HYSTERESIS_PX = 48

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v))
}

export function getDesiredDpr(minDpr = 1.75, maxDpr = 3): number {
  const native = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1
  return Math.max(minDpr, Math.min(native, maxDpr))
}

/**
 * Computes a full-page or viewport-clipped HiDPI tile rect for a page surface.
 *
 * At normal zoom levels where the entire page fits inside `fullPageMaxEdge` physical pixels,
 * returns the full page at full `desiredDpr`.
 * At deep zoom levels (200%–500%+), clips the backing canvas to the visible viewport plus
 * `overscanPx` so the backing buffer stays bounded in memory while keeping 100% native HiDPI
 * sharpness (zero pixelation or blur at any zoom level).
 */
export function computePageTileRect(
  pageWidth: number,
  pageHeight: number,
  pageRect: RectLike | null,
  viewportRect: RectLike | null,
  prevTile: PageTileRect | null,
  options?: ComputePageTileOptions
): PageTileRect {
  const safePageW = Math.max(1, Math.round(pageWidth))
  const safePageH = Math.max(1, Math.round(pageHeight))
  const fullPageMaxEdge = options?.fullPageMaxEdge ?? DEFAULT_FULL_PAGE_MAX_EDGE
  const tileMaxEdge = options?.tileMaxEdge ?? DEFAULT_TILE_MAX_EDGE
  const overscanPx = options?.overscanPx ?? DEFAULT_OVERSCAN_PX
  const hysteresisPx = options?.hysteresisPx ?? DEFAULT_HYSTERESIS_PX
  const desiredDpr = getDesiredDpr(options?.minDpr ?? 1.75, options?.maxDpr ?? 3)

  // Fast path: full page fits inside our HiDPI pixel budget — no clipping needed!
  if (Math.max(safePageW, safePageH) * desiredDpr <= fullPageMaxEdge) {
    return {
      x: 0,
      y: 0,
      width: safePageW,
      height: safePageH,
      dpr: desiredDpr,
      backingWidth: Math.max(1, Math.round(safePageW * desiredDpr)),
      backingHeight: Math.max(1, Math.round(safePageH * desiredDpr)),
      isClipped: false
    }
  }

  // Fallback if DOM rects aren't measured yet: render top-left viewport-sized region at full DPR
  if (!pageRect || !viewportRect || pageRect.width <= 0 || pageRect.height <= 0) {
    const fallbackW = Math.min(safePageW, 1440)
    const fallbackH = Math.min(safePageH, 1080)
    const maxEdge = Math.max(fallbackW * desiredDpr, fallbackH * desiredDpr)
    const dpr = maxEdge > tileMaxEdge ? desiredDpr * (tileMaxEdge / maxEdge) : desiredDpr
    return {
      x: 0,
      y: 0,
      width: fallbackW,
      height: fallbackH,
      dpr,
      backingWidth: Math.max(1, Math.round(fallbackW * dpr)),
      backingHeight: Math.max(1, Math.round(fallbackH * dpr)),
      isClipped: fallbackW < safePageW || fallbackH < safePageH
    }
  }

  // Map viewport bounds into page-local CSS pixels (robust even if ancestor has temporary scale transform)
  const scaleX = safePageW / Math.max(1, pageRect.width)
  const scaleY = safePageH / Math.max(1, pageRect.height)
  const visLeft = clamp((viewportRect.left - pageRect.left) * scaleX, 0, safePageW)
  const visTop = clamp((viewportRect.top - pageRect.top) * scaleY, 0, safePageH)
  const visRight = clamp((viewportRect.right - pageRect.left) * scaleX, 0, safePageW)
  const visBottom = clamp((viewportRect.bottom - pageRect.top) * scaleY, 0, safePageH)

  // Page is completely outside the viewport: keep existing valid tile or a tiny anchored fallback
  if (visRight <= visLeft || visBottom <= visTop) {
    if (
      prevTile &&
      prevTile.x >= 0 &&
      prevTile.y >= 0 &&
      prevTile.x + prevTile.width <= safePageW &&
      prevTile.y + prevTile.height <= safePageH
    ) {
      return prevTile
    }
    const stubW = Math.min(safePageW, 256)
    const stubH = Math.min(safePageH, 256)
    return {
      x: 0,
      y: 0,
      width: stubW,
      height: stubH,
      dpr: desiredDpr,
      backingWidth: Math.max(1, Math.round(stubW * desiredDpr)),
      backingHeight: Math.max(1, Math.round(stubH * desiredDpr)),
      isClipped: stubW < safePageW || stubH < safePageH
    }
  }

  // Hysteresis: if the previous clipped tile still comfortably covers the visible rect, keep it!
  if (
    prevTile &&
    prevTile.isClipped &&
    prevTile.x >= 0 &&
    prevTile.y >= 0 &&
    prevTile.x + prevTile.width <= safePageW &&
    prevTile.y + prevTile.height <= safePageH &&
    Math.abs(prevTile.dpr - desiredDpr) < 0.05
  ) {
    const okLeft = prevTile.x === 0 || visLeft >= prevTile.x + hysteresisPx
    const okTop = prevTile.y === 0 || visTop >= prevTile.y + hysteresisPx
    const okRight =
      prevTile.x + prevTile.width >= safePageW ||
      visRight <= prevTile.x + prevTile.width - hysteresisPx
    const okBottom =
      prevTile.y + prevTile.height >= safePageH ||
      visBottom <= prevTile.y + prevTile.height - hysteresisPx

    if (okLeft && okTop && okRight && okBottom) {
      return prevTile
    }
  }

  const x = Math.max(0, Math.floor(visLeft - overscanPx))
  const y = Math.max(0, Math.floor(visTop - overscanPx))
  const right = Math.min(safePageW, Math.ceil(visRight + overscanPx))
  const bottom = Math.min(safePageH, Math.ceil(visBottom + overscanPx))
  const width = Math.max(1, right - x)
  const height = Math.max(1, bottom - y)

  const maxEdge = Math.max(width * desiredDpr, height * desiredDpr)
  const dpr = maxEdge > tileMaxEdge ? desiredDpr * (tileMaxEdge / maxEdge) : desiredDpr

  return {
    x,
    y,
    width,
    height,
    dpr,
    backingWidth: Math.max(1, Math.round(width * dpr)),
    backingHeight: Math.max(1, Math.round(height * dpr)),
    isClipped: x > 0 || y > 0 || width < safePageW || height < safePageH
  }
}

export function tilesEqual(a: PageTileRect, b: PageTileRect): boolean {
  return (
    a.x === b.x &&
    a.y === b.y &&
    a.width === b.width &&
    a.height === b.height &&
    a.backingWidth === b.backingWidth &&
    a.backingHeight === b.backingHeight &&
    a.isClipped === b.isClipped
  )
}

/**
 * Tracks the visible viewport-clipped HiDPI tile rect for a page container.
 * Automatically stays in full-page mode at normal zoom (zero scroll work) and
 * switches seamlessly to a crisp viewport-clipped HiDPI tile at deep zoom.
 */
export function usePageTileRect(
  containerRef: RefObject<HTMLElement | null>,
  pageWidth: number,
  pageHeight: number,
  options?: ComputePageTileOptions
): PageTileRect {
  const fullPageMaxEdge = options?.fullPageMaxEdge ?? DEFAULT_FULL_PAGE_MAX_EDGE
  const tileMaxEdge = options?.tileMaxEdge ?? DEFAULT_TILE_MAX_EDGE
  const overscanPx = options?.overscanPx ?? DEFAULT_OVERSCAN_PX
  const hysteresisPx = options?.hysteresisPx ?? DEFAULT_HYSTERESIS_PX
  const minDpr = options?.minDpr ?? 1.75
  const maxDpr = options?.maxDpr ?? 3
  const enabled = options?.enabled ?? true
  const scrollDebounceMs = options?.scrollDebounceMs ?? 0

  const [tile, setTile] = useState<PageTileRect>(() =>
    computePageTileRect(pageWidth, pageHeight, null, null, null, {
      fullPageMaxEdge,
      tileMaxEdge,
      overscanPx,
      hysteresisPx,
      minDpr,
      maxDpr
    })
  )

  const tileRef = useRef(tile)
  tileRef.current = tile

  const lastPageSizeRef = useRef<{ w: number; h: number }>({ w: pageWidth, h: pageHeight })

  const updateTile = useRef<(forceReset?: boolean) => void>(() => {})
  updateTile.current = (forceReset = false) => {
    const el = containerRef.current
    const scrollEl = el?.closest<HTMLElement>('[data-doc-scroll="true"]') ?? null
    const pageRect = el ? el.getBoundingClientRect() : null
    const vpRect = scrollEl
      ? scrollEl.getBoundingClientRect()
      : typeof window !== 'undefined'
        ? {
            left: 0,
            top: 0,
            right: window.innerWidth,
            bottom: window.innerHeight,
            width: window.innerWidth,
            height: window.innerHeight
          }
        : null

    const next = computePageTileRect(
      pageWidth,
      pageHeight,
      pageRect,
      vpRect,
      forceReset ? null : tileRef.current,
      {
        fullPageMaxEdge,
        tileMaxEdge,
        overscanPx,
        hysteresisPx,
        minDpr,
        maxDpr
      }
    )

    if (!tilesEqual(tileRef.current, next)) {
      tileRef.current = next
      setTile(next)
    }
  }

  // Recompute synchronously on page dimension changes + verify on next frame (after parent scroll restore)
  useLayoutEffect(() => {
    if (!enabled) return
    const sizeChanged =
      lastPageSizeRef.current.w !== pageWidth || lastPageSizeRef.current.h !== pageHeight
    lastPageSizeRef.current = { w: pageWidth, h: pageHeight }
    updateTile.current(sizeChanged)
    const rafId = requestAnimationFrame(() => updateTile.current(sizeChanged))
    return () => cancelAnimationFrame(rafId)
  }, [enabled, pageWidth, pageHeight, fullPageMaxEdge, tileMaxEdge, overscanPx, hysteresisPx, minDpr, maxDpr])

  // Subscribe to scroll & resize ONLY when the page exceeds the full-page HiDPI budget
  const needsClipping =
    enabled && Math.max(pageWidth, pageHeight) * getDesiredDpr(minDpr, maxDpr) > fullPageMaxEdge

  useEffect(() => {
    if (!needsClipping) return
    const el = containerRef.current
    const scrollEl = el?.closest<HTMLElement>('[data-doc-scroll="true"]') ?? null
    if (!scrollEl) return

    let rafId: number | null = null
    let debounceTimer: number | null = null

    const runUpdate = () => {
      if (rafId !== null) return
      rafId = requestAnimationFrame(() => {
        rafId = null
        updateTile.current(false)
      })
    }

    const scheduleUpdate = () => {
      if (scrollDebounceMs > 0) {
        if (debounceTimer !== null) window.clearTimeout(debounceTimer)
        debounceTimer = window.setTimeout(() => {
          debounceTimer = null
          runUpdate()
        }, scrollDebounceMs)
        return
      }
      runUpdate()
    }

    scrollEl.addEventListener('scroll', scheduleUpdate, { passive: true })
    const ro = new ResizeObserver(runUpdate)
    ro.observe(scrollEl)

    return () => {
      scrollEl.removeEventListener('scroll', scheduleUpdate)
      ro.disconnect()
      if (rafId !== null) cancelAnimationFrame(rafId)
      if (debounceTimer !== null) window.clearTimeout(debounceTimer)
    }
  }, [containerRef, enabled, needsClipping, scrollDebounceMs])

  return tile
}
