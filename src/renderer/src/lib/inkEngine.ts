import { getStroke, type StrokeOptions } from 'perfect-freehand'
import type { Stroke } from '@shared/schemas'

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
  thinning: number
  smoothing: number
  streamline: number
  taperStart: number
  taperEnd: number
  defaultDash: 'solid' | 'dashed' | 'dotted'
}

export const PEN_PROFILES: Record<PenStyleId, PenProfilePreset> = {
  ballpoint: {
    id: 'ballpoint',
    label: 'Ballpoint',
    thinning: 0.18,
    smoothing: 0.55,
    streamline: 0.5,
    taperStart: 0,
    taperEnd: 0,
    defaultDash: 'solid'
  },
  fountain: {
    id: 'fountain',
    label: 'Fountain',
    thinning: 0.65,
    smoothing: 0.6,
    streamline: 0.55,
    taperStart: 12,
    taperEnd: 18,
    defaultDash: 'solid'
  },
  brush: {
    id: 'brush',
    label: 'Brush',
    thinning: 0.78,
    smoothing: 0.7,
    streamline: 0.65,
    taperStart: 22,
    taperEnd: 28,
    defaultDash: 'solid'
  },
  pencil: {
    id: 'pencil',
    label: 'Pencil',
    thinning: 0.35,
    smoothing: 0.35,
    streamline: 0.35,
    taperStart: 6,
    taperEnd: 8,
    defaultDash: 'solid'
  },
  technical: {
    id: 'technical',
    label: 'Technical',
    thinning: 0,
    smoothing: 0.5,
    streamline: 0.5,
    taperStart: 0,
    taperEnd: 0,
    defaultDash: 'dashed'
  },
  calligraphy: {
    id: 'calligraphy',
    label: 'Calligraphy',
    thinning: -0.45,
    smoothing: 0.62,
    streamline: 0.6,
    taperStart: 10,
    taperEnd: 14,
    defaultDash: 'solid'
  }
}

const pathCache = new Map<string, Path2D>()
const MAX_PATH_CACHE = 4000

function getSvgPathFromOutline(outline: number[][]): string {
  if (outline.length === 0) return ''
  const d: Array<string | number> = ['M', outline[0][0], outline[0][1], 'Q']
  for (let i = 0; i < outline.length; i++) {
    const [x0, y0] = outline[i]
    const [x1, y1] = outline[(i + 1) % outline.length]
    d.push(x0, y0, (x0 + x1) / 2, (y0 + y1) / 2)
  }
  d.push('Z')
  return d.join(' ')
}

export function buildStrokePath2D(stroke: Stroke, simulatePressure = true): Path2D {
  const cached = pathCache.get(stroke.id)
  if (cached) return cached

  const preset = stroke.tool === 'highlighter' ? null : PEN_PROFILES[stroke.tool]
  const options: StrokeOptions = {
    size: stroke.size,
    thinning: stroke.tool === 'highlighter' ? 0 : stroke.thinning,
    smoothing: stroke.smoothing,
    streamline: stroke.streamline,
    simulatePressure,
    start: {
      cap: true,
      taper: preset?.taperStart ?? 0
    },
    end: {
      cap: true,
      taper: preset?.taperEnd ?? 0
    }
  }

  const outline = getStroke(stroke.points, options)
  const svgPath = getSvgPathFromOutline(outline)
  const path = new Path2D(svgPath)

  if (pathCache.size >= MAX_PATH_CACHE) {
    pathCache.clear()
  }
  pathCache.set(stroke.id, path)
  return path
}

export function invalidateStrokePath(strokeId: string): void {
  pathCache.delete(strokeId)
}

/**
 * Renders a single committed or live Stroke onto a 2D canvas context scaled to canonical page pts.
 */
export function drawStrokeOnContext(
  ctx: CanvasRenderingContext2D,
  stroke: Stroke,
  options?: { isLive?: boolean; isDarkPaper?: boolean }
): void {
  if (stroke.points.length === 0) return

  ctx.save()

  // Highlighter blend mode: multiply on light pages keeps dark PDF text razor sharp!
  if (stroke.tool === 'highlighter') {
    ctx.globalCompositeOperation = options?.isDarkPaper ? 'screen' : stroke.blendMode
    ctx.globalAlpha = stroke.opacity
  } else if (stroke.tool === 'pencil') {
    ctx.globalCompositeOperation = 'source-over'
    ctx.globalAlpha = stroke.opacity * 0.78
  } else {
    ctx.globalCompositeOperation = 'source-over'
    ctx.globalAlpha = stroke.opacity
  }

  // Technical dashed/dotted pen or explicit dash style uses crisp Canvas stroked path
  if (stroke.dash !== 'solid') {
    ctx.strokeStyle = stroke.color
    ctx.lineWidth = stroke.size
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.setLineDash(
      stroke.dash === 'dashed'
        ? [stroke.size * 3.2, stroke.size * 2.1]
        : [stroke.size * 0.25, stroke.size * 2.2]
    )
    ctx.beginPath()
    const [fx, fy] = stroke.points[0]
    ctx.moveTo(fx, fy)
    for (let i = 1; i < stroke.points.length; i++) {
      const [px, py] = stroke.points[i]
      ctx.lineTo(px, py)
    }
    ctx.stroke()
    ctx.restore()
    return
  }

  // Freehand variable-width polygon via perfect-freehand
  const hasRealPressure = stroke.points.some((p) => p[2] > 0 && p[2] !== 0.5)
  const path = options?.isLive
    ? new Path2D(
        getSvgPathFromOutline(
          getStroke(stroke.points, {
            size: stroke.size,
            thinning: stroke.tool === 'highlighter' ? 0 : stroke.thinning,
            smoothing: stroke.smoothing,
            streamline: stroke.streamline,
            simulatePressure: !hasRealPressure,
            last: false
          })
        )
      )
    : buildStrokePath2D(stroke, !hasRealPressure)

  ctx.fillStyle = stroke.color
  ctx.fill(path)
  ctx.restore()
}
