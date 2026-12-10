import { describe, expect, it } from 'vitest'
import {
  getEffectivePageDimensions,
  MAX_LOGICAL_PAGE_HEIGHT,
  MAX_LOGICAL_PAGE_WIDTH
} from '../../src/shared/pageDimensions'

describe('Page Dimension Normalization', () => {
  it('leaves standard A4, Letter, Legal, and 16:9 slide pages untouched', () => {
    expect(getEffectivePageDimensions({ width: 595, height: 842, rotation: 0 })).toEqual({
      width: 595,
      height: 842,
      scale: 1
    })
    expect(getEffectivePageDimensions({ width: 612, height: 792, rotation: 0 })).toEqual({
      width: 612,
      height: 792,
      scale: 1
    })
    expect(getEffectivePageDimensions({ width: 612, height: 1008, rotation: 0 })).toEqual({
      width: 612,
      height: 1008,
      scale: 1
    })
    expect(getEffectivePageDimensions({ width: 960, height: 540, rotation: 0 })).toEqual({
      width: 960,
      height: 540,
      scale: 1
    })
  })

  it('normalizes oversized 1080p, 4K, and 5K+ slide PDFs down to standard 960x540 space', () => {
    const fhd = getEffectivePageDimensions({ width: 1920, height: 1080, rotation: 0 })
    expect(fhd.width).toBe(960)
    expect(fhd.height).toBe(540)
    expect(fhd.scale).toBeCloseTo(0.5, 4)

    const uhd = getEffectivePageDimensions({ width: 3840, height: 2160, rotation: 0 })
    expect(uhd.width).toBe(960)
    expect(uhd.height).toBe(540)
    expect(uhd.scale).toBeCloseTo(0.25, 4)

    const hugeSlide = getEffectivePageDimensions({ width: 5400, height: 3038, rotation: 0 })
    expect(hugeSlide.width).toBe(960)
    expect(hugeSlide.height).toBe(540)
    expect(hugeSlide.scale).toBeCloseTo(960 / 5400, 4)
  })

  it('normalizes high-DPI portrait scans while preserving exact aspect ratio', () => {
    const scan = getEffectivePageDimensions({ width: 2480, height: 3508, rotation: 0 })
    expect(scan.width).toBeLessThanOrEqual(MAX_LOGICAL_PAGE_WIDTH)
    expect(scan.height).toBeLessThanOrEqual(MAX_LOGICAL_PAGE_HEIGHT)
    expect(scan.width / scan.height).toBeCloseTo(2480 / 3508, 2)
  })

  it('handles 90/270 degree rotation on oversized pages', () => {
    const rot = getEffectivePageDimensions({ width: 3840, height: 2160, rotation: 90 })
    expect(rot.width).toBeLessThanOrEqual(MAX_LOGICAL_PAGE_WIDTH)
    expect(rot.height).toBeLessThanOrEqual(MAX_LOGICAL_PAGE_HEIGHT)
    expect(rot.height).toBeGreaterThan(rot.width)
  })

  it('scales up tiny index-card pages to at least 360pt wide', () => {
    const tiny = getEffectivePageDimensions({ width: 200, height: 400, rotation: 0 })
    expect(tiny.width).toBe(360)
    expect(tiny.height).toBe(720)
    expect(tiny.scale).toBeCloseTo(1.8, 4)
  })
})
