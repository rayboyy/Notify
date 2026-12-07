import type { Stroke } from '@shared/schemas'
import { drawStrokeOnContext } from './inkEngine'

/**
 * Local handwriting-to-text OCR powered by Electron Main Process tesseract.js.
 * Renders the selected strokes onto a 3x HiDPI high-contrast white canvas with
 * bold black ink so recognition works reliably on both dark and light paper
 * and bypasses all browser CSP/WASM restrictions.
 */
export async function recognizeHandwrittenStrokes(
  strokes: Stroke[],
  bbox: [number, number, number, number]
): Promise<string> {
  if (strokes.length === 0) return ''

  const [minX, minY, maxX, maxY] = bbox
  const pad = 36
  const w = Math.max(120, Math.ceil(maxX - minX + pad * 2))
  const h = Math.max(64, Math.ceil(maxY - minY + pad * 2))
  const scale = 3

  const canvas = document.createElement('canvas')
  canvas.width = Math.min(3600, w * scale)
  canvas.height = Math.min(3600, h * scale)
  const actualScale = Math.min(canvas.width / w, canvas.height / h)

  const ctx = canvas.getContext('2d')
  if (!ctx) return ''

  // Crisp pure white background + high-contrast black strokes for optimal OCR accuracy
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.scale(actualScale, actualScale)
  ctx.translate(-minX + pad, -minY + pad)

  for (const st of strokes) {
    if (st.tool === 'highlighter') continue
    drawStrokeOnContext(
      ctx,
      {
        ...st,
        color: '#000000',
        opacity: 1,
        size: Math.max(st.size, 3.2)
      },
      { isDarkPaper: false }
    )
  }

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
  if (!blob) throw new Error('Could not encode handwriting image')
  const bytes = new Uint8Array(await blob.arrayBuffer())

  const res = await window.notifyAPI.ocr.recognize(bytes)
  if (!res.ok) {
    throw new Error(res.error || 'OCR failed')
  }
  return (res.text || '').trim()
}
