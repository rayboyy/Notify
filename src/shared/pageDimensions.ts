import type { PageRef } from './schemas'

export const MIN_LOGICAL_PAGE_WIDTH = 360
export const MAX_LOGICAL_PAGE_WIDTH = 960
export const MAX_LOGICAL_PAGE_HEIGHT = 1100

export interface EffectivePageDimensions {
  width: number
  height: number
  /** Scale factor from raw PDF/page points (after rotation) to normalized logical points */
  scale: number
}

/**
 * Normalizes extreme PDF page dimensions (both tiny index cards <360pt and
 * oversized 1080p/4K/5K/8K slide or high-DPI scan PDFs >960x1100pt) into a
 * comfortable logical coordinate space while leaving standard A4, Letter,
 * Legal, and 16:9 slide pages completely untouched (scale === 1).
 *
 * This guarantees:
 * 1. Fit Width, Fit Page, and 25%–500% zoom always fit the viewport cleanly.
 * 2. Pen, highlighter, eraser, shapes, text boxes, and cursors feel consistent
 *    and properly sized on every PDF regardless of its internal MediaBox size.
 */
export function getEffectivePageDimensions(
  page: Pick<PageRef, 'width' | 'height' | 'rotation'>
): EffectivePageDimensions {
  const rotated = page.rotation === 90 || page.rotation === 270
  const rawW = Math.max(1, rotated ? page.height : page.width)
  const rawH = Math.max(1, rotated ? page.width : page.height)

  if (rawW > MAX_LOGICAL_PAGE_WIDTH || rawH > MAX_LOGICAL_PAGE_HEIGHT) {
    const scale = Math.min(MAX_LOGICAL_PAGE_WIDTH / rawW, MAX_LOGICAL_PAGE_HEIGHT / rawH)
    return {
      width: Math.max(1, Math.round(rawW * scale)),
      height: Math.max(1, Math.round(rawH * scale)),
      scale
    }
  }

  if (rawW < MIN_LOGICAL_PAGE_WIDTH) {
    const scale = MIN_LOGICAL_PAGE_WIDTH / rawW
    return {
      width: Math.round(rawW * scale),
      height: Math.max(1, Math.round(rawH * scale)),
      scale
    }
  }

  return { width: rawW, height: rawH, scale: 1 }
}
