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
    Math.round(x * 10) / 10,
    Math.round(y * 10) / 10,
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
  const hitR = radius + stroke.size * 0.5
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
 * True vector partial split eraser: removes stroke points within (cx, cy, radius)
 * and splits any remaining runs into clean independent vector strokes.
 */
export function splitStrokeByEraser(
  stroke: Stroke,
  cx: number,
  cy: number,
  radius: number
): { hit: boolean; replacement: Stroke[] } {
  if (!doesCircleHitStroke(cx, cy, radius, stroke)) {
    return { hit: false, replacement: [stroke] }
  }

  const hitR = radius + stroke.size * 0.45
  const segments: InkPoint[][] = []
  let current: InkPoint[] = []

  for (const pt of stroke.points) {
    const inside = Math.hypot(pt[0] - cx, pt[1] - cy) <= hitR
    if (inside) {
      if (current.length >= 2) {
        segments.push(current)
      }
      current = []
    } else {
      current.push(pt)
    }
  }
  if (current.length >= 2) {
    segments.push(current)
  }

  const replacement: Stroke[] = segments.map((pts, idx) => ({
    ...stroke,
    id: `${stroke.id}_s${idx}_${Math.random().toString(36).slice(2, 6)}`,
    points: pts,
    bbox: computePointsBBox(pts, stroke.size)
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
      // Snap nearly horizontal/vertical lines cleanly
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
      // Snap near-circles to perfect circle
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
