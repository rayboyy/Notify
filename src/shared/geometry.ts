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
  kind: 'line' | 'ellipse' | 'rect' | 'triangle'
  points: InkPoint[]
}

function simplifyRDP(pts: InkPoint[], epsilon: number): InkPoint[] {
  if (pts.length <= 2) return pts
  const first = pts[0]
  const last = pts[pts.length - 1]
  let maxDist = 0
  let maxIdx = 0
  for (let i = 1; i < pts.length - 1; i++) {
    const d = pointToSegmentDistance(pts[i][0], pts[i][1], first[0], first[1], last[0], last[1])
    if (d > maxDist) {
      maxDist = d
      maxIdx = i
    }
  }
  if (maxDist > epsilon) {
    const left = simplifyRDP(pts.slice(0, maxIdx + 1), epsilon)
    const right = simplifyRDP(pts.slice(maxIdx), epsilon)
    return [...left.slice(0, -1), ...right]
  }
  return [first, last]
}

/**
 * Generates a closed sharp-cornered polygon polyline whose vertices are repeated
 * (clamped B-spline knot multiplicity) so 2-pass Gaussian smoothing + quadratic B-spline
 * renders 100% razor-sharp corners with zero corner rounding and zero closing gap.
 */
function buildSharpClosedPolygon(vertices: Array<[number, number]>, segsPerEdge = 10): InkPoint[] {
  const out: InkPoint[] = []
  const n = vertices.length
  if (n < 3) return out
  for (let i = 0; i < n; i++) {
    const [x1, y1] = vertices[i]
    const [x2, y2] = vertices[(i + 1) % n]
    // Repeat corner 3x so Gaussian smoothing keeps every corner 100% razor-sharp
    out.push([x1, y1, 0.5], [x1, y1, 0.5], [x1, y1, 0.5])
    for (let s = 1; s < segsPerEdge; s++) {
      const t = s / segsPerEdge
      out.push([x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, 0.5])
    }
  }
  const [sx, sy] = vertices[0]
  out.push([sx, sy, 0.5], [sx, sy, 0.5], [sx, sy, 0.5])
  return quantizePoints(out)
}

function avgDistanceToPolygon(points: InkPoint[], vertices: Array<[number, number]>): number {
  let sum = 0
  const n = vertices.length
  for (const [x, y] of points) {
    let minD = Infinity
    for (let i = 0; i < n; i++) {
      const [x1, y1] = vertices[i]
      const [x2, y2] = vertices[(i + 1) % n]
      const d = pointToSegmentDistance(x, y, x1, y1, x2, y2)
      if (d < minD) minD = d
    }
    sum += minD
  }
  return sum / Math.max(1, points.length)
}

/**
 * Smart Hold-to-Shape recognizer: detects whether a hand-drawn stroke resembles
 * a straight line, circle/ellipse, triangle, or rectangle/square and generates
 * clean, seamlessly closed snapped geometry.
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

  let pathLen = 0
  for (let i = 1; i < points.length; i++) {
    pathLen += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1])
  }

  const chord = Math.hypot(last[0] - first[0], last[1] - first[1])

  // 1. Straight line check (open stroke with low perpendicular deviation)
  if (chord > diag * 0.72 && pathLen < chord * 1.25) {
    let maxDev = 0
    for (const [x, y] of points) {
      const d = pointToSegmentDistance(x, y, first[0], first[1], last[0], last[1])
      if (d > maxDev) maxDev = d
    }
    if (maxDev < Math.max(10, chord * 0.12)) {
      let ex = last[0]
      let ey = last[1]
      const angle = Math.abs((Math.atan2(ey - first[1], ex - first[0]) * 180) / Math.PI)
      if (angle < 6 || angle > 174) ey = first[1]
      else if (Math.abs(angle - 90) < 6) ex = first[0]

      const steps = 12
      const linePts: InkPoint[] = []
      for (let i = 0; i <= steps; i++) {
        const t = i / steps
        linePts.push([first[0] + (ex - first[0]) * t, first[1] + (ey - first[1]) * t, 0.5])
      }
      return { kind: 'line', points: quantizePoints(linePts) }
    }
  }

  // 2. Closed shape checks (forgiving closure threshold + overshot loop detection)
  const isClosed = chord < diag * 0.48 || (pathLen > diag * 2.1 && chord < diag * 0.65)
  if (isClosed && w > 14 && h > 14) {
    const cx = (minX + maxX) / 2
    const cy = (minY + maxY) / 2
    const rx = w / 2
    const ry = h / 2

    // Compute normalized ellipse error & axis-aligned rectangle error
    let ellipseErrSum = 0
    let rectErrSum = 0
    for (const [x, y] of points) {
      const normDist = Math.hypot((x - cx) / Math.max(1, rx), (y - cy) / Math.max(1, ry))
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

    // Check triangle via RDP simplification of the closed stroke
    const simplified = simplifyRDP(points, diag * 0.085)
    // Remove closing duplicate vertex if start & end are close
    const polyVerts: Array<[number, number]> = simplified.map(([x, y]) => [x, y])
    if (
      polyVerts.length > 3 &&
      Math.hypot(
        polyVerts[0][0] - polyVerts[polyVerts.length - 1][0],
        polyVerts[0][1] - polyVerts[polyVerts.length - 1][1]
      ) <
        diag * 0.32
    ) {
      polyVerts.pop()
    }

    let triangleErr = Infinity
    if (polyVerts.length === 3) {
      triangleErr = avgDistanceToPolygon(points, polyVerts) / Math.max(rx, ry)
    }

    // Pick the best-fitting closed primitive: Triangle vs Ellipse/Circle vs Rectangle/Square
    if (triangleErr < 0.22 && triangleErr < avgEllipseErr * 0.92 && triangleErr <= avgRectErr * 0.95) {
      return {
        kind: 'triangle',
        points: buildSharpClosedPolygon(polyVerts, 10)
      }
    }

    if (avgEllipseErr < 0.26 && avgEllipseErr <= avgRectErr * 1.12) {
      const aspect = rx / ry
      const isCircle = aspect > 0.82 && aspect < 1.22
      const finalRx = isCircle ? (rx + ry) / 2 : rx
      const finalRy = isCircle ? (rx + ry) / 2 : ry
      const ellipsePts: InkPoint[] = []
      const segments = 64
      // Overlap by 1 segment so the quadratic B-spline seam closes seamlessly with zero kink
      for (let i = 0; i <= segments + 1; i++) {
        const a = (i / segments) * Math.PI * 2
        ellipsePts.push([cx + Math.cos(a) * finalRx, cy + Math.sin(a) * finalRy, 0.5])
      }
      return { kind: 'ellipse', points: quantizePoints(ellipsePts) }
    }

    if (avgRectErr < 0.26) {
      const aspect = w / h
      let x0 = minX
      let y0 = minY
      let x1 = maxX
      let y1 = maxY
      if (aspect > 0.84 && aspect < 1.19) {
        const side = (w + h) / 2
        x0 = cx - side / 2
        x1 = cx + side / 2
        y0 = cy - side / 2
        y1 = cy + side / 2
      }
      return {
        kind: 'rect',
        points: buildSharpClosedPolygon(
          [
            [x0, y0],
            [x1, y0],
            [x1, y1],
            [x0, y1]
          ],
          10
        )
      }
    }
  }

  return null
}
