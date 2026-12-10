import { join } from 'path'
import type { VaultService } from '../storage/vaultService'
import type { AnnotationService } from '../storage/annotationService'
import { resolveInsideVault } from '../storage/paths'
import { parsePageRange, type ExportPdfResult } from '../workers/pdfWorkerTasks'
import { runExportPdf } from '../workers/runPdfWorker'

export { parsePageRange }

export interface ExportPdfOptions {
  relDir: string
  notebookId: string
  destFilePath: string
  rangeMode: 'all' | 'current' | 'bookmarked' | 'annotated' | 'custom'
  currentPageIndex?: number
  customRange?: string
}

/**
 * Exports a notebook or annotated PDF to a crisp, vector-flattened PDF using pdf-lib,
 * running off the main thread in a dedicated worker so exporting 1,000–2,000+ page PDFs
 * never lags or freezes the UI.
 */
export async function exportAnnotatedPdf(
  vault: VaultService,
  _annotations: AnnotationService,
  options: ExportPdfOptions
): Promise<ExportPdfResult> {
  try {
    const manifest = await vault.readNotebookManifest(options.relDir, options.notebookId)
    const sourcePdfAbsPath =
      manifest.kind === 'pdf' && manifest.sourcePdfName
        ? join(resolveInsideVault(vault.vaultRoot, options.relDir), manifest.sourcePdfName)
        : null
    const sidecarDir = vault.getItemSidecarDir(options.relDir, options.notebookId)

    return await runExportPdf({
      manifest,
      sourcePdfAbsPath,
      sidecarDir,
      destFilePath: options.destFilePath,
      rangeMode: options.rangeMode,
      currentPageIndex: options.currentPageIndex,
      customRange: options.customRange
    })
  } catch (err) {
    return {
      ok: false,
      exportedPages: 0,
      filePath: options.destFilePath,
      error: err instanceof Error ? err.message : 'PDF export failed.'
    }
  }
}
