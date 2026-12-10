import { parentPort, workerData } from 'worker_threads'
import { exportPdfTask, inspectPdfPagesTask, type PdfWorkerRequest } from './pdfWorkerTasks'

async function main(): Promise<void> {
  const req = workerData as PdfWorkerRequest
  if (req.type === 'inspect-pdf') {
    const pages = await inspectPdfPagesTask(req.pdfPath)
    parentPort?.postMessage({ ok: true, data: pages })
    return
  }
  if (req.type === 'export-pdf') {
    const result = await exportPdfTask(req.payload)
    parentPort?.postMessage({ ok: true, data: result })
    return
  }
  parentPort?.postMessage({ ok: false, error: 'Unknown PDF worker request type.' })
}

main().catch((err) => {
  parentPort?.postMessage({
    ok: false,
    error: err instanceof Error ? err.message : String(err)
  })
})
