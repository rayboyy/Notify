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
    thinning: 0,
    smoothing: 0.45,
    streamline: 0.14,
    defaultDash: 'solid',
    uniformQuadratic: true
  },
  fountain: {
    id: 'fountain',
    label: 'Fountain',
    description: 'Responsive expressive nib with flow',
    thinning: 0.42,
    smoothing: 0.5,
    streamline: 0.2,
    defaultDash: 'solid'
  },
  brush: {
    id: 'brush',
    label: 'Brush',
    description: 'Bold dynamic width contrast',
    thinning: 0.62,
    smoothing: 0.56,
    streamline: 0.24,
    defaultDash: 'solid'
  },
  pencil: {
    id: 'pencil',
    label: 'Pencil',
    description: 'Crisp matte graphite note feel',
    thinning: 0.16,
    smoothing: 0.35,
    streamline: 0.12,
    defaultDash: 'solid',
    uniformQuadratic: true
  },
  technical: {
    id: 'technical',
    label: 'Technical',
    description: 'Precision drafting line, zero taper',
    thinning: 0,
    smoothing: 0.3,
    streamline: 0.08,
    defaultDash: 'solid',
    uniformQuadratic: true
  },
  calligraphy: {
    id: 'calligraphy',
    label: 'Calligraphy',
    description: 'Classic chisel reverse contrast',
    thinning: -0.34,
    smoothing: 0.48,
    streamline: 0.18,
    defaultDash: 'solid'
  }
}

const pathCache = new Map<string, Path2D>()
const MAX_PATH_CACHE = 5000

/**
 * Builds a butter-smooth C1 Catmull-Rom -> Cubic Bezier Canvas Path2D.
 * Eliminates mouse pixel-staircase roughness while passing smoothly through points
 * and ending at the exact start/end coordinates (zero shortening, zero flicker).
 */
function buildQuadraticCenterlinePath(points: InkPoint[]): Path2D {
  const path = new Path2D()
  const len = points.length
  if (len === 0) return path
  const [x0, y0] = points[0]
  path.moveTo(x0, y0)
  if (len === 1) {
    path.lineTo(x0 + 0.01, y0)
    return path
  }
  if (len === 2) {
    path.lineTo(points[1][0], points[1][1])
    return path
  }

  // Smooth Catmull-Rom spline converted to exact GPU cubic Bezier segments
  const tension = 0.5
  for (let i = 0; i < len - 1; i++) {
    const p0 = points[Math.max(0, i - 1)]
    const p1 = points[i]
    const p2 = points[i + 1]
    const p3 = points[Math.min(len - 1, i + 2)]

    const cp1x = p1[0] + ((p2[0] - p0[0]) / 6) * tension * 2
    const cp1y = p1[1] + ((p2[1] - p0[1]) / 6) * tension * 2
    const cp2x = p2[0] - ((p3[0] - p1[0]) / 6) * tension * 2
    const cp2y = p2[1] - ((p3[1] - p1[1]) / 6) * tension * 2

    path.bezierCurveTo(cp1x, cp1y, cp2x, cp2y, p2[0], p2[1])
  }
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
  // IDENTICAL options for BOTH live and committed strokes:
  // Zero taperStart/taperEnd and last: true guarantee strokes NEVER shrink or change shape on lift!
  return {
    size: stroke.size,
    thinning: stroke.tool === 'highlighter' ? 0 : stroke.thinning,
    smoothing: stroke.smoothing,
    streamline: Math.min(0.28, stroke.streamline),
    simulatePressure: !hasRealPressure,
    easing: (t) => t,
    start: { cap: true, taper: 0 },
    end: { cap: true, taper: 0 },
    last: true
  }
}

function shouldUseDirectQuadratic(stroke: Stroke, hasRealPressure: boolean): boolean {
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
  const path = shouldUseDirectQuadratic(stroke, hasRealPressure)
    ? buildQuadraticCenterlinePath(stroke.points)
    : buildOutlinePath2D(getStroke(stroke.points, makeFreehandOptions(stroke, hasRealPressure)))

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
    ctx.globalAlpha = stroke.opacity * 0.84
  } else {
    ctx.globalCompositeOperation = 'source-over'
    ctx.globalAlpha = stroke.opacity
  }

  // Crisp single-point dot (i-dots, decimal points, quick taps never disappear)
  if (pts.length === 1) {
    const [x, y] = pts[0]
    ctx.fillStyle = stroke.color
    ctx.beginPath()
    ctx.arc(x, y, Math.max(0.6, stroke.size * 0.5), 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
    return
  }

  const hasRealPressure = pts.some((p) => p[2] > 0 && p[2] !== 0.5)

  // Ultra-fast silky quadratic-midpoint centerline stroke (zero polygon lag, exact endpoint lock!)
  if (shouldUseDirectQuadratic(stroke, hasRealPressure)) {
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
      ? buildQuadraticCenterlinePath(pts)
      : buildStrokePath2D(stroke, !hasRealPressure)
    ctx.stroke(path)
    ctx.restore()
    return
  }

  // Variable-width expressive ink via perfect-freehand (direct binary Path2D, zero taper shrink!)
  const path = options?.isLive
    ? buildOutlinePath2D(getStroke(pts, makeFreehandOptions(stroke, hasRealPressure)))
    : buildStrokePath2D(stroke, !hasRealPressure)

  ctx.fillStyle = stroke.color
  ctx.fill(path)
  ctx.restore()
}
