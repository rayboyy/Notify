import { promises as fs } from 'fs'
import { join } from 'path'
import { randomBytes } from 'crypto'
import { PageAnnotationDataSchema, type PageAnnotationData } from '@shared/schemas'
import { atomicWriteFile, atomicWriteGzipJson, atomicWriteJson, readJsonOrGzipJson } from './atomic'
import { sanitizeWindowsName } from './paths'
import type { VaultService } from './vaultService'

export class AnnotationService {
  private vault: VaultService

  constructor(vault: VaultService) {
    this.vault = vault
  }

  private getPageBasePath(relDir: string, notebookId: string, pageId: string): string {
    const sidecar = this.vault.getItemSidecarDir(relDir, notebookId)
    return join(sidecar, 'pages', sanitizeWindowsName(pageId))
  }

  async loadPageAnnotations(
    relDir: string,
    notebookId: string,
    pageId: string
  ): Promise<PageAnnotationData> {
    const base = this.getPageBasePath(relDir, notebookId, pageId)
    const raw = await readJsonOrGzipJson(base)
    if (raw) {
      const parsed = PageAnnotationDataSchema.safeParse(raw)
      if (parsed.success) {
        return parsed.data
      }
    }
    return PageAnnotationDataSchema.parse({
      pageId,
      updatedAt: new Date().toISOString()
    })
  }

  async savePageAnnotations(
    relDir: string,
    notebookId: string,
    pageId: string,
    data: PageAnnotationData,
    compress = true
  ): Promise<{ savedAt: string; hasAnnotations: boolean }> {
    const now = new Date().toISOString()
    const validated = PageAnnotationDataSchema.parse({
      ...data,
      pageId,
      updatedAt: now
    })

    const hasAnnotations =
      validated.strokes.length > 0 ||
      validated.shapes.length > 0 ||
      validated.textBoxes.length > 0 ||
      validated.mathBoxes.length > 0 ||
      validated.stickyNotes.length > 0 ||
      validated.images.length > 0 ||
      validated.audioPins.length > 0

    const base = this.getPageBasePath(relDir, notebookId, pageId)

    if (compress) {
      await atomicWriteGzipJson(`${base}.json.gz`, validated)
      await fs.unlink(`${base}.json`).catch(() => {})
    } else {
      await atomicWriteJson(`${base}.json`, validated, false)
      await fs.unlink(`${base}.json.gz`).catch(() => {})
    }

    // Lazily keep manifest's hasAnnotations flag accurate
    try {
      const manifest = await this.vault.readNotebookManifest(relDir, notebookId)
      const targetPage = manifest.pages.find((p) => p.id === pageId)
      if (targetPage && targetPage.hasAnnotations !== hasAnnotations) {
        const nextPages = manifest.pages.map((p) =>
          p.id === pageId ? { ...p, hasAnnotations } : p
        )
        await this.vault.updateNotebookManifest(relDir, notebookId, { pages: nextPages })
      }
    } catch {
      // Manifest update is best-effort if notebook was just moved
    }

    return { savedAt: now, hasAnnotations }
  }

  async saveAsset(
    relDir: string,
    notebookId: string,
    bytes: Uint8Array,
    ext: string
  ): Promise<string> {
    const safeExt = ext.replace(/[^a-zA-Z0-9]/g, '').toLowerCase() || 'png'
    const fileName = `img_${randomBytes(6).toString('hex')}.${safeExt}`
    const sidecar = this.vault.getItemSidecarDir(relDir, notebookId)
    await atomicWriteFile(join(sidecar, 'assets', fileName), Buffer.from(bytes))
    return fileName
  }

  async saveAudio(
    relDir: string,
    notebookId: string,
    bytes: Uint8Array,
    ext = 'webm'
  ): Promise<string> {
    const safeExt = ext.replace(/[^a-zA-Z0-9]/g, '').toLowerCase() || 'webm'
    const fileName = `rec_${randomBytes(6).toString('hex')}.${safeExt}`
    const sidecar = this.vault.getItemSidecarDir(relDir, notebookId)
    await atomicWriteFile(join(sidecar, 'audio', fileName), Buffer.from(bytes))
    return fileName
  }

  async saveCoverThumb(relDir: string, notebookId: string, webpBytes: Uint8Array): Promise<void> {
    const sidecar = this.vault.getItemSidecarDir(relDir, notebookId)
    // Never resurrect a deleted/moved sidecar folder with an orphan cover-thumb
    const hasManifest = await fs
      .access(join(sidecar, 'manifest.json'))
      .then(() => true)
      .catch(() => false)
    if (!hasManifest) return
    await atomicWriteFile(join(sidecar, 'cover-thumb.webp'), Buffer.from(webpBytes))
  }

  async savePageInkCache(
    relDir: string,
    notebookId: string,
    pageId: string,
    webpBytes: Uint8Array
  ): Promise<void> {
    const sidecar = this.vault.getItemSidecarDir(relDir, notebookId)
    const hasManifest = await fs
      .access(join(sidecar, 'manifest.json'))
      .then(() => true)
      .catch(() => false)
    if (!hasManifest) return
    const filePath = join(sidecar, 'cache', `${sanitizeWindowsName(pageId)}.webp`)
    await atomicWriteFile(filePath, Buffer.from(webpBytes))
  }
}
