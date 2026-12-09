import { describe, expect, it } from 'vitest'
import { computePageTileRect, tilesEqual } from '../../src/renderer/src/lib/viewportCanvas'

describe('computePageTileRect (deep-zoom HiDPI viewport clipping)', () => {
  it('returns an unclipped full-page HiDPI tile at normal zoom (100%)', () => {
    const tile = computePageTileRect(
      595,
      842,
      { left: 200, top: 60, right: 795, bottom: 902, width: 595, height: 842 },
      { left: 0, top: 0, right: 1280, bottom: 800, width: 1280, height: 800 },
      null
    )

    expect(tile.isClipped).toBe(false)
    expect(tile.x).toBe(0)
    expect(tile.y).toBe(0)
    expect(tile.width).toBe(595)
    expect(tile.height).toBe(842)
    expect(tile.dpr).toBeGreaterThanOrEqual(1.75)
    expect(tile.backingWidth).toBe(Math.round(595 * tile.dpr))
    expect(tile.backingHeight).toBe(Math.round(842 * tile.dpr))
  })

  it('clips to the visible viewport at 500% zoom while preserving full native HiDPI resolution', () => {
    // A4 page at 500% zoom: 2975 x 4210 CSS px, scrolled to the middle of the page
    const pageW = 2975
    const pageH = 4210
    const pageRect = {
      left: -800,
      top: -1500,
      right: -800 + pageW,
      bottom: -1500 + pageH,
      width: pageW,
      height: pageH
    }
    const vpRect = { left: 0, top: 0, right: 1280, bottom: 720, width: 1280, height: 720 }

    const tile = computePageTileRect(pageW, pageH, pageRect, vpRect, null, {
      fullPageMaxEdge: 2560,
      tileMaxEdge: 4096,
      overscanPx: 200,
      hysteresisPx: 48,
      minDpr: 1.75
    })

    expect(tile.isClipped).toBe(true)
    // Visible region is x:[800..2080], y:[1500..2220]; with 200px overscan -> x:[600..2280], y:[1300..2420]
    expect(tile.x).toBe(600)
    expect(tile.y).toBe(1300)
    expect(tile.width).toBe(1680)
    expect(tile.height).toBe(1120)
    // DPR must stay crisp (>= 1.75), NEVER crushed below 1.0!
    expect(tile.dpr).toBeGreaterThanOrEqual(1.75)
    expect(Math.max(tile.backingWidth, tile.backingHeight)).toBeLessThanOrEqual(4096)
  })

  it('reuses the existing clipped tile during small pans within hysteresis and shifts on larger pans', () => {
    const pageW = 2975
    const pageH = 4210
    const vpRect = { left: 0, top: 0, right: 1200, bottom: 700, width: 1200, height: 700 }
    const opts = { fullPageMaxEdge: 2560, tileMaxEdge: 4096, overscanPx: 220, hysteresisPx: 48 }

    const initial = computePageTileRect(
      pageW,
      pageH,
      { left: -600, top: -1000, right: -600 + pageW, bottom: -1000 + pageH, width: pageW, height: pageH },
      vpRect,
      null,
      opts
    )

    // Pan by 60px (well inside 220px overscan - 48px hysteresis = 172px slack)
    const afterSmallPan = computePageTileRect(
      pageW,
      pageH,
      { left: -660, top: -1060, right: -660 + pageW, bottom: -1060 + pageH, width: pageW, height: pageH },
      vpRect,
      initial,
      opts
    )
    expect(tilesEqual(initial, afterSmallPan)).toBe(true)

    // Pan by 260px (exceeds overscan slack -> must shift tile)
    const afterLargePan = computePageTileRect(
      pageW,
      pageH,
      { left: -860, top: -1260, right: -860 + pageW, bottom: -1260 + pageH, width: pageW, height: pageH },
      vpRect,
      initial,
      opts
    )
    expect(tilesEqual(initial, afterLargePan)).toBe(false)
    expect(afterLargePan.x).toBe(640)
    expect(afterLargePan.y).toBe(1040)
  })

  it('clamps clipped tiles cleanly to page boundaries', () => {
    const pageW = 2975
    const pageH = 4210
    const vpRect = { left: 0, top: 0, right: 1200, bottom: 700, width: 1200, height: 700 }

    const topLeftTile = computePageTileRect(
      pageW,
      pageH,
      { left: 50, top: 40, right: 50 + pageW, bottom: 40 + pageH, width: pageW, height: pageH },
      vpRect,
      null
    )
    expect(topLeftTile.x).toBe(0)
    expect(topLeftTile.y).toBe(0)

    const bottomRightTile = computePageTileRect(
      pageW,
      pageH,
      { left: -(pageW - 800), top: -(pageH - 500), right: 800, bottom: 500, width: pageW, height: pageH },
      vpRect,
      null
    )
    expect(bottomRightTile.x + bottomRightTile.width).toBe(pageW)
    expect(bottomRightTile.y + bottomRightTile.height).toBe(pageH)
  })
})
