import type { PaperTemplate } from '@shared/schemas'
import { getDesiredDpr, type PageTileRect } from './viewportCanvas'

export const PAPER_COLOR_PRESETS = [
  { id: 'dark-studio', label: 'Dark Studio', hex: '#1b1b22' },
  { id: 'oled', label: 'OLED Slate', hex: '#0d0d11' },
  { id: 'white', label: 'Crisp White', hex: '#ffffff' },
  { id: 'cream', label: 'Warm Cream', hex: '#faf5ea' },
  { id: 'kraft', label: 'Vintage Kraft', hex: '#efe5d4' },
  { id: 'slate', label: 'Midnight Blue', hex: '#1a2030' }
] as const

export const TEMPLATE_LABELS: Record<PaperTemplate, string> = {
  blank: 'Blank',
  'ruled-narrow': 'Narrow Ruled',
  'ruled-college': 'College Ruled',
  'ruled-wide': 'Wide Ruled',
  cornell: 'Cornell Study',
  'separator-margin': 'Correction Margin',
  'separator-split': 'Split Column',
  'grid-5mm': '5mm Graph Grid',
  'grid-10mm': '10mm Graph Grid',
  'grid-engineering': 'Engineering Grid',
  'dot-grid': 'Dot Grid',
  isometric: 'Isometric 3D',
  'hex-chem': 'Organic Chem Hex',
  'columns-2': 'Two Columns',
  checklist: 'Checklist',
  'weekly-planner': 'Weekly Planner',
  'music-staff': 'Music Staff'
}

function isDarkHex(hex: string): boolean {
  const clean = hex.replace('#', '')
  if (clean.length !== 6) return true
  const r = parseInt(clean.slice(0, 2), 16)
  const g = parseInt(clean.slice(2, 4), 16)
  const b = parseInt(clean.slice(4, 6), 16)
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255
  return lum < 0.5
}

/**
 * Renders any of Notify's 17 resolution-independent vector paper templates
 * cleanly onto a HiDPI HTML5 Canvas.
 */
export function renderPaperTemplate(
  canvas: HTMLCanvasElement,
  widthPt: number,
  heightPt: number,
  scale: number,
  template: PaperTemplate,
  paperColor: string,
  customLineColor?: string,
  lineSpacing = 28,
  tile?: PageTileRect
): void {
  const cssW = Math.max(1, Math.round(widthPt * scale))
  const cssH = Math.max(1, Math.round(heightPt * scale))

  if (tile) {
    canvas.width = Math.max(1, tile.backingWidth)
    canvas.height = Math.max(1, tile.backingHeight)
  } else {
    const desiredDpr = getDesiredDpr(1.75, 3)
    const maxEdge = Math.max(cssW * desiredDpr, cssH * desiredDpr)
    const dpr = maxEdge > 3840 ? desiredDpr * (3840 / maxEdge) : desiredDpr
    canvas.width = Math.max(1, Math.round(cssW * dpr))
    canvas.height = Math.max(1, Math.round(cssH * dpr))
    canvas.style.width = `${cssW}px`
    canvas.style.height = `${cssH}px`
  }

  const ctx = canvas.getContext('2d')
  if (!ctx) return

  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  if (tile) {
    ctx.translate(-tile.x * tile.dpr, -tile.y * tile.dpr)
    ctx.scale((cssW * tile.dpr) / widthPt, (cssH * tile.dpr) / heightPt)
  } else {
    ctx.scale(canvas.width / widthPt, canvas.height / heightPt)
  }

  // Paper base fill
  ctx.fillStyle = paperColor
  ctx.fillRect(0, 0, widthPt, heightPt)

  if (template === 'blank') {
    ctx.restore()
    return
  }

  const dark = isDarkHex(paperColor)
  const line = customLineColor ?? (dark ? 'rgba(255, 255, 255, 0.11)' : 'rgba(24, 24, 32, 0.13)')
  const lineStrong = dark ? 'rgba(255, 255, 255, 0.22)' : 'rgba(24, 24, 32, 0.26)'
  const marginAccent = dark ? 'rgba(244, 114, 182, 0.34)' : 'rgba(225, 29, 72, 0.32)'

  ctx.strokeStyle = line
  ctx.fillStyle = lineStrong
  ctx.lineWidth = 0.8

  const drawHorizontalLines = (startY: number, endY: number, step: number, startX = 0, endX = widthPt) => {
    ctx.beginPath()
    for (let y = startY; y <= endY; y += step) {
      ctx.moveTo(startX, y)
      ctx.lineTo(endX, y)
    }
    ctx.stroke()
  }

  switch (template) {
    case 'ruled-narrow':
    case 'ruled-college':
    case 'ruled-wide': {
      const step =
        template === 'ruled-narrow' ? 20 : template === 'ruled-wide' ? 34 : lineSpacing || 26
      const topPad = 68
      drawHorizontalLines(topPad, heightPt - 36, step)
      ctx.strokeStyle = marginAccent
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(64, 0)
      ctx.lineTo(64, heightPt)
      ctx.stroke()
      break
    }

    case 'cornell': {
      const headerY = 82
      const footerY = heightPt - 120
      const cueX = Math.round(widthPt * 0.29)

      // Horizontal lines in notes area & summary area
      drawHorizontalLines(headerY + 26, footerY - 8, 26, cueX + 12, widthPt - 28)
      drawHorizontalLines(footerY + 28, heightPt - 24, 26, 28, widthPt - 28)

      // Structural Cornell dividers
      ctx.strokeStyle = lineStrong
      ctx.lineWidth = 1.25
      ctx.beginPath()
      ctx.moveTo(24, headerY)
      ctx.lineTo(widthPt - 24, headerY)
      ctx.moveTo(24, footerY)
      ctx.lineTo(widthPt - 24, footerY)
      ctx.moveTo(cueX, headerY)
      ctx.lineTo(cueX, footerY)
      ctx.stroke()
      break
    }

    case 'separator-margin': {
      drawHorizontalLines(56, heightPt - 36, 26)
      ctx.strokeStyle = marginAccent
      ctx.lineWidth = 1.25
      ctx.beginPath()
      ctx.moveTo(widthPt - 110, 0)
      ctx.lineTo(widthPt - 110, heightPt)
      ctx.stroke()
      break
    }

    case 'separator-split': {
      const midX = widthPt / 2
      drawHorizontalLines(56, heightPt - 36, 26, 24, midX - 14)
      drawHorizontalLines(56, heightPt - 36, 26, midX + 14, widthPt - 24)
      ctx.strokeStyle = lineStrong
      ctx.lineWidth = 1.25
      ctx.beginPath()
      ctx.moveTo(midX, 32)
      ctx.lineTo(midX, heightPt - 32)
      ctx.stroke()
      break
    }

    case 'grid-5mm':
    case 'grid-10mm': {
      const step = template === 'grid-5mm' ? 16 : 28
      ctx.beginPath()
      for (let x = step; x < widthPt; x += step) {
        ctx.moveTo(x, 0)
        ctx.lineTo(x, heightPt)
      }
      for (let y = step; y < heightPt; y += step) {
        ctx.moveTo(0, y)
        ctx.lineTo(widthPt, y)
      }
      ctx.stroke()
      break
    }

    case 'grid-engineering': {
      const minor = 12
      const major = minor * 5
      ctx.beginPath()
      for (let x = minor; x < widthPt; x += minor) {
        if (x % major === 0) continue
        ctx.moveTo(x, 0)
        ctx.lineTo(x, heightPt)
      }
      for (let y = minor; y < heightPt; y += minor) {
        if (y % major === 0) continue
        ctx.moveTo(0, y)
        ctx.lineTo(widthPt, y)
      }
      ctx.stroke()

      ctx.strokeStyle = lineStrong
      ctx.lineWidth = 1
      ctx.beginPath()
      for (let x = major; x < widthPt; x += major) {
        ctx.moveTo(x, 0)
        ctx.lineTo(x, heightPt)
      }
      for (let y = major; y < heightPt; y += major) {
        ctx.moveTo(0, y)
        ctx.lineTo(widthPt, y)
      }
      ctx.stroke()
      break
    }

    case 'dot-grid': {
      const step = 22
      const radius = 1.15
      for (let y = step; y < heightPt; y += step) {
        for (let x = step; x < widthPt; x += step) {
          ctx.beginPath()
          ctx.arc(x, y, radius, 0, Math.PI * 2)
          ctx.fill()
        }
      }
      break
    }

    case 'isometric': {
      const step = 24
      const tan30 = Math.tan(Math.PI / 6)
      ctx.beginPath()
      // Vertical lines
      for (let x = 0; x <= widthPt; x += step) {
        ctx.moveTo(x, 0)
        ctx.lineTo(x, heightPt)
      }
      // +30 deg and -30 deg diagonals
      const maxSpan = widthPt + heightPt
      for (let offset = -maxSpan; offset <= maxSpan; offset += step * 2 * tan30) {
        ctx.moveTo(0, offset)
        ctx.lineTo(widthPt, offset + widthPt * tan30)
        ctx.moveTo(0, offset)
        ctx.lineTo(widthPt, offset - widthPt * tan30)
      }
      ctx.stroke()
      break
    }

    case 'hex-chem': {
      // Organic chemistry hexagonal grid (pointy-top hexagons for benzene rings!)
      const r = 18
      const w = Math.sqrt(3) * r
      const h = 2 * r
      const rowStep = h * 0.75
      ctx.beginPath()
      for (let row = -1; row * rowStep < heightPt + h; row++) {
        const cy = row * rowStep + r
        const xOffset = row % 2 === 0 ? 0 : w / 2
        for (let col = -1; col * w < widthPt + w; col++) {
          const cx = col * w + xOffset + r
          for (let i = 0; i < 6; i++) {
            const angle = (Math.PI / 180) * (60 * i - 30)
            const px = cx + r * Math.cos(angle)
            const py = cy + r * Math.sin(angle)
            if (i === 0) ctx.moveTo(px, py)
            else ctx.lineTo(px, py)
          }
          ctx.closePath()
        }
      }
      ctx.stroke()
      break
    }

    case 'columns-2': {
      const gap = 24
      const colW = (widthPt - 64 - gap) / 2
      drawHorizontalLines(64, heightPt - 36, 26, 32, 32 + colW)
      drawHorizontalLines(64, heightPt - 36, 26, 32 + colW + gap, widthPt - 32)
      break
    }

    case 'checklist': {
      const startY = 68
      const step = 32
      for (let y = startY; y <= heightPt - 40; y += step) {
        ctx.strokeRect(42, y - 13, 12, 12)
        ctx.beginPath()
        ctx.moveTo(66, y)
        ctx.lineTo(widthPt - 38, y)
        ctx.stroke()
      }
      break
    }

    case 'weekly-planner': {
      const days = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN']
      const top = 56
      const rowH = (heightPt - top - 36) / days.length
      ctx.font = '600 10px "Plus Jakarta Sans Variable", sans-serif'
      days.forEach((day, i) => {
        const y = top + i * rowH
        ctx.strokeStyle = lineStrong
        ctx.strokeRect(28, y, widthPt - 56, rowH - 8)
        ctx.fillStyle = lineStrong
        ctx.fillText(day, 40, y + 18)
      })
      break
    }

    case 'music-staff': {
      const staffGap = 62
      const lineGap = 6
      for (let top = 64; top + lineGap * 4 < heightPt - 48; top += staffGap) {
        ctx.beginPath()
        for (let i = 0; i < 5; i++) {
          const y = top + i * lineGap
          ctx.moveTo(36, y)
          ctx.lineTo(widthPt - 36, y)
        }
        ctx.stroke()
      }
      break
    }
  }

  ctx.restore()
}
