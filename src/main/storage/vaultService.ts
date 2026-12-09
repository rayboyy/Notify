import { promises as fs } from 'fs'
import { basename, extname, join } from 'path'
import { randomBytes } from 'crypto'
import { PDFDocument } from 'pdf-lib'
import {
  FOLDER_COLORS,
  NOTIFY_BOOK_EXT,
  NOTIFY_ELEMENTS_DIR,
  NOTIFY_INTERNAL_DIR,
  NOTIFY_TRASH_DIR,
  NOTIFY_VAULT_FILE,
  PAGE_SIZES,
  SPINE_COLORS
} from '@shared/constants'
import {
  CoverConfigSchema,
  FolderMetaSchema,
  NotebookManifestSchema,
  NotifyBookMarkerSchema,
  TrashMetaSchema,
  type FolderMeta,
  type NotebookManifest,
  type PageRef,
  type RevisionFlag,
  type TrashMeta
} from '@shared/schemas'
import { atomicWriteJson } from './atomic'
import { computeFileFingerprint } from './fingerprint'
import {
  assertInsideVault,
  isHiddenOrInternalEntry,
  normalizeRelPath,
  resolveInsideVault,
  sanitizeWindowsName,
  uniqueEntryName
} from './paths'
import type {
  CreateNotebookPayload,
  DirectoryListing,
  LibraryFolderEntry,
  LibraryNotebookEntry,
  MoveItemRef,
  VaultStats
} from '@shared/types'

export type {
  DirectoryListing,
  LibraryFolderEntry,
  LibraryNotebookEntry,
  MoveItemRef,
  VaultStats
}

export type CreateNotebookInput = CreateNotebookPayload

function makeId(prefix: string): string {
  return `${prefix}_${randomBytes(5).toString('hex')}`
}

async function pathExists(p: string): Promise<boolean> {
  try {
    await fs.access(p)
    return true
  } catch {
    return false
  }
}

async function movePathSafe(src: string, dest: string): Promise<void> {
  try {
    await fs.rename(src, dest)
  } catch (err) {
    if ((err as NodeJS.ErrnoException)?.code === 'EXDEV') {
      await fs.cp(src, dest, { recursive: true })
      await fs.rm(src, { recursive: true, force: true })
      return
    }
    throw err
  }
}

async function inspectPdfPages(pdfPath: string): Promise<PageRef[]> {
  try {
    const bytes = await fs.readFile(pdfPath)
    const pdfDoc = await PDFDocument.load(bytes, {
      ignoreEncryption: true,
      updateMetadata: false
    })
    const pages = pdfDoc.getPages()
    if (pages.length === 0) {
      return [
        {
          id: makeId('pg'),
          kind: 'pdf',
          pdfPageIndex: 0,
          paperColor: '#ffffff',
          lineSpacing: 28,
          width: PAGE_SIZES.a4.width,
          height: PAGE_SIZES.a4.height,
          rotation: 0,
          bookmarked: false,
          flag: 'none',
          hasAnnotations: false,
          hasAudio: false
        }
      ]
    }
    return pages.map((page, index) => {
      const { width, height } = page.getSize()
      return {
        id: `pg_${String(index + 1).padStart(4, '0')}_${randomBytes(2).toString('hex')}`,
        kind: 'pdf' as const,
        pdfPageIndex: index,
        paperColor: '#ffffff',
        lineSpacing: 28,
        width: Math.max(120, Math.round(width)),
        height: Math.max(120, Math.round(height)),
        rotation: 0 as const,
        bookmarked: false,
        flag: 'none' as const,
        hasAnnotations: false,
        hasAudio: false
      }
    })
  } catch {
    // Fallback if PDF uses unsupported compression or password encryption
    return [
      {
        id: makeId('pg'),
        kind: 'pdf',
        pdfPageIndex: 0,
        paperColor: '#ffffff',
        lineSpacing: 28,
        width: PAGE_SIZES.a4.width,
        height: PAGE_SIZES.a4.height,
        rotation: 0,
        bookmarked: false,
        flag: 'none',
        hasAnnotations: false,
        hasAudio: false
      }
    ]
  }
}

async function getDirectorySize(dirPath: string): Promise<number> {
  let total = 0
  try {
    const entries = await fs.readdir(dirPath, { withFileTypes: true })
    for (const entry of entries) {
      const full = join(dirPath, entry.name)
      if (entry.isDirectory()) {
        total += await getDirectorySize(full)
      } else if (entry.isFile()) {
        const st = await fs.stat(full).catch(() => null)
        if (st) total += st.size
      }
    }
  } catch {
    // ignore inaccessible dirs
  }
  return total
}

export class VaultService {
  readonly vaultRoot: string
  private onInternalWrite?: () => void
  private activeDirScans = new Map<string, Promise<DirectoryListing>>()

  constructor(vaultRoot: string, onInternalWrite?: () => void) {
    this.vaultRoot = resolveInsideVault(vaultRoot, '')
    this.onInternalWrite = onInternalWrite
  }

  private notifyWrite(): void {
    this.onInternalWrite?.()
  }

  getNotifyDir(relDir: string): string {
    return join(resolveInsideVault(this.vaultRoot, relDir), NOTIFY_INTERNAL_DIR)
  }

  getItemsDir(relDir: string): string {
    return join(this.getNotifyDir(relDir), 'items')
  }

  getItemSidecarDir(relDir: string, notebookId: string): string {
    const dir = join(this.getItemsDir(relDir), sanitizeWindowsName(notebookId))
    assertInsideVault(this.vaultRoot, dir)
    return dir
  }

  getTrashRoot(): string {
    return join(this.vaultRoot, NOTIFY_TRASH_DIR)
  }

  async initVault(): Promise<{ created: boolean }> {
    await fs.mkdir(this.vaultRoot, { recursive: true })
    await fs.mkdir(join(this.vaultRoot, NOTIFY_INTERNAL_DIR, 'items'), { recursive: true })
    await fs.mkdir(this.getTrashRoot(), { recursive: true })
    await fs.mkdir(join(this.vaultRoot, NOTIFY_ELEMENTS_DIR), { recursive: true })

    const vaultFile = join(this.vaultRoot, NOTIFY_VAULT_FILE)
    let created = false
    if (!(await pathExists(vaultFile))) {
      created = true
      const now = new Date().toISOString()
      this.notifyWrite()
      await atomicWriteJson(vaultFile, {
        schemaVersion: 1,
        name: 'Notify Library',
        createdAt: now,
        updatedAt: now
      })
    }

    await this.ensureFolderMeta('')
    return { created }
  }

  async readFolderMeta(relDir: string): Promise<FolderMeta> {
    const metaPath = join(this.getNotifyDir(relDir), 'folder.json')
    try {
      const raw = await fs.readFile(metaPath, 'utf8')
      const parsed = FolderMetaSchema.safeParse(JSON.parse(raw))
      if (parsed.success) return parsed.data
    } catch {
      // fall through
    }
    const now = new Date().toISOString()
    return FolderMetaSchema.parse({
      createdAt: now,
      updatedAt: now
    })
  }

  async ensureFolderMeta(relDir: string, defaults?: Partial<FolderMeta>): Promise<FolderMeta> {
    const metaPath = join(this.getNotifyDir(relDir), 'folder.json')
    if (await pathExists(metaPath)) {
      return this.readFolderMeta(relDir)
    }
    const now = new Date().toISOString()
    const meta = FolderMetaSchema.parse({
      ...defaults,
      createdAt: now,
      updatedAt: now
    })
    this.notifyWrite()
    await atomicWriteJson(metaPath, meta)
    return meta
  }

  private async loadDirectorySidecars(relDir: string): Promise<Map<string, NotebookManifest>> {
    const map = new Map<string, NotebookManifest>()
    const itemsDir = this.getItemsDir(relDir)
    try {
      const entries = await fs.readdir(itemsDir, { withFileTypes: true })
      for (const entry of entries) {
        if (!entry.isDirectory()) continue
        const manifestPath = join(itemsDir, entry.name, 'manifest.json')
        try {
          const raw = await fs.readFile(manifestPath, 'utf8')
          const parsed = NotebookManifestSchema.safeParse(JSON.parse(raw))
          if (parsed.success) {
            map.set(parsed.data.id, parsed.data)
          }
        } catch {
          // ignore malformed sidecar
        }
      }
    } catch {
      // .notify/items may not exist yet for folders created externally in Explorer
    }
    return map
  }

  private async countDirectVisibleItems(absDir: string): Promise<number> {
    try {
      const entries = await fs.readdir(absDir, { withFileTypes: true })
      let count = 0
      for (const entry of entries) {
        if (isHiddenOrInternalEntry(entry.name)) continue
        if (entry.isDirectory()) {
          count += 1
        } else if (entry.isFile()) {
          const ext = extname(entry.name).toLowerCase()
          if (ext === '.pdf' || ext === NOTIFY_BOOK_EXT) {
            count += 1
          }
        }
      }
      return count
    } catch {
      return 0
    }
  }

  async listDirectory(relPath = ''): Promise<DirectoryListing> {
    const safeRel = normalizeRelPath(relPath)
    const inflight = this.activeDirScans.get(safeRel)
    if (inflight) return inflight

    const task = this._listDirectoryImpl(safeRel).finally(() => {
      if (this.activeDirScans.get(safeRel) === task) {
        this.activeDirScans.delete(safeRel)
      }
    })
    this.activeDirScans.set(safeRel, task)
    return task
  }

  private async _listDirectoryImpl(safeRel: string): Promise<DirectoryListing> {
    const absDir = resolveInsideVault(this.vaultRoot, safeRel)
    await fs.mkdir(absDir, { recursive: true })

    const folderMeta = await this.readFolderMeta(safeRel)
    const sidecars = await this.loadDirectorySidecars(safeRel)

    // Index sidecars by sourcePdfName (lowercase) & fingerprint for fast matching
    const byPdfName = new Map<string, NotebookManifest>()
    const byFingerprint = new Map<string, NotebookManifest>()
    for (const m of sidecars.values()) {
      if (m.kind === 'pdf' && m.sourcePdfName) {
        byPdfName.set(m.sourcePdfName.toLowerCase(), m)
      }
      if (m.kind === 'pdf' && m.sourceFingerprint) {
        byFingerprint.set(m.sourceFingerprint, m)
      }
    }

    const entries = await fs.readdir(absDir, { withFileTypes: true })
    const folders: LibraryFolderEntry[] = []
    const notebooks: LibraryNotebookEntry[] = []

    for (const entry of entries) {
      if (isHiddenOrInternalEntry(entry.name)) continue
      const fullPath = join(absDir, entry.name)

      if (entry.isDirectory()) {
        const childRel = safeRel ? `${safeRel}/${entry.name}` : entry.name
        const [meta, itemCount] = await Promise.all([
          this.readFolderMeta(childRel),
          this.countDirectVisibleItems(fullPath)
        ])
        folders.push({
          kind: 'folder',
          name: entry.name,
          relPath: childRel,
          parentRelPath: safeRel,
          itemCount,
          meta
        })
        continue
      }

      if (!entry.isFile()) continue
      const ext = extname(entry.name).toLowerCase()

      if (ext === '.pdf') {
        const stat = await fs.stat(fullPath).catch(() => null)
        if (!stat) continue

        let manifest = byPdfName.get(entry.name.toLowerCase())

        if (!manifest) {
          // Check fingerprint to reconnect externally renamed PDFs!
          const fp = await computeFileFingerprint(fullPath)
          const matched = byFingerprint.get(fp)
          if (matched) {
            // Confirm old filename no longer exists before reconnecting
            const oldExists =
              matched.sourcePdfName &&
              (await pathExists(join(absDir, matched.sourcePdfName)))
            if (!oldExists) {
              const newTitle = basename(entry.name, '.pdf')
              manifest = {
                ...matched,
                title: newTitle,
                sourcePdfName: entry.name,
                updatedAt: new Date().toISOString()
              }
              this.notifyWrite()
              await atomicWriteJson(
                join(this.getItemSidecarDir(safeRel, manifest.id), 'manifest.json'),
                manifest
              )
            }
          }

          if (!manifest) {
            // Newly discovered PDF dropped directly into Windows File Explorer
            const pages = await inspectPdfPages(fullPath)
            const now = new Date().toISOString()
            const title = basename(entry.name, '.pdf')
            const spineColor =
              SPINE_COLORS[Math.abs(title.length * 7 + pages.length) % SPINE_COLORS.length]
            manifest = NotebookManifestSchema.parse({
              id: makeId('nb'),
              title,
              kind: 'pdf',
              sourcePdfName: entry.name,
              sourceFingerprint: fp,
              cover: {
                mode: 'tactile',
                style: 'kraft',
                coverColor: '#a8937f',
                spineColor,
                showLabel: true
              },
              pages,
              createdAt: stat.birthtime.toISOString(),
              updatedAt: now
            })
            const sidecarDir = this.getItemSidecarDir(safeRel, manifest.id)
            this.notifyWrite()
            await atomicWriteJson(join(sidecarDir, 'manifest.json'), manifest)
          }
        }

        const thumbAbs = join(this.getItemSidecarDir(safeRel, manifest.id), 'cover-thumb.webp')
        const hasCoverThumb = await pathExists(thumbAbs)
        const coverThumbRelPath = hasCoverThumb
          ? `${safeRel ? `${safeRel}/` : ''}${NOTIFY_INTERNAL_DIR}/items/${manifest.id}/cover-thumb.webp`
          : null

        notebooks.push({
          kind: 'pdf',
          id: manifest.id,
          title: manifest.title,
          entryFileName: entry.name,
          relDir: safeRel,
          relPath: safeRel ? `${safeRel}/${entry.name}` : entry.name,
          pageCount: manifest.pages.length,
          sizeBytes: stat.size,
          hasCoverThumb,
          coverThumbRelPath,
          manifest
        })
        continue
      }

      if (ext === NOTIFY_BOOK_EXT) {
        try {
          const rawMarker = await fs.readFile(fullPath, 'utf8')
          const marker = NotifyBookMarkerSchema.safeParse(JSON.parse(rawMarker))
          if (!marker.success) continue
          const manifest = sidecars.get(marker.data.notebookId)
          if (!manifest) continue

          const sidecarDir = this.getItemSidecarDir(safeRel, manifest.id)
          const thumbAbs = join(sidecarDir, 'cover-thumb.webp')
          const hasCoverThumb = await pathExists(thumbAbs)
          const coverThumbRelPath = hasCoverThumb
            ? `${safeRel ? `${safeRel}/` : ''}${NOTIFY_INTERNAL_DIR}/items/${manifest.id}/cover-thumb.webp`
            : null
          const sizeBytes = await getDirectorySize(sidecarDir)

          notebooks.push({
            kind: 'notebook',
            id: manifest.id,
            title: manifest.title,
            entryFileName: entry.name,
            relDir: safeRel,
            relPath: safeRel ? `${safeRel}/${entry.name}` : entry.name,
            pageCount: manifest.pages.length,
            sizeBytes,
            hasCoverThumb,
            coverThumbRelPath,
            manifest
          })
        } catch {
          // skip unreadable marker
        }
      }
    }

    folders.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
    notebooks.sort((a, b) => a.title.localeCompare(b.title, undefined, { numeric: true }))

    return {
      relPath: safeRel,
      folderMeta,
      folders,
      notebooks
    }
  }

  async createFolder(
    parentRelPath: string,
    desiredName: string,
    options?: { color?: string; icon?: string | null }
  ): Promise<LibraryFolderEntry> {
    const safeParent = normalizeRelPath(parentRelPath)
    const parentAbs = resolveInsideVault(this.vaultRoot, safeParent)
    await fs.mkdir(parentAbs, { recursive: true })

    const uniqueName = await uniqueEntryName(parentAbs, desiredName)
    const folderRel = safeParent ? `${safeParent}/${uniqueName}` : uniqueName
    const folderAbs = resolveInsideVault(this.vaultRoot, folderRel)

    this.notifyWrite()
    await fs.mkdir(folderAbs, { recursive: true })
    const color = options?.color ?? FOLDER_COLORS[Math.floor(Math.random() * FOLDER_COLORS.length)].hex
    const meta = await this.ensureFolderMeta(folderRel, {
      color,
      icon: options?.icon ?? null
    })

    return {
      kind: 'folder',
      name: uniqueName,
      relPath: folderRel,
      parentRelPath: safeParent,
      itemCount: 0,
      meta
    }
  }

  async updateFolder(
    folderRelPath: string,
    patch: { name?: string; color?: string | null; icon?: string | null; pinned?: boolean }
  ): Promise<LibraryFolderEntry> {
    let currentRel = normalizeRelPath(folderRelPath)
    if (!currentRel) {
      throw new Error('Cannot rename or recolor vault root via updateFolder')
    }

    const parts = currentRel.split('/')
    const currentName = parts.pop()!
    const parentRel = parts.join('/')

    if (patch.name && patch.name.trim() && patch.name.trim() !== currentName) {
      const parentAbs = resolveInsideVault(this.vaultRoot, parentRel)
      const sanitizedNew = sanitizeWindowsName(patch.name.trim())
      const isCaseOnlyRename = sanitizedNew.toLowerCase() === currentName.toLowerCase()
      const safeNewName = isCaseOnlyRename
        ? sanitizedNew
        : await uniqueEntryName(parentAbs, patch.name)
      const oldAbs = resolveInsideVault(this.vaultRoot, currentRel)
      const newRel = parentRel ? `${parentRel}/${safeNewName}` : safeNewName
      const newAbs = resolveInsideVault(this.vaultRoot, newRel)
      this.notifyWrite()
      if (isCaseOnlyRename) {
        const tmpAbs = join(parentAbs, `${safeNewName}.__case_${Date.now()}`)
        await movePathSafe(oldAbs, tmpAbs)
        await movePathSafe(tmpAbs, newAbs)
      } else {
        await movePathSafe(oldAbs, newAbs)
      }
      currentRel = newRel
    }

    const existingMeta = await this.readFolderMeta(currentRel)
    const updatedMeta = FolderMetaSchema.parse({
      ...existingMeta,
      color: patch.color !== undefined ? patch.color : existingMeta.color,
      icon: patch.icon !== undefined ? patch.icon : existingMeta.icon,
      pinned: patch.pinned !== undefined ? patch.pinned : existingMeta.pinned,
      updatedAt: new Date().toISOString()
    })
    this.notifyWrite()
    await atomicWriteJson(join(this.getNotifyDir(currentRel), 'folder.json'), updatedMeta)

    const finalAbs = resolveInsideVault(this.vaultRoot, currentRel)
    const itemCount = await this.countDirectVisibleItems(finalAbs)
    return {
      kind: 'folder',
      name: currentRel.split('/').pop()!,
      relPath: currentRel,
      parentRelPath: parentRel,
      itemCount,
      meta: updatedMeta
    }
  }

  async createNotebook(
    parentRelPath: string,
    input: CreateNotebookInput
  ): Promise<LibraryNotebookEntry> {
    const safeParent = normalizeRelPath(parentRelPath)
    const parentAbs = resolveInsideVault(this.vaultRoot, safeParent)
    await fs.mkdir(parentAbs, { recursive: true })

    const markerName = await uniqueEntryName(parentAbs, input.title || 'Untitled Notebook', NOTIFY_BOOK_EXT)
    const title = basename(markerName, NOTIFY_BOOK_EXT)
    const id = makeId('nb')
    const now = new Date().toISOString()
    const size = PAGE_SIZES[input.pageSize ?? 'a4']
    const template = input.defaultTemplate ?? 'ruled-college'
    const paperColor = input.defaultPaperColor ?? '#1b1b22'

    const firstPage: PageRef = {
      id: makeId('pg'),
      kind: 'template',
      template,
      paperColor,
      lineSpacing: 28,
      width: size.width,
      height: size.height,
      rotation: 0,
      bookmarked: false,
      flag: 'none',
      hasAnnotations: false,
      hasAudio: false
    }

    const manifest = NotebookManifestSchema.parse({
      id,
      title,
      kind: 'notebook',
      sourcePdfName: null,
      sourceFingerprint: null,
      cover: CoverConfigSchema.parse(input.cover ?? {}),
      defaultTemplate: template,
      defaultPaperColor: paperColor,
      pages: [firstPage],
      createdAt: now,
      updatedAt: now
    })

    const sidecarDir = this.getItemSidecarDir(safeParent, id)
    this.notifyWrite()
    await atomicWriteJson(join(sidecarDir, 'manifest.json'), manifest)
    await atomicWriteJson(join(parentAbs, markerName), {
      schemaVersion: 1,
      notebookId: id,
      title
    })

    return {
      kind: 'notebook',
      id,
      title,
      entryFileName: markerName,
      relDir: safeParent,
      relPath: safeParent ? `${safeParent}/${markerName}` : markerName,
      pageCount: 1,
      sizeBytes: await getDirectorySize(sidecarDir),
      hasCoverThumb: false,
      coverThumbRelPath: null,
      manifest
    }
  }

  async importPdfFiles(
    parentRelPath: string,
    sourceFilePaths: string[]
  ): Promise<LibraryNotebookEntry[]> {
    const safeParent = normalizeRelPath(parentRelPath)
    const parentAbs = resolveInsideVault(this.vaultRoot, safeParent)
    await fs.mkdir(parentAbs, { recursive: true })

    const imported: LibraryNotebookEntry[] = []

    for (const srcPath of sourceFilePaths) {
      if (extname(srcPath).toLowerCase() !== '.pdf') continue
      const desiredBase = basename(srcPath, extname(srcPath))
      const destName = await uniqueEntryName(parentAbs, desiredBase, '.pdf')
      const destAbs = join(parentAbs, destName)

      this.notifyWrite()
      await fs.copyFile(srcPath, destAbs)

      const [fp, pages, stat] = await Promise.all([
        computeFileFingerprint(destAbs),
        inspectPdfPages(destAbs),
        fs.stat(destAbs)
      ])

      const now = new Date().toISOString()
      const title = basename(destName, '.pdf')
      const spineColor =
        SPINE_COLORS[Math.abs(title.length * 7 + pages.length) % SPINE_COLORS.length]

      const manifest = NotebookManifestSchema.parse({
        id: makeId('nb'),
        title,
        kind: 'pdf',
        sourcePdfName: destName,
        sourceFingerprint: fp,
        cover: {
          mode: 'tactile',
          style: 'kraft',
          coverColor: '#a8937f',
          spineColor,
          showLabel: true
        },
        pages,
        createdAt: now,
        updatedAt: now
      })

      const sidecarDir = this.getItemSidecarDir(safeParent, manifest.id)
      this.notifyWrite()
      await atomicWriteJson(join(sidecarDir, 'manifest.json'), manifest)

      imported.push({
        kind: 'pdf',
        id: manifest.id,
        title: manifest.title,
        entryFileName: destName,
        relDir: safeParent,
        relPath: safeParent ? `${safeParent}/${destName}` : destName,
        pageCount: pages.length,
        sizeBytes: stat.size,
        hasCoverThumb: false,
        coverThumbRelPath: null,
        manifest
      })
    }

    return imported
  }

  async readNotebookManifest(relDir: string, notebookId: string): Promise<NotebookManifest> {
    const safeRel = normalizeRelPath(relDir)
    const manifestPath = join(this.getItemSidecarDir(safeRel, notebookId), 'manifest.json')
    const raw = await fs.readFile(manifestPath, 'utf8')
    return NotebookManifestSchema.parse(JSON.parse(raw))
  }

  async updateNotebookManifest(
    relDir: string,
    notebookId: string,
    patch: Partial<
      Pick<
        NotebookManifest,
        | 'title'
        | 'cover'
        | 'defaultTemplate'
        | 'defaultPaperColor'
        | 'pages'
        | 'tags'
        | 'favorite'
        | 'flag'
        | 'lastPageIndex'
        | 'lastZoom'
        | 'lastOpenedAt'
      >
    >
  ): Promise<NotebookManifest> {
    const safeRel = normalizeRelPath(relDir)
    const dirAbs = resolveInsideVault(this.vaultRoot, safeRel)
    const existing = await this.readNotebookManifest(safeRel, notebookId)

    let nextSourcePdfName = existing.sourcePdfName
    let nextTitle = existing.title

    if (patch.title && patch.title.trim() && patch.title.trim() !== existing.title) {
      const sanitizedTitle = sanitizeWindowsName(patch.title.trim())
      const isCaseOnlyRename = sanitizedTitle.toLowerCase() === existing.title.toLowerCase()
      if (existing.kind === 'pdf' && existing.sourcePdfName) {
        const newPdfName = isCaseOnlyRename
          ? `${sanitizedTitle}.pdf`
          : await uniqueEntryName(dirAbs, patch.title, '.pdf')
        this.notifyWrite()
        const oldPdfAbs = join(dirAbs, existing.sourcePdfName)
        const newPdfAbs = join(dirAbs, newPdfName)
        if (isCaseOnlyRename && oldPdfAbs.toLowerCase() === newPdfAbs.toLowerCase()) {
          const tmpAbs = join(dirAbs, `${sanitizedTitle}.__case_${Date.now()}.pdf`)
          await movePathSafe(oldPdfAbs, tmpAbs)
          await movePathSafe(tmpAbs, newPdfAbs)
        } else {
          await movePathSafe(oldPdfAbs, newPdfAbs)
        }
        nextSourcePdfName = newPdfName
        nextTitle = basename(newPdfName, '.pdf')
      } else if (existing.kind === 'notebook') {
        const oldMarker = join(dirAbs, `${sanitizeWindowsName(existing.title)}${NOTIFY_BOOK_EXT}`)
        const newMarkerName = isCaseOnlyRename
          ? `${sanitizedTitle}${NOTIFY_BOOK_EXT}`
          : await uniqueEntryName(dirAbs, patch.title, NOTIFY_BOOK_EXT)
        nextTitle = basename(newMarkerName, NOTIFY_BOOK_EXT)
        this.notifyWrite()
        if (await pathExists(oldMarker)) {
          await fs.unlink(oldMarker).catch(() => {})
        }
        await atomicWriteJson(join(dirAbs, newMarkerName), {
          schemaVersion: 1,
          notebookId: existing.id,
          title: nextTitle
        })
      }
    }

    const updated = NotebookManifestSchema.parse({
      ...existing,
      ...patch,
      id: existing.id,
      kind: existing.kind,
      sourceFingerprint: existing.sourceFingerprint,
      createdAt: existing.createdAt,
      title: nextTitle,
      sourcePdfName: nextSourcePdfName,
      cover: patch.cover ? { ...existing.cover, ...patch.cover } : existing.cover,
      updatedAt: new Date().toISOString()
    })

    this.notifyWrite()
    await atomicWriteJson(
      join(this.getItemSidecarDir(safeRel, notebookId), 'manifest.json'),
      updated
    )
    return updated
  }

  async duplicateNotebook(relDir: string, notebookId: string): Promise<LibraryNotebookEntry> {
    const safeRel = normalizeRelPath(relDir)
    const dirAbs = resolveInsideVault(this.vaultRoot, safeRel)
    const existing = await this.readNotebookManifest(safeRel, notebookId)
    const newId = makeId('nb')
    const now = new Date().toISOString()

    const oldSidecar = this.getItemSidecarDir(safeRel, notebookId)
    const newSidecar = this.getItemSidecarDir(safeRel, newId)
    this.notifyWrite()
    await fs.cp(oldSidecar, newSidecar, { recursive: true })

    let entryFileName: string
    let newTitle: string
    let sourcePdfName: string | null = null
    let sizeBytes = 0

    if (existing.kind === 'pdf' && existing.sourcePdfName) {
      entryFileName = await uniqueEntryName(dirAbs, `${existing.title} Copy`, '.pdf')
      newTitle = basename(entryFileName, '.pdf')
      sourcePdfName = entryFileName
      await fs.copyFile(join(dirAbs, existing.sourcePdfName), join(dirAbs, entryFileName))
      const st = await fs.stat(join(dirAbs, entryFileName))
      sizeBytes = st.size
    } else {
      entryFileName = await uniqueEntryName(dirAbs, `${existing.title} Copy`, NOTIFY_BOOK_EXT)
      newTitle = basename(entryFileName, NOTIFY_BOOK_EXT)
      await atomicWriteJson(join(dirAbs, entryFileName), {
        schemaVersion: 1,
        notebookId: newId,
        title: newTitle
      })
      sizeBytes = await getDirectorySize(newSidecar)
    }

    const cloned = NotebookManifestSchema.parse({
      ...existing,
      id: newId,
      title: newTitle,
      sourcePdfName,
      createdAt: now,
      updatedAt: now
    })
    await atomicWriteJson(join(newSidecar, 'manifest.json'), cloned)

    const thumbAbs = join(newSidecar, 'cover-thumb.webp')
    const hasCoverThumb = await pathExists(thumbAbs)

    return {
      kind: cloned.kind,
      id: newId,
      title: newTitle,
      entryFileName,
      relDir: safeRel,
      relPath: safeRel ? `${safeRel}/${entryFileName}` : entryFileName,
      pageCount: cloned.pages.length,
      sizeBytes,
      hasCoverThumb,
      coverThumbRelPath: hasCoverThumb
        ? `${safeRel ? `${safeRel}/` : ''}${NOTIFY_INTERNAL_DIR}/items/${newId}/cover-thumb.webp`
        : null,
      manifest: cloned
    }
  }

  async moveItems(items: MoveItemRef[], destFolderRelPath: string): Promise<void> {
    const safeDest = normalizeRelPath(destFolderRelPath)
    const destAbs = resolveInsideVault(this.vaultRoot, safeDest)
    await fs.mkdir(destAbs, { recursive: true })

    for (const item of items) {
      const srcDirRel = normalizeRelPath(item.relDir)
      if (srcDirRel.toLowerCase() === safeDest.toLowerCase()) continue
      const srcDirAbs = resolveInsideVault(this.vaultRoot, srcDirRel)

      if (item.kind === 'folder') {
        const srcFolderRel = srcDirRel ? `${srcDirRel}/${item.entryName}` : item.entryName
        // Prevent moving a folder into itself or its own descendant
        if (
          safeDest.toLowerCase() === srcFolderRel.toLowerCase() ||
          safeDest.toLowerCase().startsWith(`${srcFolderRel.toLowerCase()}/`)
        ) {
          throw new Error(`Cannot move folder "${item.entryName}" into itself`)
        }
        const uniqueFolderName = await uniqueEntryName(destAbs, item.entryName)
        this.notifyWrite()
        await movePathSafe(join(srcDirAbs, item.entryName), join(destAbs, uniqueFolderName))
        continue
      }

      // Notebook or PDF
      const ext = extname(item.entryName)
      const base = basename(item.entryName, ext)
      const uniqueFile = await uniqueEntryName(destAbs, base, ext)
      this.notifyWrite()
      await movePathSafe(join(srcDirAbs, item.entryName), join(destAbs, uniqueFile))

      if (item.notebookId) {
        const srcSidecar = this.getItemSidecarDir(srcDirRel, item.notebookId)
        const destSidecar = this.getItemSidecarDir(safeDest, item.notebookId)
        await fs.mkdir(this.getItemsDir(safeDest), { recursive: true })
        if (await pathExists(srcSidecar)) {
          await movePathSafe(srcSidecar, destSidecar)
          // Update manifest if filename changed due to collision
          if (uniqueFile !== item.entryName) {
            const manifest = await this.readNotebookManifest(safeDest, item.notebookId)
            const newTitle = basename(uniqueFile, ext)
            await atomicWriteJson(join(destSidecar, 'manifest.json'), {
              ...manifest,
              title: newTitle,
              sourcePdfName: manifest.kind === 'pdf' ? uniqueFile : null,
              updatedAt: new Date().toISOString()
            })
            if (manifest.kind === 'notebook') {
              await atomicWriteJson(join(destAbs, uniqueFile), {
                schemaVersion: 1,
                notebookId: item.notebookId,
                title: newTitle
              })
            }
          }
        }
      }
    }
  }

  async softDeleteItems(items: MoveItemRef[]): Promise<TrashMeta[]> {
    const trashRoot = this.getTrashRoot()
    await fs.mkdir(trashRoot, { recursive: true })
    const trashed: TrashMeta[] = []

    for (const item of items) {
      const srcDirRel = normalizeRelPath(item.relDir)
      const srcDirAbs = resolveInsideVault(this.vaultRoot, srcDirRel)
      const srcEntryAbs = join(srcDirAbs, item.entryName)
      if (!(await pathExists(srcEntryAbs))) continue

      const trashId = makeId('tr')
      const trashItemDir = join(trashRoot, trashId)
      await fs.mkdir(trashItemDir, { recursive: true })

      let sizeBytes = 0
      const st = await fs.stat(srcEntryAbs)
      sizeBytes = st.isDirectory() ? await getDirectorySize(srcEntryAbs) : st.size

      this.notifyWrite()
      await movePathSafe(srcEntryAbs, join(trashItemDir, item.entryName))

      if (item.notebookId) {
        const srcSidecar = this.getItemSidecarDir(srcDirRel, item.notebookId)
        if (await pathExists(srcSidecar)) {
          sizeBytes += await getDirectorySize(srcSidecar)
          await movePathSafe(srcSidecar, join(trashItemDir, 'sidecar'))
        }
      }

      const meta = TrashMetaSchema.parse({
        trashId,
        kind: item.kind,
        name:
          item.kind === 'folder'
            ? item.entryName
            : basename(item.entryName, extname(item.entryName)),
        originalRelDir: srcDirRel,
        originalEntryName: item.entryName,
        notebookId: item.notebookId,
        deletedAt: new Date().toISOString(),
        sizeBytes
      })
      await atomicWriteJson(join(trashItemDir, 'trash-meta.json'), meta)
      trashed.push(meta)
    }

    return trashed
  }

  async listTrash(): Promise<TrashMeta[]> {
    const trashRoot = this.getTrashRoot()
    const items: TrashMeta[] = []
    try {
      const entries = await fs.readdir(trashRoot, { withFileTypes: true })
      for (const entry of entries) {
        if (!entry.isDirectory()) continue
        try {
          const raw = await fs.readFile(join(trashRoot, entry.name, 'trash-meta.json'), 'utf8')
          const parsed = TrashMetaSchema.safeParse(JSON.parse(raw))
          if (parsed.success) items.push(parsed.data)
        } catch {
          // ignore corrupt trash dir
        }
      }
    } catch {
      // trash empty
    }
    return items.sort((a, b) => b.deletedAt.localeCompare(a.deletedAt))
  }

  async restoreFromTrash(trashId: string): Promise<void> {
    const safeTrashId = sanitizeWindowsName(trashId)
    const trashItemDir = join(this.getTrashRoot(), safeTrashId)
    assertInsideVault(this.vaultRoot, trashItemDir)

    const raw = await fs.readFile(join(trashItemDir, 'trash-meta.json'), 'utf8')
    const meta = TrashMetaSchema.parse(JSON.parse(raw))

    const destDirAbs = resolveInsideVault(this.vaultRoot, meta.originalRelDir)
    await fs.mkdir(destDirAbs, { recursive: true })

    const ext = meta.kind === 'folder' ? '' : extname(meta.originalEntryName)
    const base =
      meta.kind === 'folder' ? meta.originalEntryName : basename(meta.originalEntryName, ext)
    const restoredName = await uniqueEntryName(destDirAbs, base, ext)

    this.notifyWrite()
    await movePathSafe(join(trashItemDir, meta.originalEntryName), join(destDirAbs, restoredName))

    if (meta.notebookId) {
      const trashSidecar = join(trashItemDir, 'sidecar')
      if (await pathExists(trashSidecar)) {
        await fs.mkdir(this.getItemsDir(meta.originalRelDir), { recursive: true })
        const destSidecar = this.getItemSidecarDir(meta.originalRelDir, meta.notebookId)
        await movePathSafe(trashSidecar, destSidecar)

        // If filename collided on restore, update manifest & marker so annotations stay linked!
        if (restoredName !== meta.originalEntryName) {
          const manifestPath = join(destSidecar, 'manifest.json')
          if (await pathExists(manifestPath)) {
            try {
              const mRaw = await fs.readFile(manifestPath, 'utf8')
              const existingM = NotebookManifestSchema.parse(JSON.parse(mRaw))
              const nextTitle = basename(restoredName, ext)
              const updatedM = NotebookManifestSchema.parse({
                ...existingM,
                title: nextTitle,
                sourcePdfName: existingM.kind === 'pdf' ? restoredName : existingM.sourcePdfName,
                updatedAt: new Date().toISOString()
              })
              await atomicWriteJson(manifestPath, updatedM)
              if (existingM.kind === 'notebook') {
                await atomicWriteJson(join(destDirAbs, restoredName), {
                  schemaVersion: 1,
                  notebookId: existingM.id,
                  title: nextTitle
                })
              }
            } catch {
              // Keep restored files intact if manifest parse fails
            }
          }
        }
      }
    }

    await fs.rm(trashItemDir, { recursive: true, force: true })
  }

  async deletePermanentlyFromTrash(trashId: string): Promise<void> {
    const safeTrashId = sanitizeWindowsName(trashId)
    const trashItemDir = join(this.getTrashRoot(), safeTrashId)
    assertInsideVault(this.vaultRoot, trashItemDir)
    this.notifyWrite()
    await fs.rm(trashItemDir, { recursive: true, force: true })
  }

  async emptyTrash(): Promise<void> {
    const trashRoot = this.getTrashRoot()
    this.notifyWrite()
    await fs.rm(trashRoot, { recursive: true, force: true })
    await fs.mkdir(trashRoot, { recursive: true })
  }

  async walkAllNotebooks(): Promise<{
    folders: LibraryFolderEntry[]
    notebooks: LibraryNotebookEntry[]
  }> {
    const allFolders: LibraryFolderEntry[] = []
    const allNotebooks: LibraryNotebookEntry[] = []

    const visit = async (relDir: string): Promise<void> => {
      const listing = await this.listDirectory(relDir)
      for (const f of listing.folders) {
        allFolders.push(f)
        await visit(f.relPath)
      }
      for (const n of listing.notebooks) {
        allNotebooks.push(n)
      }
    }

    await visit('')
    return { folders: allFolders, notebooks: allNotebooks }
  }

  async listRecent(limit = 20): Promise<LibraryNotebookEntry[]> {
    const { notebooks } = await this.walkAllNotebooks()
    return notebooks
      .sort((a, b) => {
        const aTime = a.manifest.lastOpenedAt ?? a.manifest.updatedAt
        const bTime = b.manifest.lastOpenedAt ?? b.manifest.updatedAt
        return bTime.localeCompare(aTime)
      })
      .slice(0, limit)
  }

  async listFavorites(): Promise<LibraryNotebookEntry[]> {
    const { notebooks } = await this.walkAllNotebooks()
    return notebooks.filter((n) => n.manifest.favorite)
  }

  async listByFlag(flag: RevisionFlag): Promise<LibraryNotebookEntry[]> {
    const { notebooks } = await this.walkAllNotebooks()
    return notebooks.filter(
      (n) => n.manifest.flag === flag || n.manifest.pages.some((p) => p.flag === flag)
    )
  }

  async listByTag(tag: string): Promise<LibraryNotebookEntry[]> {
    const target = tag.toLowerCase()
    const { notebooks } = await this.walkAllNotebooks()
    return notebooks.filter((n) => n.manifest.tags.some((t) => t.toLowerCase() === target))
  }

  async getVaultStats(): Promise<VaultStats> {
    const [{ folders, notebooks }, trash] = await Promise.all([
      this.walkAllNotebooks(),
      this.listTrash()
    ])
    let pdfCount = 0
    let notebookCount = 0
    let totalPages = 0
    let totalBytes = 0

    for (const n of notebooks) {
      if (n.kind === 'pdf') pdfCount += 1
      else notebookCount += 1
      totalPages += n.pageCount
      totalBytes += n.sizeBytes
    }

    return {
      vaultPath: this.vaultRoot,
      folderCount: folders.length,
      notebookCount,
      pdfCount,
      totalPages,
      totalBytes,
      trashCount: trash.length
    }
  }
}
