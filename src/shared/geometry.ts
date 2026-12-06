import type { InkPoint, Stroke } from './schemas'

export function computePointsBBox(
  points: InkPoint[],
  pad = 0
): [number, number, number, number] {
  if (points.length === 0) return [0, 0, 0, 0]
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const [x, y] of points) {
    if (x < minX) minX = x
    if (y < minY) minY = y
    if (x > maxX) maxX = x
    if (y > maxY) maxY = y
  }
  return [minX - pad, minY - pad, maxX + pad, maxY + pad]
}

export function quantizePoints(points: InkPoint[]): InkPoint[] {
  return points.map(([x, y, p]) => [
    Math.round(x * 100) / 100,
    Math.round(y * 100) / 100,
    Math.round(p * 100) / 100
  ])
}

export function pointToSegmentDistance(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number
): number {
  const dx = x2 - x1
  const dy = y2 - y1
  const lenSq = dx * dx + dy * dy
  if (lenSq === 0) return Math.hypot(px - x1, py - y1)
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq))
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy))
}

export function doesCircleHitStroke(
  cx: number,
  cy: number,
  radius: number,
  stroke: Stroke
): boolean {
  const [minX, minY, maxX, maxY] = stroke.bbox
  const hitR = radius + stroke.size * 0.25
  if (cx + hitR < minX || cx - hitR > maxX || cy + hitR < minY || cy - hitR > maxY) {
    return false
  }
  const pts = stroke.points
  if (pts.length === 0) return false
  if (pts.length === 1) {
    return Math.hypot(cx - pts[0][0], cy - pts[0][1]) <= hitR
  }
  for (let i = 0; i < pts.length - 1; i++) {
    const d = pointToSegmentDistance(cx, cy, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1])
    if (d <= hitR) return true
  }
  return false
}

/**
 * Exact quadratic intersection of line segment P0->P1 with circle (cx, cy, r).
 * Returns parameter intervals [tEnter, tExit] in [0, 1] that lie INSIDE the circle,
 * or null if the segment stays completely outside the circle.
 */
function segmentCircleInsideInterval(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  cx: number,
  cy: number,
  r: number
): [number, number] | null {
  const dx = x1 - x0
  const dy = y1 - y0
  const fx = x0 - cx
  const fy = y0 - cy
  const a = dx * dx + dy * dy
  if (a < 1e-8) {
    return fx * fx + fy * fy <= r * r ? [0, 1] : null
  }
  const b = 2 * (fx * dx + fy * dy)
  const c = fx * fx + fy * fy - r * r
  const disc = b * b - 4 * a * c
  if (disc <= 0) return null
  const sqrtD = Math.sqrt(disc)
  const t1 = (-b - sqrtD) / (2 * a)
  const t2 = (-b + sqrtD) / (2 * a)
  if (t2 <= 0 || t1 >= 1) return null
  return [Math.max(0, t1), Math.min(1, t2)]
}

function lerpPoint(a: InkPoint, b: InkPoint, t: number): InkPoint {
  return [
    Math.round((a[0] + (b[0] - a[0]) * t) * 100) / 100,
    Math.round((a[1] + (b[1] - a[1]) * t) * 100) / 100,
    Math.round((a[2] + (b[2] - a[2]) * t) * 100) / 100
  ]
}

/**
 * Precision vector partial split eraser (Notetaker / GoodNotes grade):
 * Computes exact geometric circle-segment cut intersections at the exact visual eraser rim,
 * so ink NEVER gets erased before touching, NEVER shakes, and NEVER shrinks from both sides.
 */
export function splitStrokeByEraser(
  stroke: Stroke,
  cx: number,
  cy: number,
  radius: number
): { hit: boolean; replacement: Stroke[] } {
  const [minX, minY, maxX, maxY] = stroke.bbox
  const hitR = Math.max(1, radius)
  if (cx + hitR < minX || cx - hitR > maxX || cy + hitR < minY || cy - hitR > maxY) {
    return { hit: false, replacement: [stroke] }
  }

  const pts = stroke.points
  if (pts.length === 0) return { hit: false, replacement: [] }

  // Single-dot stroke
  if (pts.length === 1) {
    if (Math.hypot(pts[0][0] - cx, pts[0][1] - cy) <= hitR + stroke.size * 0.25) {
      return { hit: true, replacement: [] }
    }
    return { hit: false, replacement: [stroke] }
  }

  const segments: InkPoint[][] = []
  let current: InkPoint[] = []
  let didCut = false

  const pushUnique = (arr: InkPoint[], pt: InkPoint) => {
    const last = arr[arr.length - 1]
    if (!last || Math.hypot(pt[0] - last[0], pt[1] - last[1]) > 0.05) {
      arr.push(pt)
    }
  }

  const flushCurrent = () => {
    if (current.length >= 2) {
      // Drop microscopic sub-pixel dust fragments (< 0.6pt total length)
      let len = 0
      for (let k = 0; k < current.length - 1; k++) {
        len += Math.hypot(current[k + 1][0] - current[k][0], current[k + 1][1] - current[k][1])
        if (len >= 0.6) break
      }
      if (len >= 0.6) {
        segments.push(current)
      }
    }
    current = []
  }

  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i]
    const p1 = pts[i + 1]
    const inside = segmentCircleInsideInterval(p0[0], p0[1], p1[0], p1[1], cx, cy, hitR)

    if (!inside) {
      // Entire segment lies cleanly outside eraser rim
      pushUnique(current, p0)
      pushUnique(current, p1)
      continue
    }

    didCut = true
    const [tEnter, tExit] = inside

    // Outside prefix [0, tEnter]
    if (tEnter > 0.001) {
      pushUnique(current, p0)
      pushUnique(current, lerpPoint(p0, p1, tEnter))
    }

    // Erased middle [tEnter, tExit] -> end current stroke cleanly at exact rim
    flushCurrent()

    // Outside suffix [tExit, 1] -> start new stroke cleanly at exact exit rim
    if (tExit < 0.999) {
      pushUnique(current, lerpPoint(p0, p1, tExit))
      pushUnique(current, p1)
    }
  }
  flushCurrent()

  if (!didCut) {
    return { hit: false, replacement: [stroke] }
  }

  // Lock thinning to steady state for split fragments of velocity-simulated strokes so
  // the surviving ink on the other side NEVER shakes or swells when its neighbor is cut!
  const hasRealPressure = pts.some((p) => p[2] > 0 && p[2] !== 0.5)
  const replacement: Stroke[] = segments.map((segPts, idx) => ({
    ...stroke,
    id: `${stroke.id}_s${idx}_${Math.random().toString(36).slice(2, 6)}`,
    thinning: hasRealPressure ? stroke.thinning : 0,
    points: segPts,
    bbox: computePointsBBox(segPts, stroke.size)
  }))

  return { hit: true, replacement }
}

export interface RecognizedShapeResult {
  kind: 'line' | 'ellipse' | 'rect'
  points: InkPoint[]
}

/**
 * Smart Hold-to-Shape recognizer: detects whether a rough hand-drawn stroke
 * resembles a straight line, circle/ellipse, or rectangle and generates clean
 * snapped polyline points.
 */
export function recognizeHeldShape(points: InkPoint[]): RecognizedShapeResult | null {
  if (points.length < 6) return null

  const first = points[0]
  const last = points[points.length - 1]
  const [minX, minY, maxX, maxY] = computePointsBBox(points)
  const w = maxX - minX
  const h = maxY - minY
  const diag = Math.hypot(w, h)
  if (diag < 18) return null

  const chord = Math.hypot(last[0] - first[0], last[1] - first[1])

  // 1. Straight line check (open stroke with low perpendicular deviation)
  if (chord > diag * 0.72) {
    let maxDev = 0
    for (const [x, y] of points) {
      const d = pointToSegmentDistance(x, y, first[0], first[1], last[0], last[1])
      if (d > maxDev) maxDev = d
    }
    if (maxDev < Math.max(10, chord * 0.11)) {
      let ex = last[0]
      let ey = last[1]
      const angle = Math.abs((Math.atan2(ey - first[1], ex - first[0]) * 180) / Math.PI)
      if (angle < 5 || angle > 175) ey = first[1]
      else if (Math.abs(angle - 90) < 5) ex = first[0]

      const steps = 12
      const linePts: InkPoint[] = []
      for (let i = 0; i <= steps; i++) {
        const t = i / steps
        linePts.push([first[0] + (ex - first[0]) * t, first[1] + (ey - first[1]) * t, 0.5])
      }
      return { kind: 'line', points: quantizePoints(linePts) }
    }
  }

  // 2. Closed shape checks (circle/ellipse vs rectangle)
  if (chord < diag * 0.34 && w > 16 && h > 16) {
    const cx = (minX + maxX) / 2
    const cy = (minY + maxY) / 2
    const rx = w / 2
    const ry = h / 2

    let ellipseErrSum = 0
    let rectErrSum = 0
    for (const [x, y] of points) {
      const normDist = Math.hypot((x - cx) / rx, (y - cy) / ry)
      ellipseErrSum += Math.abs(normDist - 1)

      const dEdge = Math.min(
        Math.abs(x - minX),
        Math.abs(x - maxX),
        Math.abs(y - minY),
        Math.abs(y - maxY)
      )
      rectErrSum += dEdge / Math.max(rx, ry)
    }

    const avgEllipseErr = ellipseErrSum / points.length
    const avgRectErr = rectErrSum / points.length

    if (avgEllipseErr < 0.22 && avgEllipseErr <= avgRectErr * 1.15) {
      const aspect = rx / ry
      const finalRx = aspect > 0.85 && aspect < 1.18 ? (rx + ry) / 2 : rx
      const finalRy = aspect > 0.85 && aspect < 1.18 ? (rx + ry) / 2 : ry
      const ellipsePts: InkPoint[] = []
      const segments = 48
      for (let i = 0; i <= segments; i++) {
        const a = (i / segments) * Math.PI * 2
        ellipsePts.push([cx + Math.cos(a) * finalRx, cy + Math.sin(a) * finalRy, 0.5])
      }
      return { kind: 'ellipse', points: quantizePoints(ellipsePts) }
    }

    if (avgRectErr < 0.22) {
      const corners: Array<[number, number]> = [
        [minX, minY],
        [maxX, minY],
        [maxX, maxY],
        [minX, maxY],
        [minX, minY]
      ]
      const rectPts: InkPoint[] = []
      for (let c = 0; c < 4; c++) {
        const [x1, y1] = corners[c]
        const [x2, y2] = corners[c + 1]
        for (let s = 0; s < 8; s++) {
          const t = s / 8
          rectPts.push([x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, 0.5])
        }
      }
      rectPts.push([minX, minY, 0.5])
      return { kind: 'rect', points: quantizePoints(rectPts) }
    }
  }

  return null
}
