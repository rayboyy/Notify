import type { PaperTemplate } from '@shared/schemas'

function isDarkPaper(hex: string): boolean {
  const clean = hex.replace('#', '')
  if (clean.length !== 6) return true
  const r = parseInt(clean.slice(0, 2), 16)
  const g = parseInt(clean.slice(2, 4), 16)
  const b = parseInt(clean.slice(4, 6), 16)
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 < 0.5
}

/**
 * Crisp resolution-independent SVG preview of any of Notify's 17 paper templates.
 * Adapts line & margin contrast automatically to the selected paperColor.
 */
export function PaperTemplatePreview({
  template,
  paperColor = '#ffffff',
  className = 'h-full w-full'
}: {
  template: PaperTemplate
  paperColor?: string
  className?: string
}) {
  const dark = isDarkPaper(paperColor)
  const line = dark ? 'rgba(255, 255, 255, 0.24)' : 'rgba(37, 99, 235, 0.26)'
  const lineStrong = dark ? 'rgba(255, 255, 255, 0.42)' : 'rgba(37, 99, 235, 0.45)'
  const margin = dark ? 'rgba(244, 114, 182, 0.65)' : 'rgba(225, 29, 72, 0.58)'
  const dotFill = dark ? 'rgba(255, 255, 255, 0.36)' : 'rgba(37, 99, 235, 0.42)'

  // Standard 100 x 136 A4-ish aspect ratio viewBox
  const W = 100
  const H = 136

  const renderPattern = () => {
    switch (template) {
      case 'blank':
        return null

      case 'ruled-narrow':
      case 'ruled-college':
      case 'ruled-wide': {
        const step = template === 'ruled-narrow' ? 7 : template === 'ruled-wide' ? 14 : 10
        const lines: number[] = []
        for (let y = 18; y <= H - 8; y += step) lines.push(y)
        return (
          <>
            {lines.map((y) => (
              <line key={y} x1={0} y1={y} x2={W} y2={y} stroke={line} strokeWidth={0.9} />
            ))}
            <line x1={18} y1={0} x2={18} y2={H} stroke={margin} strokeWidth={1.1} />
          </>
        )
      }

      case 'cornell': {
        const lines: number[] = []
        for (let y = 30; y <= 104; y += 9.5) lines.push(y)
        return (
          <>
            {lines.map((y) => (
              <line key={y} x1={30} y1={y} x2={W} y2={y} stroke={line} strokeWidth={0.85} />
            ))}
            <line x1={0} y1={22} x2={W} y2={22} stroke={lineStrong} strokeWidth={1.2} />
            <line x1={30} y1={22} x2={30} y2={110} stroke={margin} strokeWidth={1.2} />
            <line x1={0} y1={110} x2={W} y2={110} stroke={lineStrong} strokeWidth={1.2} />
            <line x1={6} y1={120} x2={W - 6} y2={120} stroke={line} strokeWidth={0.85} />
            <line x1={6} y1={128} x2={W - 6} y2={128} stroke={line} strokeWidth={0.85} />
          </>
        )
      }

      case 'separator-margin': {
        const lines: number[] = []
        for (let y = 16; y <= H - 8; y += 10) lines.push(y)
        return (
          <>
            {lines.map((y) => (
              <line key={y} x1={0} y1={y} x2={W} y2={y} stroke={line} strokeWidth={0.85} />
            ))}
            <line x1={74} y1={0} x2={74} y2={H} stroke={margin} strokeWidth={1.25} />
          </>
        )
      }

      case 'separator-split': {
        const lines: number[] = []
        for (let y = 16; y <= H - 8; y += 10) lines.push(y)
        return (
          <>
            {lines.map((y) => (
              <line key={y} x1={0} y1={y} x2={W} y2={y} stroke={line} strokeWidth={0.85} />
            ))}
            <line x1={50} y1={0} x2={50} y2={H} stroke={lineStrong} strokeWidth={1.2} />
          </>
        )
      }

      case 'grid-5mm':
      case 'grid-10mm':
      case 'grid-engineering': {
        const step = template === 'grid-10mm' ? 14 : 8
        const xs: number[] = []
        const ys: number[] = []
        for (let x = step; x < W; x += step) xs.push(x)
        for (let y = step; y < H; y += step) ys.push(y)
        return (
          <>
            {xs.map((x, idx) => (
              <line
                key={`x-${x}`}
                x1={x}
                y1={0}
                x2={x}
                y2={H}
                stroke={template === 'grid-engineering' && (idx + 1) % 4 === 0 ? lineStrong : line}
                strokeWidth={template === 'grid-engineering' && (idx + 1) % 4 === 0 ? 1.1 : 0.8}
              />
            ))}
            {ys.map((y, idx) => (
              <line
                key={`y-${y}`}
                x1={0}
                y1={y}
                x2={W}
                y2={y}
                stroke={template === 'grid-engineering' && (idx + 1) % 4 === 0 ? lineStrong : line}
                strokeWidth={template === 'grid-engineering' && (idx + 1) % 4 === 0 ? 1.1 : 0.8}
              />
            ))}
          </>
        )
      }

      case 'dot-grid': {
        const dots: Array<[number, number]> = []
        for (let y = 12; y <= H - 8; y += 11) {
          for (let x = 10; x <= W - 8; x += 11) {
            dots.push([x, y])
          }
        }
        return (
          <>
            {dots.map(([x, y]) => (
              <circle key={`${x}-${y}`} cx={x} cy={y} r={1.15} fill={dotFill} />
            ))}
          </>
        )
      }

      case 'isometric': {
        const lines: Array<[number, number, number, number]> = []
        const step = 16
        for (let x = -H; x <= W + H; x += step) {
          lines.push([x, 0, x + H * 0.577, H])
          lines.push([x, 0, x - H * 0.577, H])
        }
        for (let y = step; y < H; y += step) {
          lines.push([0, y, W, y])
        }
        return (
          <>
            {lines.map(([x1, y1, x2, y2], i) => (
              <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke={line} strokeWidth={0.75} />
            ))}
          </>
        )
      }

      case 'hex-chem': {
        const r = 10
        const dx = r * Math.sqrt(3)
        const dy = r * 1.5
        const polys: string[] = []
        for (let row = 0; row * dy < H + r; row++) {
          for (let col = 0; col * dx < W + dx; col++) {
            const cx = col * dx + (row % 2 === 0 ? 4 : 4 + dx / 2)
            const cy = row * dy + 4
            const pts: string[] = []
            for (let i = 0; i < 6; i++) {
              const a = (Math.PI / 3) * i - Math.PI / 6
              pts.push(`${(cx + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a)).toFixed(1)}`)
            }
            polys.push(pts.join(' '))
          }
        }
        return (
          <>
            {polys.map((pts, i) => (
              <polygon key={i} points={pts} fill="none" stroke={line} strokeWidth={0.85} />
            ))}
          </>
        )
      }

      case 'columns-2': {
        const lines: number[] = []
        for (let y = 18; y <= H - 10; y += 10) lines.push(y)
        return (
          <>
            {lines.map((y) => (
              <g key={y}>
                <line x1={6} y1={y} x2={46} y2={y} stroke={line} strokeWidth={0.85} />
                <line x1={54} y1={y} x2={94} y2={y} stroke={line} strokeWidth={0.85} />
              </g>
            ))}
            <line x1={50} y1={10} x2={50} y2={H - 10} stroke={lineStrong} strokeWidth={1} strokeDasharray="3 2" />
          </>
        )
      }

      case 'checklist': {
        const rows: number[] = []
        for (let y = 18; y <= H - 12; y += 13) rows.push(y)
        return (
          <>
            {rows.map((y) => (
              <g key={y}>
                <rect x={10} y={y - 5} width={6} height={6} rx={1.2} fill="none" stroke={lineStrong} strokeWidth={1} />
                <line x1={21} y1={y} x2={90} y2={y} stroke={line} strokeWidth={0.9} />
              </g>
            ))}
          </>
        )
      }

      case 'weekly-planner': {
        return (
          <>
            <rect x={6} y={8} width={88} height={14} rx={2} fill="none" stroke={lineStrong} strokeWidth={1} />
            {[0, 1, 2].map((row) =>
              [0, 1].map((col) => (
                <rect
                  key={`${row}-${col}`}
                  x={6 + col * 46}
                  y={27 + row * 34}
                  width={42}
                  height={30}
                  rx={2.5}
                  fill="none"
                  stroke={lineStrong}
                  strokeWidth={0.95}
                />
              ))
            )}
          </>
        )
      }

      case 'music-staff': {
        const staves = [16, 46, 76, 106]
        return (
          <>
            {staves.map((baseY) => (
              <g key={baseY}>
                {[0, 1, 2, 3, 4].map((i) => (
                  <line
                    key={i}
                    x1={6}
                    y1={baseY + i * 3.5}
                    x2={94}
                    y2={baseY + i * 3.5}
                    stroke={lineStrong}
                    strokeWidth={0.8}
                  />
                ))}
              </g>
            ))}
          </>
        )
      }
    }
  }

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className={className}
      style={{
        backgroundColor: paperColor,
        boxShadow: dark
          ? 'inset 0 0 0 1px rgba(255, 255, 255, 0.14)'
          : 'inset 0 0 0 1px rgba(15, 23, 42, 0.16)'
      }}
    >
      {renderPattern()}
    </svg>
  )
}
