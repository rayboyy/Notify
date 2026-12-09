import { describe, expect, it } from 'vitest'
import {
  computePointsBBox,
  doesCircleHitStroke,
  recognizeHeldShape,
  splitStrokeByEraser
} from '../../src/shared/geometry'
import {
  isPointInPolygon,
  snapPointToProtractor,
  snapPointToRuler
} from '../../src/renderer/src/lib/shapeEngine'
import type { InkPoint, Stroke } from '../../src/shared/schemas'

describe('Phase 5 Vector Geometry, Partial Split-Eraser & Hold-to-Shape', () => {
  const horizontalLinePoints: InkPoint[] = Array.from({ length: 21 }, (_, i) => [
    10 + i * 10,
    100,
    0.5
  ])

  const sampleStroke: Stroke = {
    id: 'st_line',
    tool: 'fountain',
    color: '#ef4444',
    size: 4,
    opacity: 1,
    thinning: 0.6,
    smoothing: 0.5,
    streamline: 0.5,
    dash: 'solid',
    blendMode: 'source-over',
    points: horizontalLinePoints,
    bbox: computePointsBBox(horizontalLinePoints, 4),
    zIndex: 0
  }

  it('hits strokes accurately inside radius and misses outside bbox', () => {
    expect(doesCircleHitStroke(110, 102, 8, sampleStroke)).toBe(true)
    expect(doesCircleHitStroke(110, 150, 8, sampleStroke)).toBe(false)
  })

  it('splits a stroke cleanly into two independent vector segments when partially erased in the middle', () => {
    const res = splitStrokeByEraser(sampleStroke, 110, 100, 15)
    expect(res.hit).toBe(true)
    expect(res.replacement).toHaveLength(2)
    expect(res.replacement[0].points.length).toBeGreaterThanOrEqual(2)
    expect(res.replacement[1].points.length).toBeGreaterThanOrEqual(2)
    expect(res.replacement[0].id).not.toBe(res.replacement[1].id)
  })

  it('recognizes a rough hand-drawn straight line via Hold-to-Shape', () => {
    const wobblyLine: InkPoint[] = Array.from({ length: 20 }, (_, i) => [
      20 + i * 12,
      80 + Math.sin(i) * 2.5,
      0.5
    ])
    const snapped = recognizeHeldShape(wobblyLine)
    expect(snapped?.kind).toBe('line')
    expect(snapped?.points.length).toBeGreaterThan(2)
  })

  it('recognizes a rough hand-drawn circle via Hold-to-Shape', () => {
    const roughCircle: InkPoint[] = Array.from({ length: 36 }, (_, i) => {
      const a = (i / 35) * Math.PI * 2
      const jitter = (i % 3) * 1.5
      return [200 + Math.cos(a) * (60 + jitter), 200 + Math.sin(a) * (60 - jitter), 0.5]
    })
    const snapped = recognizeHeldShape(roughCircle)
    expect(snapped?.kind).toBe('ellipse')
    expect(snapped?.points.length).toBeGreaterThan(20)
  })

  it('recognizes a rough hand-drawn rectangle and triangle with sharp closed corners', () => {
    const roughRect: InkPoint[] = [
      ...Array.from({ length: 10 }, (_, i): InkPoint => [100 + i * 10, 100 + (i % 2), 0.5]),
      ...Array.from({ length: 10 }, (_, i): InkPoint => [200 + (i % 2), 100 + i * 10, 0.5]),
      ...Array.from({ length: 10 }, (_, i): InkPoint => [200 - i * 10, 200 - (i % 2), 0.5]),
      ...Array.from({ length: 10 }, (_, i): InkPoint => [100 - (i % 2), 200 - i * 10, 0.5])
    ]
    const rectSnapped = recognizeHeldShape(roughRect)
    expect(rectSnapped?.kind).toBe('rect')
    // Start and end points match cleanly with zero closing gap
    expect(rectSnapped?.points[0][0]).toBe(rectSnapped?.points[rectSnapped.points.length - 1][0])
    expect(rectSnapped?.points[0][1]).toBe(rectSnapped?.points[rectSnapped.points.length - 1][1])

    const roughTri: InkPoint[] = [
      ...Array.from({ length: 10 }, (_, i): InkPoint => [150 + i * 6, 80 + i * 11, 0.5]),
      ...Array.from({ length: 10 }, (_, i): InkPoint => [210 - i * 12, 190, 0.5]),
      ...Array.from({ length: 10 }, (_, i): InkPoint => [90 + i * 6, 190 - i * 11, 0.5])
    ]
    const triSnapped = recognizeHeldShape(roughTri)
    expect(triSnapped?.kind).toBe('triangle')
    expect(triSnapped?.points[0][0]).toBe(triSnapped?.points[triSnapped.points.length - 1][0])
    expect(triSnapped?.points[0][1]).toBe(triSnapped?.points[triSnapped.points.length - 1][1])
  })

  it('magnetically snaps pen points onto Ruler edges and Protractor circular rim', () => {
    const ruler = { visible: true, x: 300, y: 200, angleDeg: 0, length: 400, thickness: 50 }
    // Top edge of horizontal ruler is y = 175
    const nearTop = snapPointToRuler([250, 169, 0.5], ruler, 16)
    expect(nearTop.snapped).toBe(true)
    expect(Math.round(nearTop.point[1])).toBe(175)

    const protractor = { visible: true, x: 300, y: 300, radius: 100, angleDeg: 0, fullCircle: false }
    // Point directly above center near rim (300, 195) should snap to radius 100 -> y = 200
    const nearRim = snapPointToProtractor([300, 195, 0.5], protractor, 16)
    expect(nearRim.snapped).toBe(true)
    expect(Math.round(nearRim.point[1])).toBe(200)
    expect(nearRim.angleDeg).toBeCloseTo(90, 0)

    expect(
      isPointInPolygon(50, 50, [
        [0, 0],
        [100, 0],
        [100, 100],
        [0, 100]
      ])
    ).toBe(true)
  })
})
