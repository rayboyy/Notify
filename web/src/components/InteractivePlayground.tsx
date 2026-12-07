import { useEffect, useMemo, useRef, useState } from 'react'
import getStroke from 'perfect-freehand'
import katex from 'katex'
import {
  PenTool,
  Highlighter,
  Eraser,
  Undo2,
  Trash2,
  Sun,
  Moon,
  Sigma,
  Sparkles
} from 'lucide-react'

type ToolKind = 'fountain' | 'ballpoint' | 'highlighter' | 'eraser'
type TemplateKind = 'hex-chem' | 'cornell' | 'ruled' | 'dot-grid'

interface DemoStroke {
  id: string
  tool: Exclude<ToolKind, 'eraser'>
  color: string
  size: number
  isPen?: boolean
  points: [number, number, number][]
}

const SWATCHES = ['#c4a7f7', '#38bdf8', '#f43f5e', '#34d399', '#facc15', '#f4f4f7']

const FORMULA_PRESETS = [
  {
    label: 'Redox Chemistry',
    tex: String.raw`\ce{Zn(s) + Cu^{2+}(aq) -> Zn^{2+}(aq) + Cu(s)}`
  },
  {
    label: 'Gaussian Integral',
    tex: String.raw`\int_{-\infty}^{\infty} e^{-x^2}\,dx = \sqrt{\pi}`
  },
  {
    label: 'Schrödinger Eq.',
    tex: String.raw`i\hbar\frac{\partial}{\partial t}\Psi(\mathbf{r},t) = \hat{H}\Psi(\mathbf{r},t)`
  },
  {
    label: 'Equilibrium',
    tex: String.raw`\ce{N2(g) + 3H2(g) <=> 2NH3(g)} \quad \Delta H^\circ = -92.4\text{ kJ}`
  }
]

function getSvgPathFromStroke(stroke: number[][]): string {
  if (!stroke.length) return ''
  const d = stroke.reduce(
    (acc, [x0, y0], i, arr) => {
      const [x1, y1] = arr[(i + 1) % arr.length]
      acc.push(x0, y0, (x0 + x1) / 2, (y0 + y1) / 2)
      return acc
    },
    ['M', ...stroke[0], 'Q'] as (string | number)[]
  )
  d.push('Z')
  return d.join(' ')
}

function drawTemplate(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  template: TemplateKind,
  darkPaper: boolean
) {
  ctx.fillStyle = darkPaper ? '#15161e' : '#fbfaf6'
  ctx.fillRect(0, 0, w, h)

  const lineColor = darkPaper ? 'rgba(255,255,255,0.08)' : 'rgba(24,24,27,0.09)'
  const accentLine = darkPaper ? 'rgba(196,167,247,0.28)' : 'rgba(124,58,237,0.22)'
  ctx.strokeStyle = lineColor
  ctx.fillStyle = darkPaper ? 'rgba(255,255,255,0.16)' : 'rgba(24,24,27,0.18)'
  ctx.lineWidth = 1

  if (template === 'dot-grid') {
    for (let y = 24; y < h; y += 24) {
      for (let x = 24; x < w; x += 24) {
        ctx.beginPath()
        ctx.arc(x, y, 1.2, 0, Math.PI * 2)
        ctx.fill()
      }
    }
    return
  }

  if (template === 'ruled') {
    for (let y = 36; y < h; y += 28) {
      ctx.beginPath()
      ctx.moveTo(0, y)
      ctx.lineTo(w, y)
      ctx.stroke()
    }
    ctx.strokeStyle = accentLine
    ctx.beginPath()
    ctx.moveTo(64, 0)
    ctx.lineTo(64, h)
    ctx.stroke()
    return
  }

  if (template === 'cornell') {
    // Header line
    ctx.strokeStyle = accentLine
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.moveTo(0, 56)
    ctx.lineTo(w, 56)
    ctx.moveTo(w * 0.28, 56)
    ctx.lineTo(w * 0.28, h - 68)
    ctx.moveTo(0, h - 68)
    ctx.lineTo(w, h - 68)
    ctx.stroke()

    ctx.strokeStyle = lineColor
    ctx.lineWidth = 1
    for (let y = 84; y < h - 68; y += 26) {
      ctx.beginPath()
      ctx.moveTo(w * 0.28 + 10, y)
      ctx.lineTo(w - 16, y)
      ctx.stroke()
    }
    return
  }

  // Organic Chem Hex Grid
  const r = 20
  const dx = r * Math.sqrt(3)
  const dy = r * 1.5
  for (let row = -1; row * dy < h + r; row++) {
    for (let col = -1; col * dx < w + dx; col++) {
      const cx = col * dx + (row % 2 === 0 ? 0 : dx / 2)
      const cy = row * dy
      ctx.beginPath()
      for (let i = 0; i < 6; i++) {
        const angle = (Math.PI / 3) * i - Math.PI / 6
        const px = cx + r * Math.cos(angle)
        const py = cy + r * Math.sin(angle)
        if (i === 0) ctx.moveTo(px, py)
        else ctx.lineTo(px, py)
      }
      ctx.closePath()
      ctx.stroke()
    }
  }
}

export function InteractivePlayground() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const [tool, setTool] = useState<ToolKind>('fountain')
  const [color, setColor] = useState<string>('#c4a7f7')
  const [template, setTemplate] = useState<TemplateKind>('hex-chem')
  const [darkPaper, setDarkPaper] = useState<boolean>(true)
  const [strokes, setStrokes] = useState<DemoStroke[]>([
    {
      id: 'welcome-1',
      tool: 'fountain',
      color: '#c4a7f7',
      size: 5,
      points: [
        [86, 128, 0.4],
        [114, 96, 0.7],
        [152, 108, 0.8],
        [192, 84, 0.6],
        [236, 118, 0.75],
        [286, 94, 0.5]
      ]
    },
    {
      id: 'welcome-hl',
      tool: 'highlighter',
      color: '#facc15',
      size: 18,
      points: [
        [76, 152, 0.5],
        [185, 152, 0.5],
        [296, 152, 0.5]
      ]
    }
  ])
  const [activeStroke, setActiveStroke] = useState<DemoStroke | null>(null)
  const [texInput, setTexInput] = useState<string>(FORMULA_PRESETS[0].tex)

  const renderedKatex = useMemo(() => {
    try {
      return {
        html: katex.renderToString(texInput, {
          throwOnError: false,
          displayMode: true,
          trust: false
        }),
        error: null
      }
    } catch (err) {
      return { html: '', error: err instanceof Error ? err.message : 'Invalid LaTeX' }
    }
  }, [texInput])

  // Render canvas whenever strokes, activeStroke, template, or darkPaper change
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const rect = canvas.getBoundingClientRect()
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    const width = Math.max(300, Math.floor(rect.width))
    const height = Math.max(260, Math.floor(rect.height))

    if (canvas.width !== width * dpr || canvas.height !== height * dpr) {
      canvas.width = width * dpr
      canvas.height = height * dpr
    }

    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    drawTemplate(ctx, width, height, template, darkPaper)

    const all = activeStroke ? [...strokes, activeStroke] : strokes
    for (const st of all) {
      ctx.save()
      if (st.tool === 'highlighter') {
        ctx.globalAlpha = darkPaper ? 0.34 : 0.42
        ctx.globalCompositeOperation = darkPaper ? 'screen' : 'multiply'
      }
      const outline = getStroke(st.points, {
        size: st.size,
        thinning: st.tool === 'fountain' ? 0.65 : st.tool === 'ballpoint' ? 0.2 : 0.05,
        smoothing: 0.6,
        streamline: 0.55,
        simulatePressure: !st.isPen
      })
      const path = new Path2D(getSvgPathFromStroke(outline))
      ctx.fillStyle = st.color
      ctx.fill(path)
      ctx.restore()
    }
  }, [strokes, activeStroke, template, darkPaper])

  const getLocalPoint = (
    e: PointerEvent | React.PointerEvent<HTMLCanvasElement>,
    rect: DOMRect
  ): [number, number, number] => {
    const isPen = e.pointerType === 'pen'
    const rawP = e.pressure > 0 ? e.pressure : 0.5
    const p = isPen ? Math.max(0.08, Math.min(1, Math.pow(rawP, 0.85))) : 0.5
    return [e.clientX - rect.left, e.clientY - rect.top, p]
  }

  const eraseAt = (x: number, y: number) => {
    setStrokes((prev) =>
      prev.filter(
        (st) => !st.points.some(([px, py]) => Math.hypot(px - x, py - y) < 18)
      )
    )
  }

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const isTailEraser = e.pointerType === 'pen' && (e.button === 5 || (e.buttons & 32) !== 0)
    if (e.button !== 0 && !isTailEraser) return
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    const rect = e.currentTarget.getBoundingClientRect()
    const pt = getLocalPoint(e, rect)
    if (tool === 'eraser' || isTailEraser) {
      eraseAt(pt[0], pt[1])
      return
    }
    const size = tool === 'highlighter' ? 18 : tool === 'fountain' ? 5.5 : 3.2
    setActiveStroke({
      id: `s-${Date.now()}`,
      tool,
      color,
      size,
      isPen: e.pointerType === 'pen',
      points: [pt]
    })
  }

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.buttons === 0) return
    const rect = e.currentTarget.getBoundingClientRect()
    const isTailEraser = e.pointerType === 'pen' && (e.buttons & 32) !== 0
    const coalesced = e.nativeEvent.getCoalescedEvents?.()
    const samples = coalesced && coalesced.length > 0 ? coalesced : [e.nativeEvent]
    if (tool === 'eraser' || isTailEraser) {
      for (const ev of samples) {
        const pt = getLocalPoint(ev, rect)
        eraseAt(pt[0], pt[1])
      }
      return
    }
    const nextPts = samples.map((ev) => getLocalPoint(ev, rect))
    setActiveStroke((prev) => (prev ? { ...prev, points: [...prev.points, ...nextPts] } : null))
  }

  const handlePointerUp = () => {
    if (activeStroke && activeStroke.points.length > 0) {
      setStrokes((prev) => [...prev, activeStroke])
    }
    setActiveStroke(null)
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[1.35fr_1fr] gap-6 items-stretch">
      {/* Left: Live Ink Canvas */}
      <div
        className="flex flex-col rounded-2xl overflow-hidden"
        style={{
          backgroundColor: 'var(--bg-surface)',
          border: '1px solid var(--border-strong)'
        }}
      >
        {/* Canvas Toolbar */}
        <div
          className="flex flex-wrap items-center justify-between gap-2 px-4 py-3"
          style={{ borderBottom: '1px solid var(--border-subtle)', backgroundColor: 'var(--bg-elevated)' }}
        >
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'fountain', label: 'Fountain', icon: PenTool },
                { id: 'ballpoint', label: 'Ballpoint', icon: PenTool },
                { id: 'highlighter', label: 'Highlight', icon: Highlighter },
                { id: 'eraser', label: 'Eraser', icon: Eraser }
              ] as const
            ).map((item) => {
              const Icon = item.icon
              const active = tool === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTool(item.id)}
                  className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer"
                  style={{
                    backgroundColor: active ? 'var(--accent)' : 'transparent',
                    color: active ? 'var(--accent-fg)' : 'var(--text-secondary)'
                  }}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{item.label}</span>
                </button>
              )
            })}
          </div>

          <div className="flex items-center gap-1.5">
            {SWATCHES.map((swatch) => (
              <button
                key={swatch}
                type="button"
                aria-label={`Ink color ${swatch}`}
                onClick={() => {
                  setColor(swatch)
                  if (tool === 'eraser') setTool('fountain')
                }}
                className="h-5 w-5 rounded-full transition-transform hover:scale-110 cursor-pointer"
                style={{
                  backgroundColor: swatch,
                  outline: color === swatch ? '2px solid var(--accent)' : '1px solid rgba(255,255,255,0.2)',
                  outlineOffset: '2px'
                }}
              />
            ))}
          </div>
        </div>

        {/* Drawing Surface */}
        <div className="relative flex-1 min-h-[310px]">
          <canvas
            ref={canvasRef}
            onContextMenu={(e) => e.preventDefault()}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            style={{ touchAction: 'none' }}
            className="block h-[310px] w-full touch-none cursor-crosshair"
          />
          <div
            className="pointer-events-none absolute left-3 top-3 rounded-full px-2.5 py-1 text-[11px] font-medium"
            style={{
              backgroundColor: darkPaper ? 'rgba(15,15,19,0.72)' : 'rgba(255,255,255,0.84)',
              color: darkPaper ? '#d4d4d8' : '#3f3f46',
              border: '1px solid var(--border-subtle)'
            }}
          >
            Draw with mouse, trackpad, or stylus
          </div>
        </div>

        {/* Template & Paper Actions Footer */}
        <div
          className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs"
          style={{ borderTop: '1px solid var(--border-subtle)', backgroundColor: 'var(--bg-elevated)' }}
        >
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'hex-chem', label: 'Chem Hex' },
                { id: 'cornell', label: 'Cornell' },
                { id: 'ruled', label: 'Ruled' },
                { id: 'dot-grid', label: 'Dot Grid' }
              ] as const
            ).map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() => setTemplate(tpl.id)}
                className="rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer"
                style={{
                  backgroundColor: template === tpl.id ? 'var(--accent-soft)' : 'transparent',
                  color: template === tpl.id ? 'var(--accent)' : 'var(--text-muted)'
                }}
              >
                {tpl.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setDarkPaper((v) => !v)}
              className="flex items-center gap-1 rounded-md px-2 py-1 text-[11px] cursor-pointer"
              style={{ backgroundColor: 'var(--bg-hover)', color: 'var(--text-secondary)' }}
            >
              {darkPaper ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
              {darkPaper ? 'Light Paper' : 'Dark Paper'}
            </button>
            <button
              type="button"
              onClick={() => setStrokes((prev) => prev.slice(0, -1))}
              className="rounded-md p-1.5 cursor-pointer"
              title="Undo stroke"
              style={{ backgroundColor: 'var(--bg-hover)', color: 'var(--text-secondary)' }}
            >
              <Undo2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setStrokes([])}
              className="rounded-md p-1.5 cursor-pointer"
              title="Clear canvas"
              style={{ backgroundColor: 'var(--bg-hover)', color: 'var(--text-secondary)' }}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Right: Live Offline KaTeX + mhchem Sandbox */}
      <div
        className="flex flex-col justify-between rounded-2xl p-5"
        style={{
          backgroundColor: 'var(--bg-surface)',
          border: '1px solid var(--border-strong)'
        }}
      >
        <div>
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2 text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
              <Sigma className="h-4 w-4" style={{ color: 'var(--accent)' }} />
              Live KaTeX &amp; mhchem Sandbox
            </div>
            <span
              className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium"
              style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
            >
              <Sparkles className="h-3 w-3" /> 100% Offline
            </span>
          </div>

          <p className="text-xs leading-relaxed mb-4" style={{ color: 'var(--text-secondary)' }}>
            Type any LaTeX math or <code className="font-mono">\ce&#123;...&#125;</code> chemistry equation below—the
            exact same offline KaTeX engine bundled inside Notify Desktop.
          </p>

          {/* Preset pills */}
          <div className="flex flex-wrap gap-1.5 mb-3">
            {FORMULA_PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => setTexInput(preset.tex)}
                className="rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer"
                style={{
                  backgroundColor: texInput === preset.tex ? 'var(--accent)' : 'var(--bg-elevated)',
                  color: texInput === preset.tex ? 'var(--accent-fg)' : 'var(--text-secondary)'
                }}
              >
                {preset.label}
              </button>
            ))}
          </div>

          {/* Editable LaTeX input */}
          <textarea
            value={texInput}
            onChange={(e) => setTexInput(e.target.value)}
            rows={3}
            spellCheck={false}
            aria-label="LaTeX or mhchem expression"
            className="w-full rounded-xl p-3 font-mono text-xs resize-none focus:outline-none"
            style={{
              backgroundColor: 'var(--bg-canvas)',
              color: 'var(--text-primary)',
              border: '1px solid var(--border-subtle)'
            }}
          />
        </div>

        {/* Live Rendered Output */}
        <div
          className="mt-4 flex min-h-[112px] items-center justify-center overflow-x-auto rounded-xl p-4"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            border: '1px solid var(--border-subtle)',
            color: 'var(--text-primary)'
          }}
        >
          {renderedKatex.error ? (
            <span className="text-xs text-rose-400">{renderedKatex.error}</span>
          ) : (
            <div dangerouslySetInnerHTML={{ __html: renderedKatex.html }} />
          )}
        </div>
      </div>
    </div>
  )
}
