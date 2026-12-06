import type { Stroke } from '@shared/schemas'
import { drawStrokeOnContext } from './inkEngine'

/**
 * 100% offline local handwriting-to-text OCR powered by tesseract.js WASM.
 * Renders the selected strokes cleanly onto a high-contrast white canvas so
 * recognition works reliably on both dark and light notebook backgrounds.
 */
export async function recognizeHandwrittenStrokes(
  strokes: Stroke[],
  bbox: [number, number, number, number]
): Promise<string> {
  if (strokes.length === 0) return ''

  const [minX, minY, maxX, maxY] = bbox
  const pad = 24
  const w = Math.max(80, Math.ceil(maxX - minX + pad * 2))
  const h = Math.max(48, Math.ceil(maxY - minY + pad * 2))
  const scale = 2

  const canvas = document.createElement('canvas')
  canvas.width = w * scale
  canvas.height = h * scale
  const ctx = canvas.getContext('2d')
  if (!ctx) return ''

  // High-contrast black ink on crisp white background for optimal OCR accuracy
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.scale(scale, scale)
  ctx.translate(-minX + pad, -minY + pad)

  for (const st of strokes) {
    if (st.tool === 'highlighter') continue
    drawStrokeOnContext(ctx, { ...st, color: '#000000', opacity: 1 }, { isDarkPaper: false })
  }

  const { createWorker } = await import('tesseract.js')
  const worker = await createWorker('eng')
  try {
    const result = await worker.recognize(canvas)
    return result.data.text.trim()
  } finally {
    await worker.terminate()
  }
}
