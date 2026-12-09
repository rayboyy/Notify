import type { InkPoint, Shape } from '@shared/schemas'
import { pointToSegmentDistance } from '@shared/geometry'

export interface RulerState {
  visible: boolean
  x: number // center x in canonical page pts
  y: number // center y in canonical page pts
  angleDeg: number
  length: number
  thickness: number
}

export interface ProtractorState {
  visible: boolean
  x: number // center x in canonical page pts
  y: number // center y in canonical page pts
  radius: number
  angleDeg: number
  fullCircle: boolean
}

export const SHAPE_LIST: Array<{ id: Shape['shapeType']; label: string }> = [
  { id: 'line', label: 'Line' },
  { id: 'arrow', label: 'Arrow' },
  { id: 'double-arrow', label: 'Double Arrow' },
  { id: 'curved-arrow', label: 'Curved Arrow' },
  { id: 'rect', label: 'Rectangle' },
  { id: 'rounded-rect', label: 'Rounded Rect' },
  { id: 'ellipse', label: 'Circle / Oval' },
  { id: 'triangle-eq', label: 'Triangle' },
  { id: 'triangle-right', label: 'Right Triangle' },
  { id: 'diamond', label: 'Diamond' },
  { id: 'pentagon', label: 'Pentagon' },
  { id: 'hexagon', label: 'Hexagon' },
  { id: 'octagon', label: 'Octagon' },
  { id: 'star', label: 'Star' },
  { id: 'callout', label: 'Callout' },
  { id: 'axes-2d', label: 'X-Y Axes' }
]

export function getShapeBBox(shape: Shape): [number, number, number, number] {
  if (shape.points && shape.points.length >= 2) {
    let minX = Infinity
    let minY = Infinity
    let maxX = -Infinity
    let maxY = -Infinity
    for (const [px, py] of shape.points) {
      if (px < minX) minX = px
      if (py < minY) minY = py
      if (px > maxX) maxX = px
      if (py > maxY) maxY = py
    }
    const pad = Math.max(6, shape.strokeWidth)
    return [minX - pad, minY - pad, maxX + pad, maxY + pad]
  }
  const x1 = Math.min(shape.x, shape.x + shape.w)
  const y1 = Math.min(shape.y, shape.y + shape.h)
  const x2 = Math.max(shape.x, shape.x + shape.w)
  const y2 = Math.max(shape.y, shape.y + shape.h)
  const pad = Math.max(4, shape.strokeWidth)
  return [x1 - pad, y1 - pad, x2 + pad, y2 + pad]
}

export function doesCircleHitShape(cx: number, cy: number, radius: number, shape: Shape): boolean {
  const [minX, minY, maxX, maxY] = getShapeBBox(shape)
  if (cx + radius < minX || cx - radius > maxX || cy + radius < minY || cy - radius > maxY) {
    return false
  }
  if (shape.points && shape.points.length >= 2) {
    for (let i = 0; i < shape.points.length - 1; i++) {
      const [x1, y1] = shape.points[i]
      const [x2, y2] = shape.points[i + 1]
      if (pointToSegmentDistance(cx, cy, x1, y1, x2, y2) <= radius + shape.strokeWidth * 0.6) {
        return true
      }
    }
    return false
  }
  return true
}

export function isPointInPolygon(px: number, py: number, polygon: Array<[number, number]>): boolean {
  let inside = false
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, yi] = polygon[i]
    const [xj, yj] = polygon[j]
    const intersect = yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-9) + xi
    if (intersect) inside = !inside
  }
  return inside
}

/**
 * Magnetically snaps a canonical point (x, y) to either straight edge of the active Ruler
 * when within `threshold` pts.
 */
export function snapPointToRuler(
  pt: InkPoint,
  ruler: RulerState,
  threshold = 18
): { point: InkPoint; snapped: boolean } {
  if (!ruler.visible) return { point: pt, snapped: false }

  const rad = (ruler.angleDeg * Math.PI) / 180
  const cos = Math.cos(rad)
  const sin = Math.sin(rad)

  // Transform point into ruler-local coordinates
  const dx = pt[0] - ruler.x
  const dy = pt[1] - ruler.y
  const localX = dx * cos + dy * sin
  const localY = -dx * sin + dy * cos

  const halfLen = ruler.length / 2 + 12
  const halfThick = ruler.thickness / 2
  if (Math.abs(localX) > halfLen) {
    return { point: pt, snapped: false }
  }

  const distTop = Math.abs(localY - -halfThick)
  const distBottom = Math.abs(localY - halfThick)

  let targetLocalY: number | null = null
  if (distTop <= threshold && distTop <= distBottom) {
    targetLocalY = -halfThick
  } else if (distBottom <= threshold) {
    targetLocalY = halfThick
  }

  if (targetLocalY === null) return { point: pt, snapped: false }

  // Transform snapped local point back to canonical page space
  const clampedX = Math.max(-ruler.length / 2, Math.min(ruler.length / 2, localX))
  const worldX = ruler.x + clampedX * cos - targetLocalY * sin
  const worldY = ruler.y + clampedX * sin + targetLocalY * cos

  return { point: [worldX, worldY, pt[2]], snapped: true }
}

/**
 * Magnetically snaps a canonical point onto the outer circular arc rim of the Protractor
 * when within `threshold` pts.
 */
export function snapPointToProtractor(
  pt: InkPoint,
  protractor: ProtractorState,
  threshold = 18
): { point: InkPoint; snapped: boolean; angleDeg: number } {
  if (!protractor.visible) return { point: pt, snapped: false, angleDeg: 0 }

  const dx = pt[0] - protractor.x
  const dy = pt[1] - protractor.y
  const dist = Math.hypot(dx, dy)
  if (Math.abs(dist - protractor.radius) > threshold) {
    return { point: pt, snapped: false, angleDeg: 0 }
  }

  const rawAngle = Math.atan2(dy, dx)
  const baseRad = (protractor.angleDeg * Math.PI) / 180
  let relAngle = rawAngle - baseRad
  while (relAngle < -Math.PI) relAngle += Math.PI * 2
  while (relAngle > Math.PI) relAngle -= Math.PI * 2

  // For 180° semicircular protractor, only snap on the upper semicircle (-PI..0)
  if (!protractor.fullCircle && relAngle > 0.08 && relAngle < Math.PI - 0.08) {
    return { point: pt, snapped: false, angleDeg: 0 }
  }

  const snappedX = protractor.x + Math.cos(rawAngle) * protractor.radius
  const snappedY = protractor.y + Math.sin(rawAngle) * protractor.radius
  const deg = Math.round((((-relAngle * 180) / Math.PI + 360) % 360) * 10) / 10

  return { point: [snappedX, snappedY, pt[2]], snapped: true, angleDeg: deg }
}

function drawArrowhead(
  ctx: CanvasRenderingContext2D,
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
  headLen: number
): void {
  const angle = Math.atan2(toY - fromY, toX - fromX)
  ctx.beginPath()
  ctx.moveTo(toX, toY)
  ctx.lineTo(
    toX - headLen * Math.cos(angle - Math.PI / 6),
    toY - headLen * Math.sin(angle - Math.PI / 6)
  )
  ctx.moveTo(toX, toY)
  ctx.lineTo(
    toX - headLen * Math.cos(angle + Math.PI / 6),
    toY - headLen * Math.sin(angle + Math.PI / 6)
  )
  ctx.stroke()
}

function traceRegularPolygon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  sides: number,
  startAngle = -Math.PI / 2
): void {
  ctx.beginPath()
  for (let i = 0; i < sides; i++) {
    const a = startAngle + (i / sides) * Math.PI * 2
    const px = cx + Math.cos(a) * rx
    const py = cy + Math.sin(a) * ry
    if (i === 0) ctx.moveTo(px, py)
    else ctx.lineTo(px, py)
  }
  ctx.closePath()
}

export function drawShapeOnContext(ctx: CanvasRenderingContext2D, shape: Shape): void {
  ctx.save()
  ctx.globalAlpha = shape.opacity
  ctx.strokeStyle = shape.strokeColor
  ctx.lineWidth = Math.max(1, shape.strokeWidth)
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'

  if (shape.dash === 'dashed') {
    ctx.setLineDash([shape.strokeWidth * 3.5, shape.strokeWidth * 2.2])
  } else if (shape.dash === 'dotted') {
    ctx.setLineDash([shape.strokeWidth * 0.4, shape.strokeWidth * 2.2])
  }

  const hasStroke = Boolean(shape.strokeColor && shape.strokeColor !== 'transparent')
  const hasFill = Boolean(shape.fillColor && shape.fillColor !== 'transparent')
  if (hasFill) {
    ctx.fillStyle = shape.fillColor
  }
  const strokeIfVisible = () => {
    if (hasStroke) ctx.stroke()
  }

  const x = Math.min(shape.x, shape.x + shape.w)
  const y = Math.min(shape.y, shape.y + shape.h)
  const w = Math.abs(shape.w)
  const h = Math.abs(shape.h)
  const cx = x + w / 2
  const cy = y + h / 2

  if (shape.rotation) {
    ctx.translate(cx, cy)
    ctx.rotate((shape.rotation * Math.PI) / 180)
    ctx.translate(-cx, -cy)
  }

  const headLen = Math.max(10, shape.strokeWidth * 3.8)

  switch (shape.shapeType) {
    case 'line':
    case 'arrow':
    case 'double-arrow': {
      const [x1, y1] = shape.points?.[0] ?? [shape.x, shape.y]
      const [x2, y2] = shape.points?.[1] ?? [shape.x + shape.w, shape.y + shape.h]
      ctx.beginPath()
      ctx.moveTo(x1, y1)
      ctx.lineTo(x2, y2)
      ctx.stroke()
      ctx.setLineDash([])
      if (shape.shapeType === 'arrow' || shape.shapeType === 'double-arrow') {
        drawArrowhead(ctx, x1, y1, x2, y2, headLen)
      }
      if (shape.shapeType === 'double-arrow') {
        drawArrowhead(ctx, x2, y2, x1, y1, headLen)
      }
      break
    }

    case 'curved-arrow': {
      const [x1, y1] = shape.points?.[0] ?? [shape.x, shape.y]
      const [x2, y2] = shape.points?.[1] ?? [shape.x + shape.w, shape.y + shape.h]
      const mx = (x1 + x2) / 2
      const my = (y1 + y2) / 2
      const nx = -(y2 - y1) * 0.25
      const ny = (x2 - x1) * 0.25
      const ctrlX = mx + nx
      const ctrlY = my + ny
      ctx.beginPath()
      ctx.moveTo(x1, y1)
      ctx.quadraticCurveTo(ctrlX, ctrlY, x2, y2)
      ctx.stroke()
      ctx.setLineDash([])
      drawArrowhead(ctx, ctrlX, ctrlY, x2, y2, headLen)
      break
    }

    case 'rect': {
      ctx.beginPath()
      ctx.rect(x, y, w, h)
      if (hasFill) ctx.fill()
      strokeIfVisible()
      break
    }

    case 'rounded-rect': {
      const r = Math.min(14, w / 4, h / 4)
      ctx.beginPath()
      ctx.roundRect(x, y, w, h, r)
      if (hasFill) ctx.fill()
      strokeIfVisible()
      break
    }

    case 'ellipse': {
      ctx.beginPath()
      ctx.ellipse(cx, cy, Math.max(1, w / 2), Math.max(1, h / 2), 0, 0, Math.PI * 2)
      if (hasFill) ctx.fill()
      strokeIfVisible()
      break
    }

    case 'triangle-eq': {
      ctx.beginPath()
      ctx.moveTo(cx, y)
      ctx.lineTo(x + w, y + h)
      ctx.lineTo(x, y + h)
      ctx.closePath()
      if (hasFill) ctx.fill()
      strokeIfVisible()
      break
    }

    case 'triangle-right': {
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(x + w, y + h)
      ctx.lineTo(x, y + h)
      ctx.closePath()
      if (hasFill) ctx.fill()
      strokeIfVisible()
      break
    }

    case 'diamond': {
      ctx.beginPath()
      ctx.moveTo(cx, y)
      ctx.lineTo(x + w, cy)
      ctx.lineTo(cx, y + h)
      ctx.lineTo(x, cy)
      ctx.closePath()
      if (hasFill) ctx.fill()
      strokeIfVisible()
      break
    }

    case 'pentagon': {
      traceRegularPolygon(ctx, cx, cy, w / 2, h / 2, 5)
      if (hasFill) ctx.fill()
      strokeIfVisible()
      break
    }

    case 'hexagon': {
      traceRegularPolygon(ctx, cx, cy, w / 2, h / 2, 6, -Math.PI / 6)
      if (hasFill) ctx.fill()
      strokeIfVisible()
      break
    }

    case 'octagon': {
      traceRegularPolygon(ctx, cx, cy, w / 2, h / 2, 8, Math.PI / 8)
      if (hasFill) ctx.fill()
      strokeIfVisible()
      break
    }

    case 'star': {
      const spikes = 5
      ctx.beginPath()
      for (let i = 0; i < spikes * 2; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / spikes
        const mult = i % 2 === 0 ? 1 : 0.44
        const px = cx + Math.cos(a) * (w / 2) * mult
        const py = cy + Math.sin(a) * (h / 2) * mult
        if (i === 0) ctx.moveTo(px, py)
        else ctx.lineTo(px, py)
      }
      ctx.closePath()
      if (hasFill) ctx.fill()
      strokeIfVisible()
      break
    }

    case 'callout': {
      const r = Math.min(10, w / 5, h / 5)
      const tailH = Math.min(18, h * 0.22)
      const bodyH = Math.max(12, h - tailH)
      ctx.beginPath()
      ctx.moveTo(x + r, y)
      ctx.lineTo(x + w - r, y)
      ctx.quadraticCurveTo(x + w, y, x + w, y + r)
      ctx.lineTo(x + w, y + bodyH - r)
      ctx.quadraticCurveTo(x + w, y + bodyH, x + w - r, y + bodyH)
      ctx.lineTo(x + w * 0.36, y + bodyH)
      ctx.lineTo(x + w * 0.2, y + h)
      ctx.lineTo(x + w * 0.22, y + bodyH)
      ctx.lineTo(x + r, y + bodyH)
      ctx.quadraticCurveTo(x, y + bodyH, x, y + bodyH - r)
      ctx.lineTo(x, y + r)
      ctx.quadraticCurveTo(x, y, x + r, y)
      ctx.closePath()
      if (hasFill) ctx.fill()
      strokeIfVisible()
      break
    }

    case 'axes-2d': {
      // 2D X-Y Coordinate Axes with arrowheads & tick marks
      ctx.beginPath()
      ctx.moveTo(x, cy)
      ctx.lineTo(x + w, cy)
      ctx.moveTo(cx, y + h)
      ctx.lineTo(cx, y)
      ctx.stroke()
      ctx.setLineDash([])
      drawArrowhead(ctx, x, cy, x + w, cy, headLen * 0.8)
      drawArrowhead(ctx, cx, y + h, cx, y, headLen * 0.8)

      const tickStep = 22
      ctx.beginPath()
      for (let tx = cx + tickStep; tx < x + w - 12; tx += tickStep) {
        ctx.moveTo(tx, cy - 3.5)
        ctx.lineTo(tx, cy + 3.5)
      }
      for (let tx = cx - tickStep; tx > x + 12; tx -= tickStep) {
        ctx.moveTo(tx, cy - 3.5)
        ctx.lineTo(tx, cy + 3.5)
      }
      for (let ty = cy + tickStep; ty < y + h - 12; ty += tickStep) {
        ctx.moveTo(cx - 3.5, ty)
        ctx.lineTo(cx + 3.5, ty)
      }
      for (let ty = cy - tickStep; ty > y + 12; ty -= tickStep) {
        ctx.moveTo(cx - 3.5, ty)
        ctx.lineTo(cx + 3.5, ty)
      }
      ctx.stroke()
      break
    }

    case 'arc': {
      ctx.beginPath()
      ctx.arc(cx, cy, Math.max(4, w / 2), Math.PI, 0)
      ctx.stroke()
      break
    }
  }

  ctx.restore()
}
