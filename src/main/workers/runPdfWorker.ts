import { existsSync } from 'fs'
import { join } from 'path'
import { Worker } from 'worker_threads'
import type { PageRef } from '@shared/schemas'
import {
  exportPdfTask,
  inspectPdfPagesTask,
  type ExportPdfResult,
  type ExportPdfWorkerPayload,
  type PdfWorkerRequest
} from './pdfWorkerTasks'

interface WorkerEnvelope<T> {
  ok: boolean
  data?: T
  error?: string
}

function getCompiledWorkerPath(): string | null {
  // In electron-vite dev & production builds, pdfWorker.js is emitted alongside index.js in out/main/
  const candidate = join(__dirname, 'pdfWorker.js')
  return existsSync(candidate) ? candidate : null
}

function runInWorker<T>(workerPath: string, req: PdfWorkerRequest): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const worker = new Worker(workerPath, { workerData: req })
    let settled = false

    worker.once('message', (msg: WorkerEnvelope<T>) => {
      settled = true
      void worker.terminate()
      if (msg.ok && msg.data !== undefined) {
        resolve(msg.data)
      } else {
        reject(new Error(msg.error || 'PDF worker task failed'))
      }
    })

    worker.once('error', (err) => {
      if (!settled) {
        settled = true
        reject(err)
      }
    })

    worker.once('exit', (code) => {
      if (!settled) {
        settled = true
        reject(new Error(`PDF worker exited unexpectedly with code ${code}`))
      }
    })
  })
}

export async function runInspectPdfPages(pdfPath: string): Promise<PageRef[]> {
  const workerPath = getCompiledWorkerPath()
  if (workerPath) {
    return runInWorker<PageRef[]>(workerPath, { type: 'inspect-pdf', pdfPath })
  }
  return inspectPdfPagesTask(pdfPath)
}

export async function runExportPdf(payload: ExportPdfWorkerPayload): Promise<ExportPdfResult> {
  const workerPath = getCompiledWorkerPath()
  if (workerPath) {
    return runInWorker<ExportPdfResult>(workerPath, { type: 'export-pdf', payload })
  }
  return exportPdfTask(payload)
}
