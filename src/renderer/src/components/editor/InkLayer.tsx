import { useEffect, useRef, useState } from 'react'
import type { InkPoint, Stroke } from '@shared/schemas'
import {
  computePointsBBox,
  doesCircleHitStroke,
  quantizePoints,
  recognizeHeldShape,
  splitStrokeByEraser
} from '@shared/geometry'
import { drawStrokeOnContext, PEN_PROFILES } from '@renderer/lib/inkEngine'
import { useToolStore } from '@renderer/stores/toolStore'
import { useAnnotationStore } from '@renderer/stores/annotationStore'

interface InkLayerProps {
  pageId: string
  widthPt: number
  heightPt: number
  zoom: number
  isDarkPaper: boolean
}

function makeStrokeId(): string {
  return `st_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`
}

export function InkLayer({ pageId, widthPt, heightPt, zoom, isDarkPaper }: InkLayerProps) {
  const committedCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const liveCanvasRef = useRef<HTMLCanvasElement | null>(null)

  const activeTool = useToolStore((s) => s.activeTool)
  const eraserSize = useToolStore((s) => s.eraserSize)
  const stylusOnly = useToolStore((s) => s.stylusOnly)

  const pageData = useAnnotationStore((s) => s.pages[pageId])
  const ensurePageLoaded = useAnnotationStore((s) => s.ensurePageLoaded)
  const addStroke = useAnnotationStore((s) => s.addStroke)
  const replacePageStrokes = useAnnotationStore((s) => s.replacePageStrokes)

  // Live transient drawing refs (zero React re-renders during 240Hz pointermove!)
  const activeStrokeRef = useRef<Stroke | null>(null)
  const activePointerIdRef = useRef<number | null>(null)
  const isErasingRef = useRef(false)
  const eraseWorkingStrokesRef = useRef<Stroke[] | null>(null)
  const eraseDidMutateRef = useRef(false)
  const holdTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const lastHoldOriginRef = useRef<[number, number] | null>(null)

  const [eraserCursor, setEraserCursor] = useState<{ x: number; y: number } | null>(null)

  // Lazy load page annotations on mount
  useEffect(() => {
    void ensurePageLoaded(pageId)
  }, [ensurePageLoaded, pageId])

  const dpr = Math.min(window.devicePixelRatio || 1, 2.5)
  const cssW = Math.max(1, Math.round(widthPt * zoom))
  const cssH = Math.max(1, Math.round(heightPt * zoom))
  const backingW = Math.max(1, Math.round(cssW * dpr))
  const backingH = Math.max(1, Math.round(cssH * dpr))

  // Redraw Layer 2 (Committed Ink Canvas) when strokes or zoom change
  const redrawCommitted = (overrideStrokes?: Stroke[]) => {
    const canvas = committedCanvasRef.current
    if (!canvas) return
    if (canvas.width !== backingW || canvas.height !== backingH) {
      canvas.width = backingW
      canvas.height = backingH
    }
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    ctx.save()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, backingW, backingH)
    ctx.scale(zoom * dpr, zoom * dpr)

    const strokes = overrideStrokes ?? pageData?.strokes ?? []
    for (const stroke of strokes) {
      drawStrokeOnContext(ctx, stroke, { isLive: false, isDarkPaper })
    }
    ctx.restore()
  }

  useEffect(() => {
    redrawCommitted()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageData?.strokes, backingW, backingH, zoom, dpr, isDarkPaper])

  // Ensure live canvas backing store stays synced with zoom
  useEffect(() => {
    const live = liveCanvasRef.current
    if (!live) return
    live.width = backingW
    live.height = backingH
  }, [backingW, backingH])

  const clearLiveCanvas = () => {
    const live = liveCanvasRef.current
    if (!live) return
    const ctx = live.getContext('2d')
    if (!ctx) return
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, live.width, live.height)
  }

  const drawLiveStroke = (stroke: Stroke) => {
    const live = liveCanvasRef.current
    if (!live) return
    const ctx = live.getContext('2d')
    if (!ctx) return
    ctx.save()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, live.width, live.height)
    ctx.scale(zoom * dpr, zoom * dpr)
    drawStrokeOnContext(ctx, stroke, { isLive: true, isDarkPaper })
    ctx.restore()
  }

  const getCanonicalPoint = (e: PointerEvent | React.PointerEvent): InkPoint => {
    const live = liveCanvasRef.current!
    const rect = live.getBoundingClientRect()
    const x = (e.clientX - rect.left) / zoom
    const y = (e.clientY - rect.top) / zoom
    const toolState = useToolStore.getState()
    const pressure =
      toolState.penPressure && e.pointerType === 'pen' && e.pressure > 0 ? e.pressure : 0.5
    return [x, y, pressure]
  }

  const applyEraserAt = (cx: number, cy: number) => {
    const toolState = useToolStore.getState()
    const current = eraseWorkingStrokesRef.current ?? [...(pageData?.strokes ?? [])]
    const radius = toolState.eraserSize / 2
    const next: Stroke[] = []
    let mutated = false

    for (const stroke of current) {
      // Respect Noteastic-style granular eraser filter checkboxes
      const isHighlighter = stroke.tool === 'highlighter'
      if (toolState.eraserMode === 'highlighter-only' && !isHighlighter) {
        next.push(stroke)
        continue
      }
      if (isHighlighter && !toolState.eraseHighlighter) {
        next.push(stroke)
        continue
      }
      if (!isHighlighter && !toolState.erasePen) {
        next.push(stroke)
        continue
      }

      if (toolState.eraserMode === 'partial') {
        const res = splitStrokeByEraser(stroke, cx, cy, radius)
        if (res.hit) {
          mutated = true
          next.push(...res.replacement)
        } else {
          next.push(stroke)
        }
      } else {
        if (doesCircleHitStroke(cx, cy, radius, stroke)) {
          mutated = true
        } else {
          next.push(stroke)
        }
      }
    }

    if (mutated) {
      eraseWorkingStrokesRef.current = next
      eraseDidMutateRef.current = true
      redrawCommitted(next)
    }
  }

  const clearHoldTimer = () => {
    if (holdTimerRef.current) {
      clearTimeout(holdTimerRef.current)
      holdTimerRef.current = null
    }
  }

  const scheduleHoldToShape = (x: number, y: number) => {
    const toolState = useToolStore.getState()
    if (!toolState.holdToShape || activeTool !== 'pen') return

    const origin = lastHoldOriginRef.current
    if (!origin || Math.hypot(x - origin[0], y - origin[1]) > 3.5) {
      lastHoldOriginRef.current = [x, y]
      clearHoldTimer()
      holdTimerRef.current = setTimeout(() => {
        const st = activeStrokeRef.current
        if (!st || st.points.length < 8) return
        const recognized = recognizeHeldShape(st.points)
        if (recognized) {
          st.points = recognized.points
          st.bbox = computePointsBBox(recognized.points, st.size)
          drawLiveStroke(st)
        }
      }, 380)
    }
  }

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const toolState = useToolStore.getState()
    if (toolState.activeTool === 'pan') return
    if (e.button !== 0 && e.button !== 5) return
    // True Palm Rejection: ignore finger/palm touch when Stylus Only mode is active
    if (toolState.stylusOnly && e.pointerType === 'touch') return

    // Close open tool flyouts immediately when user starts writing
    if (toolState.openFlyout) {
      toolState.setOpenFlyout(null)
    }

    e.currentTarget.setPointerCapture(e.pointerId)
    activePointerIdRef.current = e.pointerId

    const isTailEraser = e.pointerType === 'pen' && (e.buttons === 32 || e.button === 5)
    const pt = getCanonicalPoint(e)

    if (toolState.activeTool === 'eraser' || isTailEraser) {
      isErasingRef.current = true
      eraseWorkingStrokesRef.current = [...(pageData?.strokes ?? [])]
      eraseDidMutateRef.current = false
      applyEraserAt(pt[0], pt[1])
      return
    }

    const isHighlighter = toolState.activeTool === 'highlighter'
    const preset = isHighlighter ? null : PEN_PROFILES[toolState.penStyle]
    const existingCount = pageData?.strokes.length ?? 0

    const stroke: Stroke = {
      id: makeStrokeId(),
      tool: isHighlighter ? 'highlighter' : toolState.penStyle,
      color: isHighlighter ? toolState.highlighterColor : toolState.activeColor,
      size: isHighlighter ? toolState.highlighterSize : toolState.penSize,
      opacity: isHighlighter ? toolState.highlighterOpacity : toolState.penOpacity,
      thinning: isHighlighter ? 0 : preset?.thinning ?? 0.4,
      smoothing: isHighlighter ? 0.5 : toolState.penSmoothing,
      streamline: isHighlighter ? 0.5 : preset?.streamline ?? 0.5,
      dash: isHighlighter ? 'solid' : toolState.penDash,
      blendMode: isHighlighter ? 'multiply' : 'source-over',
      points: [pt],
      bbox: computePointsBBox([pt], isHighlighter ? toolState.highlighterSize : toolState.penSize),
      zIndex: existingCount
    }

    activeStrokeRef.current = stroke
    lastHoldOriginRef.current = [pt[0], pt[1]]
    drawLiveStroke(stroke)
  }

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const toolState = useToolStore.getState()

    if (toolState.activeTool === 'eraser') {
      const rect = e.currentTarget.getBoundingClientRect()
      setEraserCursor({ x: e.clientX - rect.left, y: e.clientY - rect.top })
    }

    if (activePointerIdRef.current !== e.pointerId) return

    const coalesced = e.nativeEvent.getCoalescedEvents?.() ?? [e.nativeEvent]

    if (isErasingRef.current) {
      for (const ce of coalesced) {
        const pt = getCanonicalPoint(ce)
        applyEraserAt(pt[0], pt[1])
      }
      return
    }

    const stroke = activeStrokeRef.current
    if (!stroke) return

    if (stroke.tool === 'highlighter' && toolState.highlighterStraightLine) {
      const start = stroke.points[0]
      const end = getCanonicalPoint(e)
      const angle = Math.abs((Math.atan2(end[1] - start[1], end[0] - start[0]) * 180) / Math.PI)
      const ey = angle < 8 || angle > 172 ? start[1] : end[1]
      stroke.points = [start, [end[0], ey, 0.5]]
      drawLiveStroke(stroke)
      return
    }

    for (const ce of coalesced) {
      const pt = getCanonicalPoint(ce)
      const prev = stroke.points[stroke.points.length - 1]
      if (!prev || Math.hypot(pt[0] - prev[0], pt[1] - prev[1]) >= 0.75) {
        stroke.points.push(pt)
      }
      scheduleHoldToShape(pt[0], pt[1])
    }

    drawLiveStroke(stroke)
  }

  const finishInteraction = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return
    clearHoldTimer()
    activePointerIdRef.current = null
    lastHoldOriginRef.current = null

    if (isErasingRef.current) {
      isErasingRef.current = false
      if (eraseDidMutateRef.current && eraseWorkingStrokesRef.current) {
        replacePageStrokes(pageId, eraseWorkingStrokesRef.current)
      }
      eraseWorkingStrokesRef.current = null
      eraseDidMutateRef.current = false
      return
    }

    const stroke = activeStrokeRef.current
    activeStrokeRef.current = null
    clearLiveCanvas()

    if (stroke && stroke.points.length > 0) {
      const quantized = quantizePoints(stroke.points)
      const committed: Stroke = {
        ...stroke,
        points: quantized,
        bbox: computePointsBBox(quantized, stroke.size)
      }
      addStroke(pageId, committed)
    }
  }

  const isPanMode = activeTool === 'pan'

  return (
    <div
      className={`absolute inset-0 ${isPanMode ? 'pointer-events-none' : 'pointer-events-auto'}`}
      style={{ touchAction: isPanMode || stylusOnly ? 'auto' : 'none' }}
    >
      {/* Layer 2: Committed Ink Canvas */}
      <canvas
        ref={committedCanvasRef}
        className="pointer-events-none absolute inset-0 h-full w-full"
      />

      {/* Layer 3: Active Live Stroke Canvas */}
      <canvas
        ref={liveCanvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishInteraction}
        onPointerCancel={finishInteraction}
        onPointerLeave={() => setEraserCursor(null)}
        className={`absolute inset-0 h-full w-full ${
          activeTool === 'eraser' ? 'cursor-none' : 'cursor-crosshair'
        }`}
      />

      {/* Live Eraser Ring Cursor */}
      {activeTool === 'eraser' && eraserCursor && (
        <div
          className="pointer-events-none absolute rounded-full border border-[var(--accent)] bg-[var(--accent-soft)]/30"
          style={{
            width: Math.max(8, eraserSize * zoom),
            height: Math.max(8, eraserSize * zoom),
            left: eraserCursor.x,
            top: eraserCursor.y,
            transform: 'translate(-50%, -50%)'
          }}
        />
      )}
    </div>
  )
}
