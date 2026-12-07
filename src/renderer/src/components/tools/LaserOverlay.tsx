import { useEffect, useRef } from 'react'
import { useToolStore } from '@renderer/stores/toolStore'

interface LaserPoint {
  x: number
  y: number
  t: number
}

interface LaserOverlayProps {
  width: number
  height: number
}

const TRAIL_LIFETIME_MS = 780

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '')
  if (clean.length !== 6) return [239, 68, 68]
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16)
  ]
}

/**
 * 1-pass Gaussian smoothing for silky presenter curves with zero corners.
 */
function smoothLaserPoints(pts: LaserPoint[]): LaserPoint[] {
  const n = pts.length
  if (n <= 2) return pts
  const out: LaserPoint[] = new Array(n)
  out[0] = pts[0]
  out[n - 1] = pts[n - 1]
  for (let i = 1; i < n - 1; i++) {
    out[i] = {
      x: pts[i - 1].x * 0.25 + pts[i].x * 0.5 + pts[i + 1].x * 0.25,
      y: pts[i - 1].y * 0.25 + pts[i].y * 0.5 + pts[i + 1].y * 0.25,
      t: pts[i].t
    }
  }
  return out
}

/**
 * Builds ONE single closed tapered ribbon Path2D from a smooth trail.
 * Filling a single unified polygon eliminates 100% of overlapping segment-cap dots/beads!
 */
function buildTaperedRibbonPath(
  pts: LaserPoint[],
  now: number,
  maxHalfWidth: number
): Path2D | null {
  const n = pts.length
  if (n < 2) return null

  const leftEdge: Array<[number, number]> = []
  const rightEdge: Array<[number, number]> = []

  for (let i = 0; i < n; i++) {
    const p = pts[i]
    const age = Math.max(0, 1 - (now - p.t) / TRAIL_LIFETIME_MS)
    // Smooth taper from 0 at tail -> full width at head
    const indexFactor = i / (n - 1)
    const r = maxHalfWidth * Math.pow(age, 1.35) * Math.pow(indexFactor, 0.55)

    // Tangent vector
    const prev = pts[Math.max(0, i - 1)]
    const next = pts[Math.min(n - 1, i + 1)]
    const dx = next.x - prev.x
    const dy = next.y - prev.y
    const len = Math.hypot(dx, dy) || 1
    const nx = -dy / len
    const ny = dx / len

    leftEdge.push([p.x + nx * r, p.y + ny * r])
    rightEdge.push([p.x - nx * r, p.y - ny * r])
  }

  const path = new Path2D()
  path.moveTo(leftEdge[0][0], leftEdge[0][1])

  // Forward along left edge (smooth quadratic midpoints)
  for (let i = 1; i < leftEdge.length - 1; i++) {
    const [cx, cy] = leftEdge[i]
    const [nx, ny] = leftEdge[i + 1]
    path.quadraticCurveTo(cx, cy, (cx + nx) * 0.5, (cy + ny) * 0.5)
  }
  const lastL = leftEdge[leftEdge.length - 1]
  const lastP = pts[n - 1]
  const lastR = rightEdge[rightEdge.length - 1]
  path.lineTo(lastL[0], lastL[1])
  // Rounded head cap
  path.quadraticCurveTo(
    lastP.x + (lastP.x - pts[n - 2].x) * 0.15,
    lastP.y + (lastP.y - pts[n - 2].y) * 0.15,
    lastR[0],
    lastR[1]
  )

  // Backward along right edge (smooth quadratic midpoints)
  for (let i = rightEdge.length - 2; i > 0; i--) {
    const [cx, cy] = rightEdge[i]
    const [nx, ny] = rightEdge[i - 1]
    path.quadraticCurveTo(cx, cy, (cx + nx) * 0.5, (cy + ny) * 0.5)
  }
  path.lineTo(rightEdge[0][0], rightEdge[0][1])
  path.closePath()
  return path
}

export function LaserOverlay({ width, height }: LaserOverlayProps) {
  const activeTool = useToolStore((s) => s.activeTool)
  const laserMode = useToolStore((s) => s.laserMode)
  const laserColor = useToolStore((s) => s.laserColor)

  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  // Store separate trails so lifting and starting elsewhere NEVER connects or leaves stray dots!
  const trailsRef = useRef<LaserPoint[][]>([])
  const activeTrailRef = useRef<LaserPoint[] | null>(null)
  const cursorRef = useRef<{ x: number; y: number } | null>(null)
  const pointerDownRef = useRef(false)
  const rafRef = useRef<number | null>(null)

  const isActive = activeTool === 'laser'

  useEffect(() => {
    if (!isActive) {
      trailsRef.current = []
      activeTrailRef.current = null
      cursorRef.current = null
      pointerDownRef.current = false
      return
    }

    const canvas = canvasRef.current
    if (!canvas) return
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    canvas.width = Math.max(1, Math.round(width * dpr))
    canvas.height = Math.max(1, Math.round(height * dpr))
    const [r, g, b] = hexToRgb(laserColor)

    const renderFrame = () => {
      const ctx = canvas.getContext('2d', { alpha: true })
      if (!ctx) return
      const now = performance.now()

      // Prune expired points from each independent trail cleanly
      const aliveTrails: LaserPoint[][] = []
      for (const trail of trailsRef.current) {
        const kept = trail.filter((p) => now - p.t < TRAIL_LIFETIME_MS)
        if (kept.length > 0) {
          if (trail === activeTrailRef.current) activeTrailRef.current = kept
          aliveTrails.push(kept)
        } else if (trail === activeTrailRef.current) {
          activeTrailRef.current = null
        }
      }
      trailsRef.current = aliveTrails

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, width, height)

      // 1. Render silky single-pass tapered ribbons (ZERO beaded dots, ZERO muddy spread!)
      if (laserMode === 'comet') {
        for (const rawTrail of aliveTrails) {
          if (rawTrail.length < 2) continue
          const smoothed = smoothLaserPoints(rawTrail)
          const headAge = Math.max(0, 1 - (now - smoothed[smoothed.length - 1].t) / TRAIL_LIFETIME_MS)
          if (headAge <= 0.01) continue

          // Tight soft outer glow (single unified polygon — zero overlapping dot artifacts!)
          const glowPath = buildTaperedRibbonPath(smoothed, now, 6.5)
          if (glowPath) {
            ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${(0.22 * headAge).toFixed(3)})`
            ctx.fill(glowPath)
          }

          // Crisp vivid colored beam
          const corePath = buildTaperedRibbonPath(smoothed, now, 3.2)
          if (corePath) {
            ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${(0.95 * headAge).toFixed(3)})`
            ctx.fill(corePath)
          }

          // Razor-sharp white-hot inner filament
          const innerPath = buildTaperedRibbonPath(smoothed, now, 1.35)
          if (innerPath) {
            ctx.fillStyle = `rgba(255, 255, 255, ${(0.92 * headAge).toFixed(3)})`
            ctx.fill(innerPath)
          }
        }
      }

      // 2. Single clean presenter dot strictly at the live cursor position (NEVER duplicated!)
      const cur = cursorRef.current
      if (cur) {
        // Tight focused radial aura (clean, never muddy)
        const auraR = laserMode === 'halo' ? 22 : 12
        const grad = ctx.createRadialGradient(cur.x, cur.y, 1, cur.x, cur.y, auraR)
        grad.addColorStop(0, `rgba(255, 255, 255, 1)`)
        grad.addColorStop(0.28, `rgba(${r}, ${g}, ${b}, 0.92)`)
        grad.addColorStop(0.62, `rgba(${r}, ${g}, ${b}, 0.22)`)
        grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`)

        ctx.fillStyle = grad
        ctx.beginPath()
        ctx.arc(cur.x, cur.y, auraR, 0, Math.PI * 2)
        ctx.fill()

        if (laserMode === 'halo') {
          ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, 0.88)`
          ctx.lineWidth = 2
          ctx.beginPath()
          ctx.arc(cur.x, cur.y, pointerDownRef.current ? 18 : 15, 0, Math.PI * 2)
          ctx.stroke()
        }

        // Crisp glowing pinhead
        ctx.fillStyle = `rgb(${r}, ${g}, ${b})`
        ctx.beginPath()
        ctx.arc(cur.x, cur.y, pointerDownRef.current ? 4.5 : 3.8, 0, Math.PI * 2)
        ctx.fill()

        ctx.fillStyle = '#ffffff'
        ctx.beginPath()
        ctx.arc(cur.x, cur.y, pointerDownRef.current ? 2.1 : 1.7, 0, Math.PI * 2)
        ctx.fill()
      }

      rafRef.current = requestAnimationFrame(renderFrame)
    }

    rafRef.current = requestAnimationFrame(renderFrame)
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current)
    }
  }, [height, isActive, laserColor, laserMode, width])

  if (!isActive) return null

  const pushSamples = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    const now = performance.now()
    const coalesced = e.nativeEvent.getCoalescedEvents?.() ?? [e.nativeEvent]

    for (const ce of coalesced) {
      const x = ce.clientX - rect.left
      const y = ce.clientY - rect.top
      cursorRef.current = { x, y }

      if (pointerDownRef.current && laserMode === 'comet') {
        if (!activeTrailRef.current) {
          const fresh: LaserPoint[] = []
          activeTrailRef.current = fresh
          trailsRef.current.push(fresh)
        }
        const trail = activeTrailRef.current
        const last = trail[trail.length - 1]
        if (!last || Math.hypot(x - last.x, y - last.y) >= 2.2) {
          trail.push({ x, y, t: now })
        }
      }
    }
  }

  return (
    <canvas
      ref={canvasRef}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId)
        pointerDownRef.current = true
        const rect = e.currentTarget.getBoundingClientRect()
        const x = e.clientX - rect.left
        const y = e.clientY - rect.top
        cursorRef.current = { x, y }
        if (laserMode === 'comet') {
          const fresh: LaserPoint[] = [{ x, y, t: performance.now() }]
          activeTrailRef.current = fresh
          trailsRef.current.push(fresh)
        }
      }}
      onPointerMove={pushSamples}
      onPointerUp={() => {
        pointerDownRef.current = false
        activeTrailRef.current = null
      }}
      onPointerCancel={() => {
        pointerDownRef.current = false
        activeTrailRef.current = null
      }}
      onPointerLeave={() => {
        if (!pointerDownRef.current) cursorRef.current = null
      }}
      className="absolute inset-0 z-30 h-full w-full cursor-none"
      style={{ touchAction: 'none' }}
    />
  )
}
