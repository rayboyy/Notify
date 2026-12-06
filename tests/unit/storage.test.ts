import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { promises as fs } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { PDFDocument } from 'pdf-lib'
import {
  assertInsideVault,
  normalizeRelPath,
  resolveInsideVault,
  sanitizeWindowsName
} from '../../src/main/storage/paths'
import { atomicWriteJson, atomicWriteGzipJson, readJsonOrGzipJson } from '../../src/main/storage/atomic'
import { VaultService } from '../../src/main/storage/vaultService'
import { AnnotationService } from '../../src/main/storage/annotationService'
import type { PageAnnotationData } from '../../src/shared/schemas'

async function createSamplePdf(filePath: string, pageCount: number): Promise<void> {
  const doc = await PDFDocument.create()
  for (let i = 0; i < pageCount; i++) {
    doc.addPage([595, 842])
  }
  const bytes = await doc.save()
  await fs.writeFile(filePath, bytes)
}

describe('Phase 2 Zero-Database Storage Engine', () => {
  let tempRoot: string
  let vaultRoot: string
  let vault: VaultService
  let annotations: AnnotationService

  beforeEach(async () => {
    tempRoot = await fs.mkdtemp(join(tmpdir(), 'notify-vault-test-'))
    vaultRoot = join(tempRoot, 'Vault')
    vault = new VaultService(vaultRoot)
    annotations = new AnnotationService(vault)
    await vault.initVault()
  })

  afterEach(async () => {
    await fs.rm(tempRoot, { recursive: true, force: true })
  })

  it('sanitizes illegal Windows filenames and rejects path traversal', () => {
    expect(sanitizeWindowsName('Physics: Ch <1> / Notes?.')).toBe('Physics Ch 1 Notes')
    expect(sanitizeWindowsName('CON')).toBe('CON_')
    expect(sanitizeWindowsName('   ...  ', 'Fallback')).toBe('Fallback')

    expect(normalizeRelPath('Physics\\Rotation/')).toBe('Physics/Rotation')
    expect(() => normalizeRelPath('../outside')).toThrow()
    expect(() => normalizeRelPath('Physics/../../secret')).toThrow()
    expect(() => normalizeRelPath('C:\\Windows\\System32')).toThrow()
    expect(() => assertInsideVault(vaultRoot, join(tempRoot, 'OtherDir'))).toThrow()
    expect(resolveInsideVault(vaultRoot, 'Chem/Electro')).toBe(join(vaultRoot, 'Chem', 'Electro'))
  })

  it('handles 20 concurrent atomic JSON writes with zero corruption or leftover .tmp files', async () => {
    const target = join(vaultRoot, '.notify', 'concurrent.json')
    await Promise.all(
      Array.from({ length: 20 }, (_, i) => atomicWriteJson(target, { seq: i, ok: true }))
    )

    const raw = await fs.readFile(target, 'utf8')
    const parsed = JSON.parse(raw) as { seq: number; ok: boolean }
    expect(parsed.ok).toBe(true)

    const dirFiles = await fs.readdir(join(vaultRoot, '.notify'))
    expect(dirFiles.some((f) => f.endsWith('.tmp'))).toBe(false)
  })

  it('compresses dense ink page annotations via gzip by >60% and roundtrips accurately', async () => {
    const densePoints: Array<[number, number, number]> = Array.from({ length: 300 }, (_, i) => [
      Math.round((10 + i * 1.4) * 10) / 10,
      Math.round((50 + Math.sin(i / 6) * 20) * 10) / 10,
      0.5
    ])
    const samplePage: PageAnnotationData = {
      schemaVersion: 1,
      pageId: 'pg_dense',
      updatedAt: new Date().toISOString(),
      strokes: Array.from({ length: 12 }, (_, idx) => ({
        id: `st_${idx}`,
        tool: 'fountain',
        color: '#c4a7f7',
        size: 3,
        opacity: 1,
        thinning: 0.5,
        smoothing: 0.5,
        streamline: 0.5,
        dash: 'solid',
        blendMode: 'source-over',
        points: densePoints,
        bbox: [10, 30, 430, 70],
        zIndex: idx
      })),
      shapes: [],
      textBoxes: [],
      mathBoxes: [],
      stickyNotes: [],
      images: [],
      audioPins: []
    }

    const plainBytes = Buffer.byteLength(JSON.stringify(samplePage), 'utf8')
    const base = join(vaultRoot, '.notify', 'dense_test')
    await atomicWriteGzipJson(`${base}.json.gz`, samplePage)
    const gzStat = await fs.stat(`${base}.json.gz`)

    expect(gzStat.size).toBeLessThan(plainBytes * 0.4)

    const loaded = await readJsonOrGzipJson<PageAnnotationData>(base)
    expect(loaded?.strokes.length).toBe(12)
    expect(loaded?.strokes[0].points.length).toBe(300)
  })

  it('creates, recolors, renames, and moves real Windows folders safely', async () => {
    const f1 = await vault.createFolder('', 'Physics', { color: '#a3e635' })
    const f2 = await vault.createFolder('', 'Physics', { color: '#fb5d5d' })
    expect(f1.name).toBe('Physics')
    expect(f2.name).toBe('Physics (2)')

    const updated = await vault.updateFolder('Physics', {
      name: 'Physics Notes',
      color: '#a855f7',
      icon: 'atom'
    })
    expect(updated.relPath).toBe('Physics Notes')
    expect(updated.meta.color).toBe('#a855f7')
    expect(updated.meta.icon).toBe('atom')

    // Reject moving a folder into itself
    await expect(
      vault.moveItems([{ kind: 'folder', relDir: '', entryName: 'Physics Notes' }], 'Physics Notes')
    ).rejects.toThrow()

    // Move "Physics (2)" inside "Physics Notes"
    await vault.moveItems([{ kind: 'folder', relDir: '', entryName: 'Physics (2)' }], 'Physics Notes')
    const nested = await vault.listDirectory('Physics Notes')
    expect(nested.folders.map((f) => f.name)).toEqual(['Physics (2)'])
  })

  it('imports a real PDF, preserves annotations across external File Explorer rename via fingerprint', async () => {
    const srcPdf = join(tempRoot, 'Electrochemistry 02.pdf')
    await createSamplePdf(srcPdf, 4)

    const imported = await vault.importPdfFiles('', [srcPdf])
    expect(imported).toHaveLength(1)
    expect(imported[0].pageCount).toBe(4)

    const nb = imported[0]
    const page2Id = nb.manifest.pages[1].id

    // Save an ink stroke onto Page 2
    const saveRes = await annotations.savePageAnnotations('', nb.id, page2Id, {
      schemaVersion: 1,
      pageId: page2Id,
      updatedAt: new Date().toISOString(),
      strokes: [
        {
          id: 'st_keep',
          tool: 'ballpoint',
          color: '#fb7185',
          size: 2.5,
          opacity: 1,
          thinning: 0.2,
          smoothing: 0.5,
          streamline: 0.5,
          dash: 'solid',
          blendMode: 'source-over',
          points: [
            [10, 10, 0.5],
            [80, 90, 0.7]
          ],
          bbox: [10, 10, 80, 90],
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
    expect(saveRes.hasAnnotations).toBe(true)

    // Simulate user renaming the PDF externally in Windows File Explorer!
    await fs.rename(
      join(vaultRoot, 'Electrochemistry 02.pdf'),
      join(vaultRoot, 'Electrochemistry Final Revision.pdf')
    )

    // Listing should reconnect the renamed PDF to its original sidecar via SHA-256 fingerprint
    const listing = await vault.listDirectory('')
    expect(listing.notebooks).toHaveLength(1)
    expect(listing.notebooks[0].id).toBe(nb.id)
    expect(listing.notebooks[0].title).toBe('Electrochemistry Final Revision')

    const reloaded = await annotations.loadPageAnnotations('', nb.id, page2Id)
    expect(reloaded.strokes).toHaveLength(1)
    expect(reloaded.strokes[0].id).toBe('st_keep')
  })

  it('creates, duplicates, tags, soft-deletes to trash, and restores blank notebooks', async () => {
    const book = await vault.createNotebook('', {
      title: 'Organic Mechanisms',
      defaultTemplate: 'hex-chem',
      pageSize: 'a4'
    })
    expect(book.kind).toBe('notebook')
    expect(book.pageCount).toBe(1)

    await vault.updateNotebookManifest('', book.id, {
      favorite: true,
      flag: 'amber',
      tags: ['JEE', 'Chemistry']
    })

    const copy = await vault.duplicateNotebook('', book.id)
    expect(copy.id).not.toBe(book.id)
    expect(copy.title).toBe('Organic Mechanisms Copy')

    expect((await vault.listFavorites()).length).toBe(2)
    expect((await vault.listByFlag('amber')).length).toBe(2)
    expect((await vault.listByTag('jee')).length).toBe(2)

    const trashed = await vault.softDeleteItems([
      { kind: 'notebook', relDir: '', entryName: book.entryFileName, notebookId: book.id }
    ])
    expect(trashed).toHaveLength(1)
    expect((await vault.listDirectory('')).notebooks).toHaveLength(1)

    await vault.restoreFromTrash(trashed[0].trashId)
    expect((await vault.listDirectory('')).notebooks).toHaveLength(2)

    const stats = await vault.getVaultStats()
    expect(stats.notebookCount).toBe(2)
    expect(stats.trashCount).toBe(0)
  })
})
