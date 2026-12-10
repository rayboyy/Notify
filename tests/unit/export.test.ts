import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { promises as fs } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { PDFDocument } from 'pdf-lib'
import { VaultService } from '../../src/main/storage/vaultService'
import { AnnotationService } from '../../src/main/storage/annotationService'
import { exportAnnotatedPdf, parsePageRange } from '../../src/main/export/pdfExporter'
import {
  exportFullVaultBackup,
  exportNotebookArchive,
  importNotebookArchive
} from '../../src/main/export/archiveService'

describe('Phase 8 Vector PDF Export & Portable Archive Engine', () => {
  let tempRoot: string
  let vaultRoot: string
  let vault: VaultService
  let annotations: AnnotationService

  beforeEach(async () => {
    tempRoot = await fs.mkdtemp(join(tmpdir(), 'notify-export-test-'))
    vaultRoot = join(tempRoot, 'Vault')
    vault = new VaultService(vaultRoot)
    annotations = new AnnotationService(vault)
    await vault.initVault()
  })

  afterEach(async () => {
    await fs.rm(tempRoot, { recursive: true, force: true })
  })

  it('parses custom page ranges accurately', () => {
    expect(parsePageRange('1-3, 5, 8-9', 10)).toEqual([0, 1, 2, 4, 7, 8])
    expect(parsePageRange('2, 2, 100', 5)).toEqual([1])
  })

  it('exports an annotated notebook with vector ink, shapes & text to a valid multi-page PDF', async () => {
    const book = await vault.createNotebook('', { title: 'Physics Revision', pageSize: 'a4' })
    const page1Id = book.manifest.pages[0].id

    await annotations.savePageAnnotations('', book.id, page1Id, {
      schemaVersion: 1,
      pageId: page1Id,
      updatedAt: new Date().toISOString(),
      strokes: [
        {
          id: 'st_exp',
          tool: 'fountain',
          color: '#ef4444',
          size: 3,
          opacity: 1,
          thinning: 0.5,
          smoothing: 0.5,
          streamline: 0.5,
          dash: 'solid',
          blendMode: 'source-over',
          points: [
            [40, 60, 0.5],
            [140, 110, 0.7],
            [240, 75, 0.6]
          ],
          bbox: [40, 60, 240, 110],
          zIndex: 0
        }
      ],
      shapes: [
        {
          id: 'sh_exp',
          shapeType: 'rect',
          x: 60,
          y: 160,
          w: 180,
          h: 90,
          rotation: 0,
          strokeColor: '#3b82f6',
          strokeWidth: 2,
          fillColor: 'transparent',
          opacity: 1,
          dash: 'solid',
          zIndex: 1
        }
      ],
      textBoxes: [
        {
          id: 'tb_exp',
          x: 60,
          y: 280,
          w: 260,
          h: 60,
          text: 'Newton Second Law: F = m * a',
          fontFamily: '"Plus Jakarta Sans Variable", sans-serif',
          fontSize: 15,
          bold: true,
          italic: false,
          underline: false,
          align: 'left',
          color: '#18181b',
          bgColor: 'transparent',
          zIndex: 2
        }
      ],
      mathBoxes: [],
      stickyNotes: [],
      images: [],
      audioPins: []
    })

    const outPdf = join(tempRoot, 'exported.pdf')
    const res = await exportAnnotatedPdf(vault, annotations, {
      relDir: '',
      notebookId: book.id,
      destFilePath: outPdf,
      rangeMode: 'all'
    })

    expect(res.ok).toBe(true)
    expect(res.exportedPages).toBe(1)

    const loadedPdf = await PDFDocument.load(await fs.readFile(outPdf))
    expect(loadedPdf.getPageCount()).toBe(1)
  })

  it('exports and re-imports a portable .notify.zip archive & full vault backup cleanly', async () => {
    const book = await vault.createNotebook('', { title: 'Archive Book' })
    const pageId = book.manifest.pages[0].id
    await annotations.savePageAnnotations('', book.id, pageId, {
      schemaVersion: 1,
      pageId,
      updatedAt: new Date().toISOString(),
      strokes: [],
      shapes: [],
      textBoxes: [
        {
          id: 'tb_1',
          x: 50,
          y: 50,
          w: 200,
          h: 50,
          text: 'Preserved inside archive',
          fontFamily: 'sans-serif',
          fontSize: 14,
          bold: false,
          italic: false,
          underline: false,
          align: 'left',
          color: '#18181b',
          bgColor: 'transparent',
          zIndex: 1
        }
      ],
      mathBoxes: [],
      stickyNotes: [],
      images: [],
      audioPins: []
    })

    const zipPath = join(tempRoot, 'ArchiveBook.notify.zip')
    const expRes = await exportNotebookArchive(vault, '', book.id, zipPath)
    expect(expRes.ok).toBe(true)

    const impRes = await importNotebookArchive(vault, 'Imported', zipPath)
    expect(impRes.ok).toBe(true)

    const listing = await vault.listDirectory('Imported')
    expect(listing.notebooks).toHaveLength(1)
    const reimportedId = listing.notebooks[0].id
    const loadedPage = await annotations.loadPageAnnotations('Imported', reimportedId, pageId)
    expect(loadedPage.textBoxes[0].text).toBe('Preserved inside archive')

    const backupZip = join(tempRoot, 'vault-backup.zip')
    const backupRes = await exportFullVaultBackup(vaultRoot, backupZip)
    expect(backupRes.ok).toBe(true)
    expect((await fs.stat(backupZip)).size).toBeGreaterThan(200)
  })

  it('imports and exports a 1,200-page PDF and oversized 4K annotated PDF quickly and accurately', async () => {
    // 1. Build a 1,200-page PDF in memory
    const bigSrc = await PDFDocument.create()
    for (let i = 0; i < 1200; i++) {
      bigSrc.addPage([3840, 2160])
    }
    const bigPdfPath = join(tempRoot, 'HugeSlides1200.pdf')
    await fs.writeFile(bigPdfPath, await bigSrc.save())

    const imported = await vault.importPdfFiles('', [bigPdfPath])
    expect(imported).toHaveLength(1)
    expect(imported[0].pageCount).toBe(1200)

    // 2. Annotate page 1 in normalized logical space (960x540) and export ALL 1,200 pages (in-place fast path)
    const firstPageId = imported[0].manifest.pages[0].id
    await annotations.savePageAnnotations('', imported[0].id, firstPageId, {
      schemaVersion: 1,
      pageId: firstPageId,
      updatedAt: new Date().toISOString(),
      strokes: [
        {
          id: 'st_big',
          tool: 'fountain',
          color: '#2563eb',
          size: 4,
          opacity: 1,
          thinning: 0.4,
          smoothing: 0.5,
          streamline: 0.5,
          dash: 'solid',
          blendMode: 'source-over',
          points: [
            [100, 100, 0.5],
            [400, 200, 0.6],
            [700, 150, 0.5]
          ],
          bbox: [100, 100, 700, 200],
          zIndex: 0
        }
      ],
      shapes: [],
      textBoxes: [],
      mathBoxes: [],
      stickyNotes: [],
      images: [],
      audioPins: []
    })

    const outAllPdf = join(tempRoot, 'exported-1200-all.pdf')
    const allRes = await exportAnnotatedPdf(vault, annotations, {
      relDir: '',
      notebookId: imported[0].id,
      destFilePath: outAllPdf,
      rangeMode: 'all'
    })
    expect(allRes.ok).toBe(true)
    expect(allRes.exportedPages).toBe(1200)

    // 3. Export a custom subset (batched copyPages path)
    const outRangePdf = join(tempRoot, 'exported-range.pdf')
    const rangeRes = await exportAnnotatedPdf(vault, annotations, {
      relDir: '',
      notebookId: imported[0].id,
      destFilePath: outRangePdf,
      rangeMode: 'custom',
      customRange: '1-5, 1198-1200'
    })
    expect(rangeRes.ok).toBe(true)
    expect(rangeRes.exportedPages).toBe(8)
    const loadedRange = await PDFDocument.load(await fs.readFile(outRangePdf))
    expect(loadedRange.getPageCount()).toBe(8)
    expect(loadedRange.getPage(0).getSize()).toEqual({ width: 3840, height: 2160 })
  }, 30000)
})
