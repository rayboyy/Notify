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

const TRAIL_LIFETIME_MS = 950

export function LaserOverlay({ width, height }: LaserOverlayProps) {
  const activeTool = useToolStore((s) => s.activeTool)
  const laserMode = useToolStore((s) => s.laserMode)
  const laserColor = useToolStore((s) => s.laserColor)

  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const pointsRef = useRef<LaserPoint[]>([])
  const pointerDownRef = useRef(false)
  const rafRef = useRef<number | null>(null)

  const isActive = activeTool === 'laser'

  useEffect(() => {
    if (!isActive) {
      pointsRef.current = []
      return
    }

    const canvas = canvasRef.current
    if (!canvas) return
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    canvas.width = Math.max(1, Math.round(width * dpr))
    canvas.height = Math.max(1, Math.round(height * dpr))

    const renderFrame = () => {
      const ctx = canvas.getContext('2d')
      if (!ctx) return
      const now = performance.now()
      pointsRef.current = pointsRef.current.filter((p) => now - p.t < TRAIL_LIFETIME_MS)

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, width, height)

      const pts = pointsRef.current
      if (pts.length > 0) {
        if (laserMode === 'comet' && pts.length > 1) {
          for (let i = 1; i < pts.length; i++) {
            const p0 = pts[i - 1]
            const p1 = pts[i]
            const life = 1 - (now - p1.t) / TRAIL_LIFETIME_MS
            if (life <= 0) continue
            ctx.save()
            ctx.strokeStyle = laserColor
            ctx.shadowColor = laserColor
            ctx.shadowBlur = 12
            ctx.globalAlpha = life * 0.9
            ctx.lineWidth = Math.max(1.5, 6 * life)
            ctx.lineCap = 'round'
            ctx.beginPath()
            ctx.moveTo(p0.x, p0.y)
            ctx.lineTo(p1.x, p1.y)
            ctx.stroke()
            ctx.restore()
          }
        }

        const head = pts[pts.length - 1]
        const headLife = Math.max(0, 1 - (now - head.t) / TRAIL_LIFETIME_MS)
        ctx.save()
        ctx.fillStyle = laserColor
        ctx.shadowColor = laserColor
        ctx.shadowBlur = laserMode === 'halo' ? 24 : 14
        ctx.globalAlpha = headLife

        if (laserMode === 'halo') {
          ctx.strokeStyle = laserColor
          ctx.lineWidth = 2.5
          ctx.beginPath()
          ctx.arc(head.x, head.y, 18, 0, Math.PI * 2)
          ctx.stroke()
        }

        ctx.beginPath()
        ctx.arc(head.x, head.y, 5, 0, Math.PI * 2)
        ctx.fill()
        ctx.fillStyle = '#ffffff'
        ctx.beginPath()
        ctx.arc(head.x, head.y, 2, 0, Math.PI * 2)
        ctx.fill()
        ctx.restore()
      }

      rafRef.current = requestAnimationFrame(renderFrame)
    }

    rafRef.current = requestAnimationFrame(renderFrame)
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current)
    }
  }, [height, isActive, laserColor, laserMode, width])

  if (!isActive) return null

  const pushPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    pointsRef.current.push({
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
      t: performance.now()
    })
  }

  return (
    <canvas
      ref={canvasRef}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId)
        pointerDownRef.current = true
        pushPoint(e)
      }}
      onPointerMove={(e) => {
        if (pointerDownRef.current || laserMode === 'dot') {
          pushPoint(e)
        }
      }}
      onPointerUp={() => {
        pointerDownRef.current = false
      }}
      className="absolute inset-0 z-30 h-full w-full cursor-none"
      style={{ touchAction: 'none' }}
    />
  )
}
