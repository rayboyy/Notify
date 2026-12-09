import { promises as fs } from 'fs'
import { basename, join } from 'path'
import { randomBytes } from 'crypto'
import JSZip from 'jszip'
import { NOTIFY_BOOK_EXT, NOTIFY_TRASH_DIR } from '@shared/constants'
import { NotebookManifestSchema } from '@shared/schemas'
import type { VaultService } from '../storage/vaultService'
import { atomicWriteJson } from '../storage/atomic'
import { assertInsideVault, normalizeRelPath, resolveInsideVault, uniqueEntryName } from '../storage/paths'

async function addDirToZip(zip: JSZip, dirAbs: string, zipPrefix = ''): Promise<void> {
  const entries = await fs.readdir(dirAbs, { withFileTypes: true }).catch(() => [])
  for (const entry of entries) {
    if (entry.name.toLowerCase() === NOTIFY_TRASH_DIR.toLowerCase()) continue
    if (entry.name.endsWith('.tmp')) continue
    const full = join(dirAbs, entry.name)
    const zipPath = zipPrefix ? `${zipPrefix}/${entry.name}` : entry.name
    if (entry.isDirectory()) {
      await addDirToZip(zip, full, zipPath)
    } else if (entry.isFile()) {
      const buf = await fs.readFile(full)
      zip.file(zipPath, buf)
    }
  }
}

/**
 * Exports a single notebook/PDF + all editable sidecar pages, assets & audio
 * into a self-contained portable `.notify.zip` archive.
 */
export async function exportNotebookArchive(
  vault: VaultService,
  relDir: string,
  notebookId: string,
  destZipPath: string
): Promise<{ ok: boolean; filePath: string; error?: string }> {
  try {
    const manifest = await vault.readNotebookManifest(relDir, notebookId)
    const sidecarDir = vault.getItemSidecarDir(relDir, notebookId)
    const zip = new JSZip()

    zip.file('archive-meta.json', JSON.stringify({ schemaVersion: 1, format: 'notify-book-zip' }, null, 2))
    await addDirToZip(zip, sidecarDir, 'sidecar')

    if (manifest.kind === 'pdf' && manifest.sourcePdfName) {
      const pdfAbs = join(resolveInsideVault(vault.vaultRoot, relDir), manifest.sourcePdfName)
      const pdfBuf = await fs.readFile(pdfAbs)
      zip.file(`source/${manifest.sourcePdfName}`, pdfBuf)
    }

    const outBuf = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' })
    await fs.writeFile(destZipPath, outBuf)
    return { ok: true, filePath: destZipPath }
  } catch (err) {
    return {
      ok: false,
      filePath: destZipPath,
      error: err instanceof Error ? err.message : 'Archive export failed.'
    }
  }
}

/**
 * Imports a portable `.notify.zip` archive into destRelDir with a fresh ID.
 */
export async function importNotebookArchive(
  vault: VaultService,
  destRelDir: string,
  zipPath: string
): Promise<{ ok: boolean; title?: string; error?: string }> {
  try {
    const safeDir = normalizeRelPath(destRelDir)
    const dirAbs = resolveInsideVault(vault.vaultRoot, safeDir)
    await fs.mkdir(dirAbs, { recursive: true })

    const rawZip = await fs.readFile(zipPath)
    const zip = await JSZip.loadAsync(rawZip)

    const manifestFile = zip.file('sidecar/manifest.json')
    if (!manifestFile) {
      return { ok: false, error: 'Invalid .notify.zip archive (missing manifest.json).' }
    }

    const parsed = NotebookManifestSchema.parse(JSON.parse(await manifestFile.async('string')))

    // Verify PDF source exists before creating sidecar directory so we never leave orphaned sidecars
    const srcPdfEntry =
      parsed.kind === 'pdf' && parsed.sourcePdfName
        ? zip.file(`source/${parsed.sourcePdfName}`)
        : null
    if (parsed.kind === 'pdf' && !srcPdfEntry) {
      return { ok: false, error: 'Archive is missing its source PDF file.' }
    }

    const newId = `nb_${randomBytes(5).toString('hex')}`
    const newSidecarDir = vault.getItemSidecarDir(safeDir, newId)
    await fs.mkdir(newSidecarDir, { recursive: true })

    // Unpack all sidecar files (pages, assets, audio, cache) with strict Zip Slip containment
    const sidecarEntries = Object.values(zip.files).filter(
      (f) => !f.dir && f.name.startsWith('sidecar/') && f.name !== 'sidecar/manifest.json'
    )
    for (const file of sidecarEntries) {
      const rel = file.name.slice('sidecar/'.length).replace(/\\/g, '/')
      if (!rel || rel.includes('..') || /^[a-zA-Z]:/.test(rel) || rel.startsWith('/')) continue
      const destAbs = join(newSidecarDir, ...rel.split('/'))
      try {
        assertInsideVault(newSidecarDir, destAbs)
      } catch {
        continue
      }
      await fs.mkdir(join(destAbs, '..'), { recursive: true })
      await fs.writeFile(destAbs, await file.async('nodebuffer'))
    }

    let nextTitle = parsed.title
    let nextPdfName: string | null = null

    if (parsed.kind === 'pdf' && srcPdfEntry) {
      const uniquePdf = await uniqueEntryName(dirAbs, parsed.title, '.pdf')
      await fs.writeFile(join(dirAbs, uniquePdf), await srcPdfEntry.async('nodebuffer'))
      nextPdfName = uniquePdf
      nextTitle = basename(uniquePdf, '.pdf')
    } else {
      const uniqueMarker = await uniqueEntryName(dirAbs, parsed.title, NOTIFY_BOOK_EXT)
      nextTitle = basename(uniqueMarker, NOTIFY_BOOK_EXT)
      await atomicWriteJson(join(dirAbs, uniqueMarker), {
        schemaVersion: 1,
        notebookId: newId,
        title: nextTitle
      })
    }

    const finalManifest = NotebookManifestSchema.parse({
      ...parsed,
      id: newId,
      title: nextTitle,
      sourcePdfName: nextPdfName,
      updatedAt: new Date().toISOString()
    })
    await atomicWriteJson(join(newSidecarDir, 'manifest.json'), finalManifest)

    return { ok: true, title: nextTitle }
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Archive import failed.'
    }
  }
}

/**
 * One-click full local vault ZIP backup (excludes .notify-trash).
 */
export async function exportFullVaultBackup(
  vaultRoot: string,
  destZipPath: string
): Promise<{ ok: boolean; filePath: string; error?: string }> {
  try {
    const zip = new JSZip()
    await addDirToZip(zip, vaultRoot, '')
    const outBuf = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' })
    await fs.writeFile(destZipPath, outBuf)
    return { ok: true, filePath: destZipPath }
  } catch (err) {
    return {
      ok: false,
      filePath: destZipPath,
      error: err instanceof Error ? err.message : 'Vault backup failed.'
    }
  }
}
