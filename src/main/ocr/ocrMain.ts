import { app } from 'electron'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { createWorker, type Worker } from 'tesseract.js'

let workerPromise: Promise<Worker> | null = null

async function getOcrWorker(): Promise<Worker> {
  if (!workerPromise) {
    workerPromise = (async () => {
      const cacheDir = join(app.getPath('userData'), 'ocr-cache')
      mkdirSync(cacheDir, { recursive: true })
      const worker = await createWorker('eng', 1, {
        cachePath: cacheDir
      })
      return worker
    })().catch((err) => {
      workerPromise = null
      throw err
    })
  }
  return workerPromise
}

export async function recognizePngBuffer(
  bytes: Uint8Array
): Promise<{ ok: boolean; text?: string; error?: string }> {
  try {
    const worker = await getOcrWorker()
    const buf = Buffer.from(bytes)
    const { data } = await worker.recognize(buf)
    return { ok: true, text: (data.text || '').trim() }
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'OCR engine failed'
    }
  }
}
