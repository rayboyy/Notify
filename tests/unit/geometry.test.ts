import { describe, expect, it } from 'vitest'
import {
  computePointsBBox,
  doesCircleHitStroke,
  recognizeHeldShape,
  splitStrokeByEraser
} from '../../src/shared/geometry'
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
})
