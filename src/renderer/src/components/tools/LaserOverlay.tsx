import { useEffect, useRef } from 'react'
import { useToolStore } from '@renderer/stores/toolStore'
import { usePageTileRect } from '@renderer/lib/viewportCanvas'

interface LaserPoint {
  x: number
  y: number
}

interface LaserTrail {
  points: LaserPoint[]
  /** Timestamp when the user lifted the pen; null while actively drawing */
  releasedAt: number | null
  /** Creation timestamp so trails always expire and never accumulate forever */
  createdAt: number
  /** Cached Path2D so fading trails never re-smooth or re-allocate every frame */
  cachedPath: Path2D | null
  cachedLen: number
}

interface LaserOverlayProps {
  width: number
  height: number
}

/** Linger at full brightness after lifting pen so complete circles/diagrams stay readable */
const HOLD_DURATION_MS = 950
/** Smooth cubic fade-out duration after the hold period */
const FADE_DURATION_MS = 850
/** Hard safety limits so continuous laser use can never lag or exhaust memory */
const MAX_ACTIVE_TRAILS = 12
const MAX_POINTS_PER_TRAIL = 360
const MAX_TRAIL_HOLD_AGE_MS = 4500

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '')
  if (clean.length !== 6) return [255, 30, 45]
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16)
  ]
}

/**
 * 2-pass Gaussian smoothing for silky, effortless neon curves with zero jaggedness.
 */
function smoothPoints(pts: LaserPoint[]): LaserPoint[] {
  const n = pts.length
  if (n <= 2) return pts

  const pass = (src: LaserPoint[]): LaserPoint[] => {
    const out: LaserPoint[] = new Array(n)
    out[0] = src[0]
    out[n - 1] = src[n - 1]
    for (let i = 1; i < n - 1; i++) {
      out[i] = {
        x: src[i - 1].x * 0.25 + src[i].x * 0.5 + src[i + 1].x * 0.25,
        y: src[i - 1].y * 0.25 + src[i].y * 0.5 + src[i + 1].y * 0.25
      }
    }
    return out
  }

  return pass(pass(pts))
}

/**
 * Builds ONE continuous C² midpoint-quadratic Path2D for a trail.
 * Stroking a single unified path guarantees zero beaded dots or joint blobs!
 */
function buildSmoothPath(pts: LaserPoint[]): Path2D | null {
  const n = pts.length
  if (n === 0) return null
  const path = new Path2D()

  if (n === 1) {
    path.moveTo(pts[0].x, pts[0].y)
    path.lineTo(pts[0].x + 0.01, pts[0].y + 0.01)
    return path
  }

  const s = smoothPoints(pts)
  path.moveTo(s[0].x, s[0].y)

  if (n === 2) {
    path.lineTo(s[1].x, s[1].y)
    return path
  }

  for (let i = 1; i < n - 1; i++) {
    const midX = (s[i].x + s[i + 1].x) * 0.5
    const midY = (s[i].y + s[i + 1].y) * 0.5
    path.quadraticCurveTo(s[i].x, s[i].y, midX, midY)
  }
  path.lineTo(s[n - 1].x, s[n - 1].y)
  return path
}

export function LaserOverlay({ width, height }: LaserOverlayProps) {
  const activeTool = useToolStore((s) => s.activeTool)
  const laserColor = useToolStore((s) => s.laserColor)

  const overlayRef = useRef<HTMLDivElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const trailsRef = useRef<LaserTrail[]>([])
  const activeTrailRef = useRef<LaserTrail | null>(null)
  const cursorRef = useRef<{ x: number; y: number } | null>(null)
  const pointerDownRef = useRef(false)
  const rafRef = useRef<number | null>(null)

  const renderLoopActiveRef = useRef(false)
  const ensureLoopRef = useRef<() => void>(() => {})

  const isActive = activeTool === 'laser'

  // Viewport-clipped HiDPI tile: keeps laser beam & presenter tip razor-sharp even at 500% zoom!
  const tile = usePageTileRect(overlayRef, width, height, {
    fullPageMaxEdge: 2048,
    tileMaxEdge: 4096,
    overscanPx: 180,
    hysteresisPx: 48,
    enabled: isActive
  })

  useEffect(() => {
    if (!isActive) {
      trailsRef.current = []
      activeTrailRef.current = null
      cursorRef.current = null
      pointerDownRef.current = false
      renderLoopActiveRef.current = false
      return
    }

    const canvas = canvasRef.current
    if (!canvas) return
    canvas.width = tile.backingWidth
    canvas.height = tile.backingHeight
    const [r, g, b] = hexToRgb(laserColor)

    const renderFrame = () => {
      rafRef.current = null
      const ctx = canvas.getContext('2d', { alpha: true })
      if (!ctx) {
        renderLoopActiveRef.current = false
        return
      }
      const now = performance.now()

      // Keep trails alive while actively drawing or within HOLD + FADE window
      const alive: LaserTrail[] = []
      for (const trail of trailsRef.current) {
        if (trail.releasedAt === null) {
          alive.push(trail)
        } else {
          const elapsed = now - trail.releasedAt
          if (elapsed < HOLD_DURATION_MS + FADE_DURATION_MS) {
            alive.push(trail)
          }
        }
      }
      trailsRef.current = alive

      ctx.setTransform(tile.dpr, 0, 0, tile.dpr, -tile.x * tile.dpr, -tile.y * tile.dpr)
      ctx.clearRect(tile.x, tile.y, tile.width, tile.height)

      // 1. Render unified glowing neon-tube beam using zero-cost layered strokes (NO shadowBlur GPU stall!)
      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'

      for (const trail of alive) {
        if (trail.cachedLen !== trail.points.length || !trail.cachedPath) {
          trail.cachedPath = buildSmoothPath(trail.points)
          trail.cachedLen = trail.points.length
        }
        const path = trail.cachedPath
        if (!path) continue

        let alpha = 1
        if (trail.releasedAt !== null) {
          const elapsed = now - trail.releasedAt
          if (elapsed > HOLD_DURATION_MS) {
            const t = Math.min(1, (elapsed - HOLD_DURATION_MS) / FADE_DURATION_MS)
            // Gentle smooth cubic ease-out fade
            alpha = Math.pow(1 - t, 2)
          }
        }
        if (alpha <= 0.01) continue

        ctx.save()

        // Pass 1a: Wide soft outer bloom (replaces GPU-heavy shadowBlur with O(1) translucent stroke)
        ctx.globalAlpha = alpha * 0.16
        ctx.strokeStyle = `rgb(${r}, ${g}, ${b})`
        ctx.lineWidth = 14
        ctx.stroke(path)

        // Pass 1b: Inner luminous halo
        ctx.globalAlpha = alpha * 0.34
        ctx.lineWidth = 8.8
        ctx.stroke(path)

        // Pass 2: Saturated crisp neon jacket
        ctx.globalAlpha = alpha
        ctx.lineWidth = 4.8
        ctx.stroke(path)

        // Pass 3: Pure white-hot glowing center filament
        ctx.strokeStyle = '#ffffff'
        ctx.lineWidth = 2.0
        ctx.stroke(path)

        ctx.restore()
      }

      // 2. Crisp glowing presenter tip strictly at the live cursor position
      const cur = cursorRef.current
      if (cur) {
        const auraR = 12
        const grad = ctx.createRadialGradient(cur.x, cur.y, 1, cur.x, cur.y, auraR)
        grad.addColorStop(0, 'rgba(255, 255, 255, 1)')
        grad.addColorStop(0.32, `rgba(${r}, ${g}, ${b}, 0.92)`)
        grad.addColorStop(0.66, `rgba(${r}, ${g}, ${b}, 0.24)`)
        grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`)

        ctx.fillStyle = grad
        ctx.beginPath()
        ctx.arc(cur.x, cur.y, auraR, 0, Math.PI * 2)
        ctx.fill()

        ctx.fillStyle = `rgb(${r}, ${g}, ${b})`
        ctx.beginPath()
        ctx.arc(cur.x, cur.y, pointerDownRef.current ? 4.2 : 3.6, 0, Math.PI * 2)
        ctx.fill()

        ctx.fillStyle = '#ffffff'
        ctx.beginPath()
        ctx.arc(cur.x, cur.y, pointerDownRef.current ? 2.0 : 1.7, 0, Math.PI * 2)
        ctx.fill()
      }

      // Pause the rAF loop automatically when completely idle to save CPU/GPU
      if (alive.length > 0 || cursorRef.current !== null) {
        rafRef.current = requestAnimationFrame(renderFrame)
      } else {
        renderLoopActiveRef.current = false
      }
    }

    ensureLoopRef.current = () => {
      if (!renderLoopActiveRef.current) {
        renderLoopActiveRef.current = true
        rafRef.current = requestAnimationFrame(renderFrame)
      }
    }

    ensureLoopRef.current()
    return () => {
      renderLoopActiveRef.current = false
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current)
        rafRef.current = null
      }
    }
  }, [isActive, laserColor, tile])

  if (!isActive) return null

  const pushSamples = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    const coalesced = e.nativeEvent.getCoalescedEvents?.()
    const samples = coalesced && coalesced.length > 0 ? coalesced : [e.nativeEvent]

    for (const ce of samples) {
      const x = ce.clientX - rect.left
      const y = ce.clientY - rect.top
      cursorRef.current = { x, y }

      if (pointerDownRef.current) {
        if (!activeTrailRef.current) {
          const fresh: LaserTrail = {
            points: [],
            releasedAt: null,
            createdAt: performance.now(),
            cachedPath: null,
            cachedLen: 0
          }
          activeTrailRef.current = fresh
          trailsRef.current.push(fresh)
          if (trailsRef.current.length > MAX_ACTIVE_TRAILS) {
            trailsRef.current.shift()
          }
        }
        const pts = activeTrailRef.current.points
        const last = pts[pts.length - 1]
        if (!last || Math.hypot(x - last.x, y - last.y) >= 2.5) {
          pts.push({ x, y })
          if (pts.length > MAX_POINTS_PER_TRAIL) {
            pts.splice(0, pts.length - MAX_POINTS_PER_TRAIL)
          }
        }
      }
    }
    ensureLoopRef.current()
  }

  const releaseTrail = () => {
    pointerDownRef.current = false
    const now = performance.now()
    // Start fade timer on the active stroke (and refresh any recently drawn strokes so multi-stroke doodles fade smoothly together!)
    for (const t of trailsRef.current) {
      if (t.releasedAt === null) {
        t.releasedAt = now
      }
    }
    activeTrailRef.current = null
    ensureLoopRef.current()
  }

  return (
    <div
      ref={overlayRef}
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={(e) => {
        if (e.button !== 0) return
        e.preventDefault()
        e.currentTarget.setPointerCapture(e.pointerId)
        pointerDownRef.current = true
        const rect = e.currentTarget.getBoundingClientRect()
        const x = e.clientX - rect.left
        const y = e.clientY - rect.top
        const now = performance.now()
        cursorRef.current = { x, y }
        // Keep recent trails paused briefly while drawing a multi-stroke callout, but always expire old ones
        for (const t of trailsRef.current) {
          if (
            t.releasedAt !== null &&
            now - t.releasedAt < HOLD_DURATION_MS &&
            now - t.createdAt < MAX_TRAIL_HOLD_AGE_MS
          ) {
            t.releasedAt = null
          }
        }
        const fresh: LaserTrail = {
          points: [{ x, y }],
          releasedAt: null,
          createdAt: now,
          cachedPath: null,
          cachedLen: 0
        }
        activeTrailRef.current = fresh
        trailsRef.current.push(fresh)
        if (trailsRef.current.length > MAX_ACTIVE_TRAILS) {
          trailsRef.current.shift()
        }
        ensureLoopRef.current()
      }}
      onPointerMove={pushSamples}
      onPointerUp={releaseTrail}
      onPointerCancel={releaseTrail}
      onPointerLeave={() => {
        if (!pointerDownRef.current) cursorRef.current = null
      }}
      className="absolute inset-0 z-30 h-full w-full cursor-none"
      style={{ touchAction: 'none' }}
    >
      <canvas
        ref={canvasRef}
        data-layer="laser-overlay"
        className="pointer-events-none absolute"
        style={{
          left: tile.x,
          top: tile.y,
          width: tile.width,
          height: tile.height
        }}
      />
    </div>
  )
}
