import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import type { InkPoint, Shape, Stroke } from '@shared/schemas'
import {
  computePointsBBox,
  doesCircleHitStroke,
  quantizePoints,
  recognizeHeldShape,
  splitStrokeByEraser
} from '@shared/geometry'
import { drawStrokeOnContext, invalidateStrokePath, PEN_PROFILES } from '@renderer/lib/inkEngine'
import {
  doesCircleHitShape,
  drawShapeOnContext,
  getShapeBBox,
  isPointInPolygon,
  snapPointToProtractor,
  snapPointToRuler
} from '@renderer/lib/shapeEngine'
import { useToolStore } from '@renderer/stores/toolStore'
import { useAnnotationStore } from '@renderer/stores/annotationStore'
import { useEditorStore } from '@renderer/stores/editorStore'
import { recognizeHandwrittenStrokes } from '@renderer/lib/ocrService'
import { usePageTileRect, type PageTileRect } from '@renderer/lib/viewportCanvas'
import { LassoOverlay, type LassoSelection } from '@renderer/components/objects/LassoOverlay'

interface InkLayerProps {
  pageId: string
  pageIndex: number
  widthPt: number
  heightPt: number
  zoom: number
  isDarkPaper: boolean
  hasSavedAnnotations?: boolean
}

function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '')
  if (clean.length !== 6) return `rgba(196, 167, 247, ${alpha})`
  const r = parseInt(clean.slice(0, 2), 16)
  const g = parseInt(clean.slice(2, 4), 16)
  const b = parseInt(clean.slice(4, 6), 16)
  return `rgba(${r}, ${g}, ${b}, ${alpha})`
}

export function InkLayer({
  pageId,
  pageIndex,
  widthPt,
  heightPt,
  zoom,
  isDarkPaper,
  hasSavedAnnotations = false
}: InkLayerProps) {
  const layerRef = useRef<HTMLDivElement | null>(null)
  const committedCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const liveCanvasRef = useRef<HTMLCanvasElement | null>(null)

  const activeTool = useToolStore((s) => s.activeTool)
  const penSize = useToolStore((s) => s.penSize)
  const highlighterSize = useToolStore((s) => s.highlighterSize)
  const activeColor = useToolStore((s) => s.activeColor)
  const eraserSize = useToolStore((s) => s.eraserSize)
  const setClipboard = useToolStore((s) => s.setClipboard)

  const pageData = useAnnotationStore((s) => s.pages[pageId])
  const ensurePageLoaded = useAnnotationStore((s) => s.ensurePageLoaded)
  const addStroke = useAnnotationStore((s) => s.addStroke)
  const addShape = useAnnotationStore((s) => s.addShape)
  const replacePageElements = useAnnotationStore((s) => s.replacePageElements)
  const mutatePage = useAnnotationStore((s) => s.mutatePage)

  const activeDoc = useEditorStore((s) => s.activeDoc)
  const nextPageRef = activeDoc?.manifest.pages[pageIndex + 1] ?? null

  const activeStrokeRef = useRef<Stroke | null>(null)
  const activeShapeRef = useRef<Shape | null>(null)
  const shapeOriginRef = useRef<[number, number] | null>(null)
  const lassoPointsRef = useRef<Array<[number, number]>>([])

  const activePointerIdRef = useRef<number | null>(null)
  const isErasingRef = useRef(false)
  const isBarrelLassoRef = useRef(false)
  const eraseStrokesRef = useRef<Stroke[] | null>(null)
  const eraseShapesRef = useRef<Shape[] | null>(null)
  const eraseDidMutateRef = useRef(false)
  const holdTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const lastHoldOriginRef = useRef<[number, number] | null>(null)
  const snappedHoldKindRef = useRef<'line' | 'ellipse' | 'rect' | 'triangle' | null>(null)

  const [selection, setSelection] = useState<LassoSelection | null>(null)
  const draggingSelectionRef = useRef(false)
  const eraserCursorRef = useRef<HTMLDivElement | null>(null)
  const penNibCursorRef = useRef<HTMLDivElement | null>(null)
  const cachedRectRef = useRef<DOMRect | null>(null)
  const liveRafRef = useRef<number | null>(null)
  const eraseRafRef = useRef<number | null>(null)
  const renderedStrokesRef = useRef<Stroke[]>([])
  const renderedShapesRef = useRef<Shape[]>([])
  const renderedKeyRef = useRef<string>('')

  useEffect(() => {
    return () => {
      if (liveRafRef.current !== null) cancelAnimationFrame(liveRafRef.current)
      if (eraseRafRef.current !== null) cancelAnimationFrame(eraseRafRef.current)
    }
  }, [])

  // Clear selection when switching away from lasso
  useEffect(() => {
    if (activeTool !== 'lasso' && selection) {
      setSelection(null)
    }
  }, [activeTool, selection])

  // Lazy load page annotations on mount ONLY if the manifest says this page has saved annotations
  // (eliminates hundreds of ENOENT IPC/disk roundtrips while scrolling 300–2,000+ page PDFs!)
  useEffect(() => {
    if (hasSavedAnnotations) {
      void ensurePageLoaded(pageId)
    }
  }, [ensurePageLoaded, hasSavedAnnotations, pageId])

  // Keyboard shortcuts for active Lasso selection (Delete, Ctrl+C, Ctrl+D, Ctrl+V)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        document.activeElement instanceof HTMLInputElement ||
        document.activeElement instanceof HTMLTextAreaElement ||
        (document.activeElement as HTMLElement | null)?.isContentEditable
      ) {
        return
      }
      if (selection && (e.key === 'Delete' || e.key === 'Backspace')) {
        e.preventDefault()
        handleDeleteSelection()
      } else if (selection && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c') {
        e.preventDefault()
        handleCopySelectionVector()
        toast.success('Copied vector selection')
      } else if (selection && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
        e.preventDefault()
        handleDuplicateSelection()
      } else if (
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === 'v' &&
        useEditorStore.getState().currentPageIndex === pageIndex
      ) {
        const clip = useToolStore.getState().clipboard
        if (clip && (clip.strokes.length > 0 || clip.shapes.length > 0)) {
          e.preventDefault()
          const offset = 24
          const pastedStrokes: Stroke[] = clip.strokes.map((st) => {
            const pts: InkPoint[] = st.points.map(([x, y, p]) => [x + offset, y + offset, p])
            return { ...st, id: makeId('st'), points: pts, bbox: computePointsBBox(pts, st.size) }
          })
          const pastedShapes: Shape[] = clip.shapes.map((sh) => ({
            ...sh,
            id: makeId('sh'),
            x: sh.x + offset,
            y: sh.y + offset,
            points: sh.points?.map(([px, py]) => [px + offset, py + offset] as [number, number])
          }))
          mutatePage(pageId, (prev) => ({
            ...prev,
            strokes: [...prev.strokes, ...pastedStrokes],
            shapes: [...prev.shapes, ...pastedShapes]
          }))
          toast.success('Pasted vector elements')
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selection, pageData, pageId, pageIndex])

  const displayW = Math.max(1, Math.round(widthPt * zoom))
  const displayH = Math.max(1, Math.round(heightPt * zoom))
  // Viewport-clipped HiDPI tile: keeps pen, marker, highlighter, and shapes 100% razor-sharp at 200%–500%+ zoom!
  const tile = usePageTileRect(layerRef, displayW, displayH, {
    fullPageMaxEdge: 2560,
    tileMaxEdge: 4096,
    overscanPx: 420,
    hysteresisPx: 120,
    scrollDebounceMs: 65
  })
  const tileRef = useRef(tile)
  tileRef.current = tile

  const backingW = tile.backingWidth
  const backingH = tile.backingHeight
  const canvasRenderKey = `${tile.x},${tile.y},${backingW}x${backingH}@${displayW}x${displayH}@${tile.dpr}@${isDarkPaper ? 1 : 0}`

  const applyTileTransform = (ctx: CanvasRenderingContext2D, t: PageTileRect) => {
    const scaleX = (displayW / Math.max(1, widthPt)) * t.dpr
    const scaleY = (displayH / Math.max(1, heightPt)) * t.dpr
    ctx.setTransform(scaleX, 0, 0, scaleY, -t.x * t.dpr, -t.y * t.dpr)
  }

  const redrawCommitted = (overrideStrokes?: Stroke[], overrideShapes?: Shape[]) => {
    const canvas = committedCanvasRef.current
    if (!canvas) return
    const strokes = overrideStrokes ?? pageData?.strokes ?? []
    const shapes = overrideShapes ?? pageData?.shapes ?? []

    // Zero-GPU-memory fast path: keep unannotated pages at 0x0 backing buffer!
    if (strokes.length === 0 && shapes.length === 0) {
      if (canvas.width !== 0 || canvas.height !== 0) {
        canvas.width = 0
        canvas.height = 0
      }
      if (!overrideStrokes && !overrideShapes) {
        renderedStrokesRef.current = strokes
        renderedShapesRef.current = shapes
        renderedKeyRef.current = canvasRenderKey
      }
      return
    }

    const t = tileRef.current
    if (canvas.width !== t.backingWidth || canvas.height !== t.backingHeight) {
      canvas.width = t.backingWidth
      canvas.height = t.backingHeight
    }
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    ctx.save()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, t.backingWidth, t.backingHeight)
    applyTileTransform(ctx, t)

    const hideSel = draggingSelectionRef.current && selection
    const hiddenStrokeSet = hideSel ? new Set(selection.strokeIds) : null
    const hiddenShapeSet = hideSel ? new Set(selection.shapeIds) : null

    // Spatial culling when zoomed into a clipped tile for ultra-fast redraws
    const invScaleX = widthPt / Math.max(1, displayW)
    const invScaleY = heightPt / Math.max(1, displayH)
    const cullPad = 16
    const tileMinX = t.x * invScaleX - cullPad
    const tileMinY = t.y * invScaleY - cullPad
    const tileMaxX = (t.x + t.width) * invScaleX + cullPad
    const tileMaxY = (t.y + t.height) * invScaleY + cullPad

    for (const stroke of strokes) {
      if (hiddenStrokeSet?.has(stroke.id)) continue
      if (
        t.isClipped &&
        (stroke.bbox[2] < tileMinX ||
          stroke.bbox[0] > tileMaxX ||
          stroke.bbox[3] < tileMinY ||
          stroke.bbox[1] > tileMaxY)
      ) {
        continue
      }
      drawStrokeOnContext(ctx, stroke, { isLive: false, isDarkPaper })
    }
    for (const shape of shapes) {
      if (hiddenShapeSet?.has(shape.id)) continue
      drawShapeOnContext(ctx, shape)
    }
    ctx.restore()

    if (!overrideStrokes && !overrideShapes && !hideSel) {
      renderedStrokesRef.current = strokes
      renderedShapesRef.current = shapes
      renderedKeyRef.current = canvasRenderKey
    } else {
      renderedKeyRef.current = ''
    }
  }

  useLayoutEffect(() => {
    const strokes = pageData?.strokes ?? []
    const shapes = pageData?.shapes ?? []
    const prevStrokes = renderedStrokesRef.current
    const prevShapes = renderedShapesRef.current
    const hideSel = draggingSelectionRef.current && selection

    // O(1) incremental append: when a new stroke is committed, draw ONLY that new stroke
    // instead of clearing & redrawing all hundreds/thousands of existing strokes on the page!
    if (
      !hideSel &&
      renderedKeyRef.current === canvasRenderKey &&
      shapes === prevShapes &&
      strokes.length > prevStrokes.length &&
      strokes.length - prevStrokes.length <= 4 &&
      prevStrokes.every((st, i) => strokes[i] === st)
    ) {
      const canvas = committedCanvasRef.current
      const ctx = canvas?.getContext('2d')
      if (canvas && ctx && canvas.width === backingW && canvas.height === backingH) {
        ctx.save()
        applyTileTransform(ctx, tileRef.current)
        for (let i = prevStrokes.length; i < strokes.length; i++) {
          drawStrokeOnContext(ctx, strokes[i], { isLive: false, isDarkPaper })
        }
        ctx.restore()
        renderedStrokesRef.current = strokes
        return
      }
    }

    redrawCommitted()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageData?.strokes, pageData?.shapes, canvasRenderKey])

  useEffect(() => {
    const live = liveCanvasRef.current
    if (!live) return
    // Keep live canvas at 0x0 until an active stroke/shape/lasso actually draws on this page
    if (activeStrokeRef.current) {
      live.width = backingW
      live.height = backingH
      scheduleLiveStrokeDraw()
    } else if (live.width !== 0 || live.height !== 0) {
      live.width = 0
      live.height = 0
    }
  }, [backingW, backingH, tile.x, tile.y])

  const clearLiveCanvas = () => {
    if (liveRafRef.current !== null) {
      cancelAnimationFrame(liveRafRef.current)
      liveRafRef.current = null
    }
    const live = liveCanvasRef.current
    if (!live) return
    if (live.width !== 0 || live.height !== 0) {
      live.width = 0
      live.height = 0
    }
  }

  const scheduleLiveStrokeDraw = () => {
    if (liveRafRef.current !== null) return
    liveRafRef.current = requestAnimationFrame(() => {
      liveRafRef.current = null
      const stroke = activeStrokeRef.current
      const live = liveCanvasRef.current
      if (!stroke || !live) return
      const t = tileRef.current
      if (live.width !== t.backingWidth || live.height !== t.backingHeight) {
        live.width = t.backingWidth
        live.height = t.backingHeight
      }
      const ctx = live.getContext('2d', { alpha: true })
      if (!ctx) return
      ctx.save()
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.clearRect(0, 0, live.width, live.height)
      applyTileTransform(ctx, t)
      drawStrokeOnContext(ctx, stroke, { isLive: true, isDarkPaper })
      ctx.restore()
    })
  }

  const drawLiveStroke = (stroke: Stroke) => {
    activeStrokeRef.current = stroke
    scheduleLiveStrokeDraw()
  }

  const drawLiveShape = (shape: Shape) => {
    const live = liveCanvasRef.current
    if (!live) return
    const t = tileRef.current
    if (live.width !== t.backingWidth || live.height !== t.backingHeight) {
      live.width = t.backingWidth
      live.height = t.backingHeight
    }
    const ctx = live.getContext('2d')
    if (!ctx) return
    ctx.save()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, live.width, live.height)
    applyTileTransform(ctx, t)
    drawShapeOnContext(ctx, shape)
    ctx.restore()
  }

  const drawLiveLasso = (pts: Array<[number, number]>, mode: 'freehand' | 'rect') => {
    const live = liveCanvasRef.current
    if (!live || pts.length < 2) return
    const t = tileRef.current
    if (live.width !== t.backingWidth || live.height !== t.backingHeight) {
      live.width = t.backingWidth
      live.height = t.backingHeight
    }
    const ctx = live.getContext('2d')
    if (!ctx) return
    ctx.save()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, live.width, live.height)
    applyTileTransform(ctx, t)
    ctx.strokeStyle = '#7c3aed'
    ctx.fillStyle = 'rgba(124, 58, 237, 0.12)'
    ctx.lineWidth = 1.5 / zoom
    ctx.setLineDash([5 / zoom, 4 / zoom])
    ctx.beginPath()
    if (mode === 'rect') {
      const [x1, y1] = pts[0]
      const [x2, y2] = pts[pts.length - 1]
      ctx.rect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1))
    } else {
      ctx.moveTo(pts[0][0], pts[0][1])
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1])
      ctx.closePath()
    }
    ctx.fill()
    ctx.stroke()
    ctx.restore()
  }

  const getCanonicalPoint = (e: PointerEvent | React.PointerEvent, allowToolSnap = false): InkPoint => {
    const rect = cachedRectRef.current ?? layerRef.current!.getBoundingClientRect()
    // Map pointer position accurately using live rect dimensions -> canonical pts (exact even mid-zoom!)
    const x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * widthPt
    const y = ((e.clientY - rect.top) / Math.max(1, rect.height)) * heightPt
    const toolState = useToolStore.getState()

    // Full Windows Microsoft Pen Protocol (MPP) / Huion / Wacom pressure + tilt integration
    // Mapped through a natural ink curve (0.44..1.0) so light Huion touches stay plush & smooth!
    let pressure = 0.5
    if (toolState.penPressure && e.pointerType === 'pen' && e.pressure > 0) {
      const shaped = 0.44 + 0.56 * Math.pow(Math.min(1, e.pressure), 0.72)
      const tiltMag = Math.min(1, Math.hypot(e.tiltX || 0, e.tiltY || 0) / 65)
      if (toolState.penStyle === 'pencil' || toolState.penStyle === 'calligraphy') {
        pressure = Math.min(1, shaped * (1 + tiltMag * 0.35))
      } else {
        pressure = shaped
      }
    }
    let pt: InkPoint = [x, y, pressure]

    if (allowToolSnap) {
      if (toolState.ruler.visible) {
        const snapped = snapPointToRuler(pt, toolState.ruler)
        if (snapped.snapped) pt = snapped.point
      }
      if (toolState.protractor.visible) {
        const snapped = snapPointToProtractor(pt, toolState.protractor)
        if (snapped.snapped) pt = snapped.point
      }
    }
    return pt
  }

  const applyEraserAt = (cx: number, cy: number) => {
    const toolState = useToolStore.getState()
    const curStrokes = eraseStrokesRef.current ?? [...(pageData?.strokes ?? [])]
    const curShapes = eraseShapesRef.current ?? [...(pageData?.shapes ?? [])]
    const radius = toolState.eraserSize / 2
    const nextStrokes: Stroke[] = []
    let mutated = false

    for (const stroke of curStrokes) {
      const isHighlighter = stroke.tool === 'highlighter'
      if (toolState.eraserMode === 'highlighter-only' && !isHighlighter) {
        nextStrokes.push(stroke)
        continue
      }
      if (isHighlighter && !toolState.eraseHighlighter) {
        nextStrokes.push(stroke)
        continue
      }
      if (!isHighlighter && !toolState.erasePen) {
        nextStrokes.push(stroke)
        continue
      }

      if (toolState.eraserMode === 'partial') {
        const res = splitStrokeByEraser(stroke, cx, cy, radius)
        if (res.hit) {
          mutated = true
          nextStrokes.push(...res.replacement)
        } else {
          nextStrokes.push(stroke)
        }
      } else {
        if (doesCircleHitStroke(cx, cy, radius, stroke)) {
          mutated = true
        } else {
          nextStrokes.push(stroke)
        }
      }
    }

    const nextShapes: Shape[] = []
    for (const shape of curShapes) {
      const isLineLike =
        shape.shapeType === 'line' ||
        shape.shapeType === 'arrow' ||
        shape.shapeType === 'double-arrow' ||
        shape.shapeType === 'curved-arrow'
      const allowErase =
        toolState.eraserMode !== 'highlighter-only' &&
        (isLineLike ? toolState.eraseLines : toolState.eraseShapes)

      if (allowErase && doesCircleHitShape(cx, cy, radius, shape)) {
        mutated = true
      } else {
        nextShapes.push(shape)
      }
    }

    if (mutated) {
      eraseStrokesRef.current = nextStrokes
      eraseShapesRef.current = nextShapes
      eraseDidMutateRef.current = true
      if (eraseRafRef.current === null) {
        eraseRafRef.current = requestAnimationFrame(() => {
          eraseRafRef.current = null
          if (eraseStrokesRef.current && eraseShapesRef.current) {
            redrawCommitted(eraseStrokesRef.current, eraseShapesRef.current)
          }
        })
      }
    }
  }

  const clearHoldTimer = () => {
    if (holdTimerRef.current) {
      clearTimeout(holdTimerRef.current)
      holdTimerRef.current = null
    }
  }

  const scheduleHoldToShape = (x: number, y: number) => {
    if (snappedHoldKindRef.current !== null) return
    const toolState = useToolStore.getState()
    if (!toolState.holdToShape || activeTool !== 'pen' || toolState.ruler.visible || toolState.protractor.visible) {
      return
    }
    const origin = lastHoldOriginRef.current
    if (!origin || Math.hypot(x - origin[0], y - origin[1]) > 4.5) {
      lastHoldOriginRef.current = [x, y]
      clearHoldTimer()
      holdTimerRef.current = setTimeout(() => {
        const st = activeStrokeRef.current
        if (!st || st.points.length < 6 || snappedHoldKindRef.current !== null) return
        const recognized = recognizeHeldShape(st.points)
        if (recognized) {
          snappedHoldKindRef.current = recognized.kind
          st.points = recognized.points
          st.bbox = computePointsBBox(recognized.points, st.size)
          drawLiveStroke(st)
        }
      }, 360)
    }
  }

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const toolState = useToolStore.getState()
    if (toolState.activeTool === 'pan' || toolState.activeTool === 'laser' || toolState.activeTool === 'text') return

    // Palm Rejection: ignore touch events completely so touch routes to pan/zoom
    if (toolState.stylusOnly && e.pointerType === 'touch') return

    // Stylus Back-End Eraser (button === 5 or buttons & 32) & Side Barrel Button (button === 2 on pen -> temp Lasso)
    const isTailEraser = e.pointerType === 'pen' && (e.button === 5 || (e.buttons & 32) !== 0)
    const isBarrelLasso = e.pointerType === 'pen' && (e.button === 2 || (e.buttons & 2) !== 0)

    if (e.button !== 0 && !isTailEraser && !isBarrelLasso) return

    e.preventDefault()
    if (toolState.openFlyout) toolState.setOpenFlyout(null)
    window.dispatchEvent(new CustomEvent('notify:deselect-objects'))

    cachedRectRef.current = e.currentTarget.getBoundingClientRect()
    e.currentTarget.setPointerCapture(e.pointerId)
    activePointerIdRef.current = e.pointerId

    if (toolState.activeTool === 'eraser' || isTailEraser) {
      const pt = getCanonicalPoint(e, false)
      isErasingRef.current = true
      eraseStrokesRef.current = [...(pageData?.strokes ?? [])]
      eraseShapesRef.current = [...(pageData?.shapes ?? [])]
      eraseDidMutateRef.current = false
      applyEraserAt(pt[0], pt[1])
      return
    }

    if (toolState.activeTool === 'lasso' || isBarrelLasso) {
      isBarrelLassoRef.current = isBarrelLasso
      setSelection(null)
      const pt = getCanonicalPoint(e, false)
      lassoPointsRef.current = [[pt[0], pt[1]]]
      return
    }

    if (toolState.activeTool === 'line' || toolState.activeTool === 'shape') {
      const pt = getCanonicalPoint(e, toolState.activeTool === 'line')
      shapeOriginRef.current = [pt[0], pt[1]]
      const shapeType = toolState.activeTool === 'line' ? 'line' : toolState.shapeType
      const isShapeTool = toolState.activeTool === 'shape'
      const fillHex = toolState.shapeFillColor || toolState.activeColor
      const fillColor =
        isShapeTool && toolState.shapeFillEnabled && toolState.shapeFillOpacity > 0
          ? hexToRgba(fillHex, toolState.shapeFillOpacity)
          : 'transparent'
      const strokeColor =
        !isShapeTool || toolState.shapeBorderEnabled ? toolState.activeColor : 'transparent'

      const shape: Shape = {
        id: makeId('sh'),
        shapeType,
        x: pt[0],
        y: pt[1],
        w: 0,
        h: 0,
        rotation: 0,
        points:
          shapeType === 'line' ||
          shapeType === 'arrow' ||
          shapeType === 'double-arrow' ||
          shapeType === 'curved-arrow'
            ? [
                [pt[0], pt[1]],
                [pt[0], pt[1]]
              ]
            : undefined,
        strokeColor,
        strokeWidth: toolState.shapeStrokeWidth,
        fillColor,
        opacity: 1,
        dash: toolState.shapeDash,
        zIndex: (pageData?.shapes.length ?? 0) + (pageData?.strokes.length ?? 0)
      }
      activeShapeRef.current = shape
      drawLiveShape(shape)
      return
    }

    // Pen or Highlighter (with automatic magnetic Ruler & Protractor snapping!)
    const pt = getCanonicalPoint(e, true)
    const isHighlighter = toolState.activeTool === 'highlighter'
    const preset = isHighlighter ? null : PEN_PROFILES[toolState.penStyle]

    const stroke: Stroke = {
      id: makeId('st'),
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
      zIndex: (pageData?.strokes.length ?? 0) + (pageData?.shapes.length ?? 0)
    }

    activeStrokeRef.current = stroke
    lastHoldOriginRef.current = [pt[0], pt[1]]
    snappedHoldKindRef.current = null
    drawLiveStroke(stroke)
  }

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const toolState = useToolStore.getState()
    const rect = cachedRectRef.current ?? e.currentTarget.getBoundingClientRect()
    const localX = e.clientX - rect.left
    const localY = e.clientY - rect.top

    if (toolState.activeTool === 'eraser' && eraserCursorRef.current) {
      eraserCursorRef.current.style.opacity = '1'
      eraserCursorRef.current.style.transform = `translate3d(${localX}px, ${localY}px, 0) translate(-50%, -50%)`
    } else if (
      (toolState.activeTool === 'pen' || toolState.activeTool === 'highlighter') &&
      penNibCursorRef.current
    ) {
      // Always-visible precision nib dot so Windows Ink / Huion never hides where you are writing!
      penNibCursorRef.current.style.opacity = '1'
      penNibCursorRef.current.style.transform = `translate3d(${localX}px, ${localY}px, 0) translate(-50%, -50%)`
    }

    if (activePointerIdRef.current !== e.pointerId) return

    if (isErasingRef.current) {
      const coalesced = e.nativeEvent.getCoalescedEvents?.() ?? [e.nativeEvent]
      for (const ce of coalesced) {
        const pt = getCanonicalPoint(ce, false)
        applyEraserAt(pt[0], pt[1])
      }
      return
    }

    if (toolState.activeTool === 'lasso' || isBarrelLassoRef.current) {
      const pt = getCanonicalPoint(e, false)
      lassoPointsRef.current.push([pt[0], pt[1]])
      drawLiveLasso(lassoPointsRef.current, toolState.lassoMode)
      return
    }

    if (activeShapeRef.current && shapeOriginRef.current) {
      const [ox, oy] = shapeOriginRef.current
      const pt = getCanonicalPoint(e, toolState.activeTool === 'line')
      let ex = pt[0]
      let ey = pt[1]

      const shape = activeShapeRef.current
      if (shape.points) {
        // Shift snaps line/arrow angles to 15° increments
        if (e.shiftKey) {
          const dist = Math.hypot(ex - ox, ey - oy)
          const snappedAngle = Math.round(Math.atan2(ey - oy, ex - ox) / (Math.PI / 12)) * (Math.PI / 12)
          ex = ox + Math.cos(snappedAngle) * dist
          ey = oy + Math.sin(snappedAngle) * dist
        }
        shape.points = [
          [ox, oy],
          [ex, ey]
        ]
        shape.x = ox
        shape.y = oy
        shape.w = ex - ox
        shape.h = ey - oy
      } else {
        let w = ex - ox
        let h = ey - oy
        if (e.shiftKey) {
          const side = Math.max(Math.abs(w), Math.abs(h))
          w = Math.sign(w || 1) * side
          h = Math.sign(h || 1) * side
        }
        shape.x = ox
        shape.y = oy
        shape.w = w
        shape.h = h
      }

      drawLiveShape(shape)
      return
    }

    const stroke = activeStrokeRef.current
    if (!stroke) return

    // Once Hold-to-Shape has snapped:
    // - Closed shapes (circle, ellipse, rect, triangle) stay 100% locked (zero stray tail/Pac-Man corruption!)
    // - Straight lines smoothly aim their endpoint while you keep holding!
    if (snappedHoldKindRef.current !== null) {
      if (snappedHoldKindRef.current === 'line' && stroke.points.length >= 2) {
        const start = stroke.points[0]
        const end = getCanonicalPoint(e, true)
        let ex = end[0]
        let ey = end[1]
        const angle = Math.abs((Math.atan2(ey - start[1], ex - start[0]) * 180) / Math.PI)
        if (angle < 5 || angle > 175) ey = start[1]
        else if (Math.abs(angle - 90) < 5) ex = start[0]
        const steps = 12
        const linePts: InkPoint[] = []
        for (let i = 0; i <= steps; i++) {
          const t = i / steps
          linePts.push([start[0] + (ex - start[0]) * t, start[1] + (ey - start[1]) * t, 0.5])
        }
        stroke.points = linePts
        stroke.bbox = computePointsBBox(linePts, stroke.size)
        scheduleLiveStrokeDraw()
      }
      return
    }

    if (stroke.tool === 'highlighter' && toolState.highlighterStraightLine) {
      const start = stroke.points[0]
      const end = getCanonicalPoint(e, true)
      const angle = Math.abs((Math.atan2(end[1] - start[1], end[0] - start[0]) * 180) / Math.PI)
      const ey = angle < 8 || angle > 172 ? start[1] : end[1]
      stroke.points = [start, [end[0], ey, 0.5]]
      drawLiveStroke(stroke)
      return
    }

    const coalesced = e.nativeEvent.getCoalescedEvents?.() ?? [e.nativeEvent]
    const isPen = e.pointerType === 'pen'
    // Huion / Wacom styluses: ultra-low-lag tracking (alpha 0.86, minDist 0.7pt) + smooth pressure low-pass!
    // Mouse: gentle stabilization (alpha 0.56, minDist 1.8pt) paired with 2-pass Gaussian B-Spline!
    const smoothAlpha = isPen ? 0.86 : 0.56
    const minDist = isPen ? 0.7 : 1.8

    for (const ce of coalesced) {
      const raw = getCanonicalPoint(ce, true)
      const prev = stroke.points[stroke.points.length - 1]
      if (!prev) {
        stroke.points.push(raw)
        scheduleHoldToShape(raw[0], raw[1])
        continue
      }
      const dist = Math.hypot(raw[0] - prev[0], raw[1] - prev[1])
      if (dist >= minDist) {
        const sx = prev[0] + (raw[0] - prev[0]) * smoothAlpha
        const sy = prev[1] + (raw[1] - prev[1]) * smoothAlpha
        const sp = prev[2] * 0.72 + raw[2] * 0.28
        stroke.points.push([sx, sy, sp])
        scheduleHoldToShape(sx, sy)
      }
    }

    // Always sync live redraws to monitor refresh rate (rAF) so 240Hz styluses never flood the GPU!
    scheduleLiveStrokeDraw()
  }

  const finishInteraction = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return
    clearHoldTimer()
    activePointerIdRef.current = null
    cachedRectRef.current = null
    lastHoldOriginRef.current = null
    snappedHoldKindRef.current = null

    const toolState = useToolStore.getState()
    const wasBarrelLasso = isBarrelLassoRef.current
    isBarrelLassoRef.current = false

    if (isErasingRef.current) {
      isErasingRef.current = false
      if (eraseDidMutateRef.current && eraseStrokesRef.current && eraseShapesRef.current) {
        replacePageElements(pageId, eraseStrokesRef.current, eraseShapesRef.current)
      }
      eraseStrokesRef.current = null
      eraseShapesRef.current = null
      eraseDidMutateRef.current = false
      return
    }

    if (toolState.activeTool === 'lasso' || wasBarrelLasso) {
      const rawPts = lassoPointsRef.current
      lassoPointsRef.current = []
      clearLiveCanvas()
      if (rawPts.length < 2 || !pageData) return

      const polygon: Array<[number, number]> =
        toolState.lassoMode === 'rect'
          ? (() => {
              const [x1, y1] = rawPts[0]
              const [x2, y2] = rawPts[rawPts.length - 1]
              return [
                [Math.min(x1, x2), Math.min(y1, y2)],
                [Math.max(x1, x2), Math.min(y1, y2)],
                [Math.max(x1, x2), Math.max(y1, y2)],
                [Math.min(x1, x2), Math.max(y1, y2)]
              ]
            })()
          : rawPts

      const hitStrokeIds: string[] = []
      const hitShapeIds: string[] = []
      let minX = Infinity
      let minY = Infinity
      let maxX = -Infinity
      let maxY = -Infinity

      const expand = (b: [number, number, number, number]) => {
        if (b[0] < minX) minX = b[0]
        if (b[1] < minY) minY = b[1]
        if (b[2] > maxX) maxX = b[2]
        if (b[3] > maxY) maxY = b[3]
      }

      for (const st of pageData.strokes) {
        const isHL = st.tool === 'highlighter'
        if (isHL && !toolState.lassoHighlighter) continue
        if (!isHL && !toolState.lassoPen) continue
        const cx = (st.bbox[0] + st.bbox[2]) / 2
        const cy = (st.bbox[1] + st.bbox[3]) / 2
        if (
          isPointInPolygon(cx, cy, polygon) ||
          st.points.some(([px, py]) => isPointInPolygon(px, py, polygon))
        ) {
          hitStrokeIds.push(st.id)
          expand(st.bbox)
        }
      }

      if (toolState.lassoShapes) {
        for (const sh of pageData.shapes) {
          const b = getShapeBBox(sh)
          const cx = (b[0] + b[2]) / 2
          const cy = (b[1] + b[3]) / 2
          if (isPointInPolygon(cx, cy, polygon)) {
            hitShapeIds.push(sh.id)
            expand(b)
          }
        }
      }

      if (hitStrokeIds.length > 0 || hitShapeIds.length > 0) {
        if (wasBarrelLasso) {
          toolState.setActiveToolSilent('lasso')
        }
        setSelection({
          strokeIds: hitStrokeIds,
          shapeIds: hitShapeIds,
          bbox: [minX, minY, maxX, maxY]
        })
      }
      return
    }

    if (activeShapeRef.current) {
      const shape = activeShapeRef.current
      activeShapeRef.current = null
      shapeOriginRef.current = null
      clearLiveCanvas()
      if (Math.hypot(shape.w, shape.h) >= 4) {
        addShape(pageId, shape)
      }
      return
    }

    const stroke = activeStrokeRef.current
    activeStrokeRef.current = null
    clearLiveCanvas()
    if (stroke && stroke.points.length > 0) {
      const quantized = quantizePoints(stroke.points)
      addStroke(pageId, {
        ...stroke,
        points: quantized,
        bbox: computePointsBBox(quantized, stroke.size)
      })
    }
  }

  // Lasso Operations
  const handleMoveSelection = (dx: number, dy: number) => {
    if (!selection || !pageData) return
    const nextStrokes = pageData.strokes.map((st) => {
      if (!selection.strokeIds.includes(st.id)) return st
      invalidateStrokePath(st.id)
      const pts: InkPoint[] = st.points.map(([x, y, p]) => [
        Math.round((x + dx) * 100) / 100,
        Math.round((y + dy) * 100) / 100,
        p
      ])
      return { ...st, points: pts, bbox: computePointsBBox(pts, st.size) }
    })
    const nextShapes = pageData.shapes.map((sh) => {
      if (!selection.shapeIds.includes(sh.id)) return sh
      return {
        ...sh,
        x: sh.x + dx,
        y: sh.y + dy,
        points: sh.points?.map(([px, py]) => [px + dx, py + dy] as [number, number])
      }
    })
    replacePageElements(pageId, nextStrokes, nextShapes)
    setSelection({
      ...selection,
      bbox: [
        selection.bbox[0] + dx,
        selection.bbox[1] + dy,
        selection.bbox[2] + dx,
        selection.bbox[3] + dy
      ]
    })
  }

  const handleRecolorSelection = (target: 'pen' | 'highlighter' | 'shape', hex: string) => {
    if (!selection || !pageData) return
    const nextStrokes = pageData.strokes.map((st) => {
      if (!selection.strokeIds.includes(st.id)) return st
      if (target === 'highlighter' && st.tool === 'highlighter') return { ...st, color: hex }
      if (target === 'pen' && st.tool !== 'highlighter') return { ...st, color: hex }
      return st
    })
    const nextShapes = pageData.shapes.map((sh) => {
      if (!selection.shapeIds.includes(sh.id) || target !== 'shape') return sh
      return {
        ...sh,
        strokeColor: hex,
        fillColor: sh.fillColor !== 'transparent' ? hexToRgba(hex, 0.16) : 'transparent'
      }
    })
    replacePageElements(pageId, nextStrokes, nextShapes)
  }

  const handleCopySelectionVector = () => {
    if (!selection || !pageData) return
    setClipboard({
      strokes: pageData.strokes.filter((s) => selection.strokeIds.includes(s.id)),
      shapes: pageData.shapes.filter((s) => selection.shapeIds.includes(s.id))
    })
  }

  const handleDuplicateSelection = () => {
    if (!selection || !pageData) return
    const offset = 20
    const dupStrokes: Stroke[] = pageData.strokes
      .filter((s) => selection.strokeIds.includes(s.id))
      .map((st) => {
        const pts: InkPoint[] = st.points.map(([x, y, p]) => [x + offset, y + offset, p])
        return { ...st, id: makeId('st'), points: pts, bbox: computePointsBBox(pts, st.size) }
      })
    const dupShapes: Shape[] = pageData.shapes
      .filter((s) => selection.shapeIds.includes(s.id))
      .map((sh) => ({
        ...sh,
        id: makeId('sh'),
        x: sh.x + offset,
        y: sh.y + offset,
        points: sh.points?.map(([px, py]) => [px + offset, py + offset] as [number, number])
      }))

    replacePageElements(
      pageId,
      [...pageData.strokes, ...dupStrokes],
      [...pageData.shapes, ...dupShapes]
    )
    setSelection({
      strokeIds: dupStrokes.map((s) => s.id),
      shapeIds: dupShapes.map((s) => s.id),
      bbox: [
        selection.bbox[0] + offset,
        selection.bbox[1] + offset,
        selection.bbox[2] + offset,
        selection.bbox[3] + offset
      ]
    })
  }

  const handleTransferNextPage = async () => {
    if (!selection || !pageData || !nextPageRef) return
    const movingStrokes = pageData.strokes.filter((s) => selection.strokeIds.includes(s.id))
    const movingShapes = pageData.shapes.filter((s) => selection.shapeIds.includes(s.id))
    const remainingStrokes = pageData.strokes.filter((s) => !selection.strokeIds.includes(s.id))
    const remainingShapes = pageData.shapes.filter((s) => !selection.shapeIds.includes(s.id))

    await ensurePageLoaded(nextPageRef.id)
    replacePageElements(pageId, remainingStrokes, remainingShapes)
    mutatePage(nextPageRef.id, (prev) => ({
      ...prev,
      strokes: [...prev.strokes, ...movingStrokes],
      shapes: [...prev.shapes, ...movingShapes]
    }))
    setSelection(null)
    toast.success(`Transferred selection to Page ${pageIndex + 2}`)
  }

  const handleRecognizeOcr = async () => {
    if (!selection || !pageData) return
    const selectedStrokes = pageData.strokes.filter((s) => selection.strokeIds.includes(s.id))
    const toastId = toast.loading('Recognizing handwriting offline...')
    try {
      const text = await recognizeHandwrittenStrokes(selectedStrokes, selection.bbox)
      if (!text) {
        toast.info('No readable text detected in selection', { id: toastId })
        return
      }
      const newTbId = makeId('tb')
      mutatePage(pageId, (prev) => ({
        ...prev,
        textBoxes: [
          ...prev.textBoxes,
          {
            id: newTbId,
            x: Math.round(selection.bbox[0]),
            y: Math.round(selection.bbox[3] + 12),
            w: Math.max(220, Math.round(selection.bbox[2] - selection.bbox[0])),
            h: 64,
            text,
            fontFamily: '"Plus Jakarta Sans Variable", sans-serif',
            fontSize: 16,
            bold: false,
            italic: false,
            underline: false,
            align: 'left',
            color: isDarkPaper ? '#f4f4f6' : '#18181b',
            bgColor: isDarkPaper ? 'rgba(20,20,28,0.85)' : 'rgba(255,255,255,0.92)',
            zIndex: 12
          }
        ]
      }))
      setSelection(null)
      requestAnimationFrame(() => {
        window.dispatchEvent(new CustomEvent('notify:select-object', { detail: { id: newTbId } }))
      })
      toast.success('Converted handwriting to Text Box', { id: toastId, description: text.slice(0, 60) })
    } catch (err) {
      toast.error('Handwriting recognition failed', {
        id: toastId,
        description: err instanceof Error ? err.message : undefined
      })
    }
  }

  const handleDeleteSelection = () => {
    if (!selection || !pageData) return
    replacePageElements(
      pageId,
      pageData.strokes.filter((s) => !selection.strokeIds.includes(s.id)),
      pageData.shapes.filter((s) => !selection.shapeIds.includes(s.id))
    )
    setSelection(null)
  }

  const isPassThrough = activeTool === 'pan' || activeTool === 'laser' || activeTool === 'text'

  return (
    <div
      ref={layerRef}
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finishInteraction}
      onPointerCancel={finishInteraction}
      onPointerLeave={() => {
        if (eraserCursorRef.current) eraserCursorRef.current.style.opacity = '0'
        if (penNibCursorRef.current) penNibCursorRef.current.style.opacity = '0'
      }}
      className={`absolute inset-0 z-10 ${
        isPassThrough
          ? 'pointer-events-none'
          : `pointer-events-auto ${activeTool === 'eraser' ? 'cursor-none' : 'cursor-default'}`
      }`}
      style={{ touchAction: isPassThrough ? 'auto' : 'none' }}
    >
      {/* Layer 2: Committed Ink & Shapes Canvas (viewport-clipped HiDPI at deep zoom) */}
      <canvas
        ref={committedCanvasRef}
        data-layer="committed-ink"
        className="pointer-events-none absolute"
        style={{
          left: tile.x,
          top: tile.y,
          width: tile.width,
          height: tile.height
        }}
      />

      {/* Layer 3: Active Live Stroke / Shape / Lasso Canvas (viewport-clipped HiDPI at deep zoom) */}
      <canvas
        ref={liveCanvasRef}
        data-layer="live-ink"
        className="pointer-events-none absolute"
        style={{
          left: tile.x,
          top: tile.y,
          width: tile.width,
          height: tile.height
        }}
      />

      {/* Always-Visible Precision Pen/Highlighter Nib Cursor (never disappears on Windows Ink / Huion!) */}
      {(activeTool === 'pen' || activeTool === 'highlighter') && (
        <div
          ref={penNibCursorRef}
          className="pointer-events-none absolute left-0 top-0 rounded-full opacity-0"
          style={{
            width: Math.max(
              7,
              Math.min(
                28,
                (activeTool === 'highlighter' ? highlighterSize : penSize) * zoom + 3
              )
            ),
            height: Math.max(
              7,
              Math.min(
                28,
                (activeTool === 'highlighter' ? highlighterSize : penSize) * zoom + 3
              )
            ),
            border: '1.5px solid #18181b',
            boxShadow: '0 0 0 1.25px rgba(255, 255, 255, 0.95)',
            backgroundColor:
              activeTool === 'highlighter' ? 'rgba(250, 204, 21, 0.35)' : activeColor,
            willChange: 'transform'
          }}
        />
      )}

      {/* Crisp Dual-Ring Eraser Circle Cursor (zero React re-renders via direct DOM transform!) */}
      {activeTool === 'eraser' && (
        <div
          ref={eraserCursorRef}
          className="pointer-events-none absolute left-0 top-0 rounded-full opacity-0"
          style={{
            width: Math.max(8, eraserSize * zoom),
            height: Math.max(8, eraserSize * zoom),
            border: '1.75px solid #18181b',
            boxShadow: '0 0 0 1.5px rgba(255, 255, 255, 0.92), inset 0 0 0 1px rgba(255,255,255,0.45)',
            backgroundColor: 'rgba(124, 58, 237, 0.08)',
            willChange: 'transform'
          }}
        />
      )}

      {/* Active Lasso Selection Box + Live Moving Ink Preview + Per-Type Recolor */}
      {selection && pageData && (
        <LassoOverlay
          selection={selection}
          strokes={pageData.strokes}
          shapes={pageData.shapes}
          zoom={zoom}
          isDarkPaper={isDarkPaper}
          canTransferNext={nextPageRef !== null}
          onDragStateChange={(isDragging) => {
            draggingSelectionRef.current = isDragging
            redrawCommitted()
          }}
          onMoveCommit={handleMoveSelection}
          onRecolor={handleRecolorSelection}
          onDuplicate={handleDuplicateSelection}
          onCopyVector={handleCopySelectionVector}
          onRecognizeOcr={() => void handleRecognizeOcr()}
          onTransferNextPage={() => void handleTransferNextPage()}
          onDelete={handleDeleteSelection}
          onClear={() => setSelection(null)}
        />
      )}
    </div>
  )
}
