import { useEffect, useRef } from 'react'
import { useToolStore } from '@renderer/stores/toolStore'

interface LaserPoint {
  x: number
  y: number
  t: number
}

interface LaserRipple {
  x: number
  y: number
  t: number
}

interface LaserOverlayProps {
  width: number
  height: number
}

const TRAIL_LIFETIME_MS = 1050
const RIPPLE_LIFETIME_MS = 520

function hexToRgbTuple(hex: string): string {
  const clean = hex.replace('#', '')
  if (clean.length !== 6) return '244, 63, 94'
  const r = parseInt(clean.slice(0, 2), 16)
  const g = parseInt(clean.slice(2, 4), 16)
  const b = parseInt(clean.slice(4, 6), 16)
  return `${r}, ${g}, ${b}`
}

export function LaserOverlay({ width, height }: LaserOverlayProps) {
  const activeTool = useToolStore((s) => s.activeTool)
  const laserMode = useToolStore((s) => s.laserMode)
  const laserColor = useToolStore((s) => s.laserColor)

  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const pointsRef = useRef<LaserPoint[]>([])
  const ripplesRef = useRef<LaserRipple[]>([])
  const cursorRef = useRef<{ x: number; y: number } | null>(null)
  const pointerDownRef = useRef(false)
  const rafRef = useRef<number | null>(null)

  const isActive = activeTool === 'laser'

  useEffect(() => {
    if (!isActive) {
      pointsRef.current = []
      ripplesRef.current = []
      cursorRef.current = null
      return
    }

    const canvas = canvasRef.current
    if (!canvas) return
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    canvas.width = Math.max(1, Math.round(width * dpr))
    canvas.height = Math.max(1, Math.round(height * dpr))
    const rgbStr = hexToRgbTuple(laserColor)

    const renderFrame = () => {
      const ctx = canvas.getContext('2d')
      if (!ctx) return
      const now = performance.now()
      pointsRef.current = pointsRef.current.filter((p) => now - p.t < TRAIL_LIFETIME_MS)
      ripplesRef.current = ripplesRef.current.filter((r) => now - r.t < RIPPLE_LIFETIME_MS)

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, width, height)

      // 1. Expanding click ripples (zero shadowBlur overhead!)
      for (const rp of ripplesRef.current) {
        const progress = (now - rp.t) / RIPPLE_LIFETIME_MS
        const ease = 1 - Math.pow(1 - progress, 3)
        const alpha = (1 - progress) * 0.7
        ctx.strokeStyle = `rgba(${rgbStr}, ${alpha.toFixed(3)})`
        ctx.lineWidth = Math.max(1, 3 * (1 - progress))
        ctx.beginPath()
        ctx.arc(rp.x, rp.y, 10 + ease * 34, 0, Math.PI * 2)
        ctx.stroke()
      }

      // 2. Silky multi-pass glowing comet ribbon (no slow per-segment shadowBlur!)
      const pts = pointsRef.current
      if (laserMode === 'comet' && pts.length > 1) {
        ctx.lineCap = 'round'
        ctx.lineJoin = 'round'
        for (let i = 1; i < pts.length; i++) {
          const p0 = pts[i - 1]
          const p1 = pts[i]
          const age = 1 - (now - p1.t) / TRAIL_LIFETIME_MS
          if (age <= 0) continue
          const life = age * age // crisp natural exponential fade

          // Pass A: Soft outer halo bloom
          ctx.strokeStyle = `rgba(${rgbStr}, ${(life * 0.16).toFixed(3)})`
          ctx.lineWidth = Math.max(4, 22 * life)
          ctx.beginPath()
          ctx.moveTo(p0.x, p0.y)
          ctx.lineTo(p1.x, p1.y)
          ctx.stroke()

          // Pass B: Vivid colored mid-beam
          ctx.strokeStyle = `rgba(${rgbStr}, ${(life * 0.72).toFixed(3)})`
          ctx.lineWidth = Math.max(2, 9 * life)
          ctx.beginPath()
          ctx.moveTo(p0.x, p0.y)
          ctx.lineTo(p1.x, p1.y)
          ctx.stroke()

          // Pass C: White-hot inner laser core
          ctx.strokeStyle = `rgba(255, 255, 255, ${(life * 0.92).toFixed(3)})`
          ctx.lineWidth = Math.max(0.8, 3.2 * life)
          ctx.beginPath()
          ctx.moveTo(p0.x, p0.y)
          ctx.lineTo(p1.x, p1.y)
          ctx.stroke()
        }
      }

      // 3. Laser emitter head (always visible when hovering in dot/halo/comet!)
      const head =
        cursorRef.current ??
        (pts.length > 0 ? { x: pts[pts.length - 1].x, y: pts[pts.length - 1].y } : null)

      if (head) {
        const pulse = 1 + Math.sin(now * 0.008) * 0.08
        const outerR = laserMode === 'halo' ? 30 * pulse : 18
        const grad = ctx.createRadialGradient(head.x, head.y, 1, head.x, head.y, outerR)
        grad.addColorStop(0, `rgba(255, 255, 255, 0.98)`)
        grad.addColorStop(0.24, `rgba(${rgbStr}, 0.92)`)
        grad.addColorStop(0.55, `rgba(${rgbStr}, 0.28)`)
        grad.addColorStop(1, `rgba(${rgbStr}, 0)`)

        ctx.fillStyle = grad
        ctx.beginPath()
        ctx.arc(head.x, head.y, outerR, 0, Math.PI * 2)
        ctx.fill()

        if (laserMode === 'halo') {
          ctx.strokeStyle = `rgba(${rgbStr}, 0.85)`
          ctx.lineWidth = 2.2
          ctx.beginPath()
          ctx.arc(head.x, head.y, 24 * pulse, 0, Math.PI * 2)
          ctx.stroke()
        }

        // Crisp glowing pin tip
        ctx.fillStyle = '#ffffff'
        ctx.beginPath()
        ctx.arc(head.x, head.y, pointerDownRef.current ? 4.2 : 3.2, 0, Math.PI * 2)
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

  const pushEventPoints = (e: React.PointerEvent<HTMLCanvasElement>, addTrail: boolean) => {
    const rect = e.currentTarget.getBoundingClientRect()
    const now = performance.now()
    const coalesced = e.nativeEvent.getCoalescedEvents?.() ?? [e.nativeEvent]
    for (const ce of coalesced) {
      const x = ce.clientX - rect.left
      const y = ce.clientY - rect.top
      cursorRef.current = { x, y }
      if (addTrail) {
        const last = pointsRef.current[pointsRef.current.length - 1]
        if (!last || Math.hypot(x - last.x, y - last.y) >= 1.5) {
          pointsRef.current.push({ x, y, t: now })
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
        ripplesRef.current.push({ x, y, t: performance.now() })
        pointsRef.current.push({ x, y, t: performance.now() })
      }}
      onPointerMove={(e) => {
        pushEventPoints(e, pointerDownRef.current && laserMode === 'comet')
      }}
      onPointerUp={() => {
        pointerDownRef.current = false
      }}
      onPointerLeave={() => {
        if (!pointerDownRef.current) cursorRef.current = null
      }}
      className="absolute inset-0 z-30 h-full w-full cursor-none"
      style={{ touchAction: 'none' }}
    />
  )
}
