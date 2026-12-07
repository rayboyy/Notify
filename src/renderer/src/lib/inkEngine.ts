import { getStroke, type StrokeOptions } from 'perfect-freehand'
import type { InkPoint, Stroke } from '@shared/schemas'

export type PenStyleId =
  | 'ballpoint'
  | 'fountain'
  | 'brush'
  | 'pencil'
  | 'technical'
  | 'calligraphy'

export interface PenProfilePreset {
  id: PenStyleId
  label: string
  description: string
  thinning: number
  smoothing: number
  streamline: number
  defaultDash: 'solid' | 'dashed' | 'dotted'
  uniformQuadratic?: boolean
}

export const PEN_PROFILES: Record<PenStyleId, PenProfilePreset> = {
  ballpoint: {
    id: 'ballpoint',
    label: 'Ballpoint',
    description: 'Smooth everyday ink, locked to cursor',
    thinning: 0.12,
    smoothing: 0.62,
    streamline: 0.32,
    defaultDash: 'solid',
    uniformQuadratic: true
  },
  fountain: {
    id: 'fountain',
    label: 'Fountain',
    description: 'Responsive expressive nib with flow',
    thinning: 0.36,
    smoothing: 0.64,
    streamline: 0.34,
    defaultDash: 'solid'
  },
  brush: {
    id: 'brush',
    label: 'Brush',
    description: 'Bold dynamic width contrast',
    thinning: 0.56,
    smoothing: 0.68,
    streamline: 0.38,
    defaultDash: 'solid'
  },
  pencil: {
    id: 'pencil',
    label: 'Pencil',
    description: 'Crisp matte graphite note feel',
    thinning: 0.14,
    smoothing: 0.5,
    streamline: 0.24,
    defaultDash: 'solid',
    uniformQuadratic: true
  },
  technical: {
    id: 'technical',
    label: 'Technical',
    description: 'Precision drafting line, zero taper',
    thinning: 0,
    smoothing: 0.45,
    streamline: 0.2,
    defaultDash: 'solid',
    uniformQuadratic: true
  },
  calligraphy: {
    id: 'calligraphy',
    label: 'Calligraphy',
    description: 'Classic chisel reverse contrast',
    thinning: -0.32,
    smoothing: 0.62,
    streamline: 0.32,
    defaultDash: 'solid'
  }
}

const pathCache = new Map<string, Path2D>()
const MAX_PATH_CACHE = 5000

/**
 * 2-pass weighted Gaussian point smoothing (0.25 / 0.5 / 0.25 kernel) keeping
 * start & end points pinned exactly where the user started and stopped.
 * Eliminates all micro-elbows and staircase jitter with ZERO trailing lag.
 */
function smoothPointsGaussian(points: InkPoint[], passes = 2): InkPoint[] {
  const len = points.length
  if (len <= 2) return points
  let src = points
  for (let pass = 0; pass < passes; pass++) {
    const out: InkPoint[] = new Array(len)
    out[0] = src[0]
    out[len - 1] = src[len - 1]
    for (let i = 1; i < len - 1; i++) {
      const a = src[i - 1]
      const b = src[i]
      const c = src[i + 1]
      out[i] = [
        a[0] * 0.25 + b[0] * 0.5 + c[0] * 0.25,
        a[1] * 0.25 + b[1] * 0.5 + c[1] * 0.25,
        a[2] * 0.25 + b[2] * 0.5 + c[2] * 0.25
      ]
    }
    src = out
  }
  return src
}

/**
 * True C2 Zero-Overshoot Midpoint Quadratic B-Spline Path2D (Noteastic / DirectInk feel).
 * Every curve lies strictly inside the convex hull of smoothed points — NEVER kinks or overshoots!
 */
function buildSmoothBSplinePath(points: InkPoint[]): Path2D {
  const path = new Path2D()
  const len = points.length
  if (len === 0) return path
  const pts = len >= 3 ? smoothPointsGaussian(points, 2) : points

  const [x0, y0] = pts[0]
  path.moveTo(x0, y0)
  if (len === 1) {
    path.lineTo(x0 + 0.01, y0)
    return path
  }
  if (len === 2) {
    path.lineTo(pts[1][0], pts[1][1])
    return path
  }

  for (let i = 1; i < len - 1; i++) {
    const [cx, cy] = pts[i]
    const [nx, ny] = pts[i + 1]
    path.quadraticCurveTo(cx, cy, (cx + nx) * 0.5, (cy + ny) * 0.5)
  }
  const [lx, ly] = pts[len - 1]
  path.lineTo(lx, ly)
  return path
}

/**
 * Direct binary Path2D construction from perfect-freehand outline (zero SVG string allocation!).
 */
function buildOutlinePath2D(outline: number[][]): Path2D {
  const path = new Path2D()
  const len = outline.length
  if (len < 2) return path
  const [fx, fy] = outline[0]
  path.moveTo(fx, fy)
  for (let i = 0; i < len; i++) {
    const [x0, y0] = outline[i]
    const [x1, y1] = outline[(i + 1) % len]
    path.quadraticCurveTo(x0, y0, (x0 + x1) * 0.5, (y0 + y1) * 0.5)
  }
  path.closePath()
  return path
}

function makeFreehandOptions(stroke: Stroke, hasRealPressure: boolean): StrokeOptions {
  return {
    size: stroke.size,
    thinning: stroke.tool === 'highlighter' ? 0 : stroke.thinning,
    smoothing: Math.max(0.55, stroke.smoothing),
    streamline: Math.min(0.4, Math.max(0.24, stroke.streamline)),
    simulatePressure: !hasRealPressure,
    easing: (t) => t,
    start: { cap: true, taper: 0 },
    end: { cap: true, taper: 0 },
    last: true
  }
}

function shouldUseDirectSpline(stroke: Stroke, hasRealPressure: boolean): boolean {
  if (stroke.dash !== 'solid') return true
  if (stroke.tool === 'highlighter') return true
  if (hasRealPressure && Math.abs(stroke.thinning) > 0.01) return false
  if (stroke.tool === 'ballpoint' || stroke.tool === 'technical' || stroke.tool === 'pencil') {
    return true
  }
  return Math.abs(stroke.thinning) < 0.01
}

export function buildStrokePath2D(stroke: Stroke, simulatePressure = true): Path2D {
  const cached = pathCache.get(stroke.id)
  if (cached) return cached

  const hasRealPressure = !simulatePressure
  const smoothedPts = stroke.points.length >= 3 ? smoothPointsGaussian(stroke.points, 2) : stroke.points
  const path = shouldUseDirectSpline(stroke, hasRealPressure)
    ? buildSmoothBSplinePath(stroke.points)
    : buildOutlinePath2D(getStroke(smoothedPts, makeFreehandOptions(stroke, hasRealPressure)))

  if (pathCache.size >= MAX_PATH_CACHE) {
    pathCache.clear()
  }
  pathCache.set(stroke.id, path)
  return path
}

export function invalidateStrokePath(strokeId: string): void {
  pathCache.delete(strokeId)
}

export function clearStrokePathCache(): void {
  pathCache.clear()
}

/**
 * Renders a single committed or live Stroke onto a 2D canvas context scaled to canonical page pts.
 * Live and committed output are 100% pixel-identical (zero post-lift snap or shortening).
 */
export function drawStrokeOnContext(
  ctx: CanvasRenderingContext2D,
  stroke: Stroke,
  options?: { isLive?: boolean; isDarkPaper?: boolean }
): void {
  const pts = stroke.points
  if (pts.length === 0) return

  ctx.save()

  if (stroke.tool === 'highlighter') {
    ctx.globalCompositeOperation = options?.isDarkPaper ? 'screen' : stroke.blendMode
    ctx.globalAlpha = stroke.opacity
  } else if (stroke.tool === 'pencil') {
    ctx.globalCompositeOperation = 'source-over'
    ctx.globalAlpha = stroke.opacity * 0.86
  } else {
    ctx.globalCompositeOperation = 'source-over'
    ctx.globalAlpha = stroke.opacity
  }

  // Crisp single-point dot (i-dots, decimal points, quick taps never disappear)
  if (pts.length === 1) {
    const [x, y] = pts[0]
    ctx.fillStyle = stroke.color
    ctx.beginPath()
    ctx.arc(x, y, Math.max(0.75, stroke.size * 0.5), 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
    return
  }

  const hasRealPressure = pts.some((p) => p[2] > 0 && p[2] !== 0.5)

  // Silky C2 Quadratic B-Spline centerline stroke (Noteastic DirectInk smoothness!)
  if (shouldUseDirectSpline(stroke, hasRealPressure)) {
    ctx.strokeStyle = stroke.color
    ctx.lineWidth = stroke.size
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    if (stroke.dash === 'dashed') {
      ctx.setLineDash([stroke.size * 3.0, stroke.size * 2.0])
    } else if (stroke.dash === 'dotted') {
      ctx.setLineDash([0.1, stroke.size * 2.1])
    }
    const path = options?.isLive
      ? buildSmoothBSplinePath(pts)
      : buildStrokePath2D(stroke, !hasRealPressure)
    ctx.stroke(path)
    ctx.restore()
    return
  }

  // Variable-width expressive ink via Gaussian-smoothed perfect-freehand (zero taper shrink!)
  const smoothedPts = pts.length >= 3 ? smoothPointsGaussian(pts, 2) : pts
  const path = options?.isLive
    ? buildOutlinePath2D(getStroke(smoothedPts, makeFreehandOptions(stroke, hasRealPressure)))
    : buildStrokePath2D(stroke, !hasRealPressure)

  ctx.fillStyle = stroke.color
  ctx.fill(path)
  ctx.restore()
}
