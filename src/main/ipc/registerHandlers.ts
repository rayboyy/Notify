import { app, dialog, ipcMain, shell } from 'electron'
import { join, resolve } from 'path'
import { z } from 'zod'
import { AppSettingsPatchSchema } from '@shared/settingsSchema'
import {
  CoverConfigSchema,
  PageAnnotationDataSchema,
  PaperTemplateSchema,
  RevisionFlagSchema
} from '@shared/schemas'
import type { VaultInitResult } from '@shared/types'
import { loadSettings, updateSettings } from '../settings'
import { applyWindowAppearance, getMainWindow, getWindowState } from '../window'
import { VaultService, type MoveItemRef } from '../storage/vaultService'
import { AnnotationService } from '../storage/annotationService'
import { VaultWatcher } from '../storage/watcher'
import { resolveInsideVault } from '../storage/paths'

const NonEmptyString = z.string().min(1)
const RelPathSchema = z.string().default('')

const MoveItemSchema = z.object({
  kind: z.enum(['folder', 'pdf', 'notebook']),
  relDir: z.string(),
  entryName: z.string().min(1),
  notebookId: z.string().optional()
})

const CreateNotebookSchema = z.object({
  title: z.string().min(1),
  cover: CoverConfigSchema.partial().optional(),
  defaultTemplate: PaperTemplateSchema.optional(),
  defaultPaperColor: z.string().optional(),
  pageSize: z.enum(['a4', 'a4-landscape', 'letter', 'slide-16-9', 'slide-4-3', 'legal']).optional()
})

let activeVault: VaultService | null = null
let activeAnnotations: AnnotationService | null = null

const vaultWatcher = new VaultWatcher((event) => {
  const win = getMainWindow()
  if (win && !win.isDestroyed()) {
    win.webContents.send('vault:changed', event)
  }
})

export function getActiveVaultRoot(): string | null {
  return activeVault?.vaultRoot ?? null
}

export async function activateVault(vaultPath: string): Promise<VaultService> {
  const resolved = resolve(vaultPath)
  const service = new VaultService(resolved, () => vaultWatcher.markInternalWrite())
  await service.initVault()
  activeVault = service
  activeAnnotations = new AnnotationService(service)
  await vaultWatcher.start(resolved)
  return service
}

export async function stopVaultWatcher(): Promise<void> {
  await vaultWatcher.stop()
}

function requireVault(): { vault: VaultService; annotations: AnnotationService } {
  if (!activeVault || !activeAnnotations) {
    throw new Error('No active Notify vault initialized.')
  }
  return { vault: activeVault, annotations: activeAnnotations }
}

export function registerIpcHandlers(): void {
  // Window controls
  ipcMain.handle('window:minimize', () => {
    getMainWindow()?.minimize()
  })

  ipcMain.handle('window:toggle-maximize', () => {
    const win = getMainWindow()
    if (!win) return
    if (win.isMaximized()) win.unmaximize()
    else win.maximize()
  })

  ipcMain.handle('window:toggle-fullscreen', () => {
    const win = getMainWindow()
    if (!win) return
    win.setFullScreen(!win.isFullScreen())
  })

  ipcMain.handle('window:close', () => {
    getMainWindow()?.close()
  })

  ipcMain.handle('window:get-state', () => {
    const win = getMainWindow()
    if (!win) {
      return { isMaximized: false, isFullScreen: false, isFocused: false }
    }
    return getWindowState(win)
  })

  // Settings
  ipcMain.handle('settings:get', async () => loadSettings())

  ipcMain.handle('settings:update', async (_event, rawPatch: unknown) => {
    const patch = AppSettingsPatchSchema.parse(rawPatch)
    const updated = await updateSettings(patch)
    if (patch.theme !== undefined || patch.useMicaBackdrop !== undefined) {
      applyWindowAppearance(updated.theme, updated.useMicaBackdrop)
    }
    return updated
  })

  // Vault lifecycle & native Windows dialogs
  ipcMain.handle('vault:get-default-path', () => join(app.getPath('documents'), 'Notify'))

  ipcMain.handle('vault:pick-folder', async () => {
    const win = getMainWindow()
    const result = await dialog.showOpenDialog(win ?? undefined!, {
      title: 'Choose Notify Library Folder',
      defaultPath: join(app.getPath('documents'), 'Notify'),
      properties: ['openDirectory', 'createDirectory', 'promptToCreate']
    })
    return result.canceled || result.filePaths.length === 0 ? null : result.filePaths[0]
  })

  ipcMain.handle('vault:pick-pdf-files', async () => {
    const win = getMainWindow()
    const result = await dialog.showOpenDialog(win ?? undefined!, {
      title: 'Import PDF Files into Notify',
      filters: [{ name: 'PDF Documents', extensions: ['pdf'] }],
      properties: ['openFile', 'multiSelections']
    })
    return result.canceled ? [] : result.filePaths
  })

  ipcMain.handle('vault:init', async (_event, rawPath: unknown): Promise<VaultInitResult> => {
    const vaultPath = resolve(NonEmptyString.parse(rawPath))
    try {
      const tempService = new VaultService(vaultPath, () => vaultWatcher.markInternalWrite())
      const { created } = await tempService.initVault()
      activeVault = tempService
      activeAnnotations = new AnnotationService(tempService)
      await vaultWatcher.start(vaultPath)

      const current = await loadSettings()
      const recentVaults = [
        vaultPath,
        ...current.recentVaults.filter((v) => v.toLowerCase() !== vaultPath.toLowerCase())
      ].slice(0, 8)

      await updateSettings({
        vaultPath,
        recentVaults,
        onboardingCompleted: true
      })

      return { ok: true, vaultPath, created }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to initialize vault folder.'
      return { ok: false, vaultPath, created: false, error: message }
    }
  })

  ipcMain.handle('vault:reveal-in-explorer', async (_event, rawTarget: unknown): Promise<boolean> => {
    const target = NonEmptyString.parse(rawTarget)
    // Allow either an absolute path (vault root) or a vault-relative path
    let absPath: string
    if (/^[a-zA-Z]:/.test(target) || target.startsWith('\\\\')) {
      absPath = resolve(target)
    } else {
      const { vault } = requireVault()
      absPath = resolveInsideVault(vault.vaultRoot, target)
    }
    const err = await shell.openPath(absPath)
    return err === ''
  })

  ipcMain.handle('vault:get-stats', async () => {
    const { vault } = requireVault()
    return vault.getVaultStats()
  })

  // Filesystem Library Operations
  ipcMain.handle('fs:list-directory', async (_e, relPath?: unknown) => {
    const { vault } = requireVault()
    return vault.listDirectory(RelPathSchema.parse(relPath ?? ''))
  })

  ipcMain.handle('fs:list-all', async () => {
    const { vault } = requireVault()
    return vault.walkAllNotebooks()
  })

  ipcMain.handle('fs:list-recent', async (_e, limit?: unknown) => {
    const { vault } = requireVault()
    const n = z.number().int().min(1).max(200).default(24).parse(limit ?? 24)
    return vault.listRecent(n)
  })

  ipcMain.handle('fs:list-favorites', async () => {
    const { vault } = requireVault()
    return vault.listFavorites()
  })

  ipcMain.handle('fs:list-by-flag', async (_e, rawFlag: unknown) => {
    const { vault } = requireVault()
    return vault.listByFlag(RevisionFlagSchema.parse(rawFlag))
  })

  ipcMain.handle('fs:list-by-tag', async (_e, rawTag: unknown) => {
    const { vault } = requireVault()
    return vault.listByTag(NonEmptyString.parse(rawTag))
  })

  ipcMain.handle(
    'fs:create-folder',
    async (_e, parentRelPath: unknown, name: unknown, options?: unknown) => {
      const { vault } = requireVault()
      const opts = z
        .object({ color: z.string().optional(), icon: z.string().nullable().optional() })
        .optional()
        .parse(options)
      return vault.createFolder(RelPathSchema.parse(parentRelPath), NonEmptyString.parse(name), opts)
    }
  )

  ipcMain.handle('fs:update-folder', async (_e, folderRelPath: unknown, rawPatch: unknown) => {
    const { vault } = requireVault()
    const patch = z
      .object({
        name: z.string().optional(),
        color: z.string().nullable().optional(),
        icon: z.string().nullable().optional(),
        pinned: z.boolean().optional()
      })
      .parse(rawPatch)
    return vault.updateFolder(NonEmptyString.parse(folderRelPath), patch)
  })

  ipcMain.handle('fs:create-notebook', async (_e, parentRelPath: unknown, rawInput: unknown) => {
    const { vault } = requireVault()
    const input = CreateNotebookSchema.parse(rawInput)
    return vault.createNotebook(RelPathSchema.parse(parentRelPath), input)
  })

  ipcMain.handle('fs:import-pdfs', async (_e, parentRelPath: unknown, rawFiles: unknown) => {
    const { vault } = requireVault()
    const files = z.array(NonEmptyString).parse(rawFiles)
    return vault.importPdfFiles(RelPathSchema.parse(parentRelPath), files)
  })

  ipcMain.handle('fs:read-manifest', async (_e, relDir: unknown, notebookId: unknown) => {
    const { vault } = requireVault()
    return vault.readNotebookManifest(RelPathSchema.parse(relDir), NonEmptyString.parse(notebookId))
  })

  ipcMain.handle(
    'fs:update-manifest',
    async (_e, relDir: unknown, notebookId: unknown, rawPatch: unknown) => {
      const { vault } = requireVault()
      return vault.updateNotebookManifest(
        RelPathSchema.parse(relDir),
        NonEmptyString.parse(notebookId),
        rawPatch as Record<string, unknown>
      )
    }
  )

  ipcMain.handle('fs:duplicate-notebook', async (_e, relDir: unknown, notebookId: unknown) => {
    const { vault } = requireVault()
    return vault.duplicateNotebook(RelPathSchema.parse(relDir), NonEmptyString.parse(notebookId))
  })

  ipcMain.handle('fs:move-items', async (_e, rawItems: unknown, destFolderRelPath: unknown) => {
    const { vault } = requireVault()
    const items = z.array(MoveItemSchema).parse(rawItems) as MoveItemRef[]
    await vault.moveItems(items, RelPathSchema.parse(destFolderRelPath))
  })

  ipcMain.handle('fs:soft-delete-items', async (_e, rawItems: unknown) => {
    const { vault } = requireVault()
    const items = z.array(MoveItemSchema).parse(rawItems) as MoveItemRef[]
    return vault.softDeleteItems(items)
  })

  ipcMain.handle('fs:list-trash', async () => {
    const { vault } = requireVault()
    return vault.listTrash()
  })

  ipcMain.handle('fs:restore-trash', async (_e, rawTrashId: unknown) => {
    const { vault } = requireVault()
    await vault.restoreFromTrash(NonEmptyString.parse(rawTrashId))
  })

  ipcMain.handle('fs:delete-trash-item', async (_e, rawTrashId: unknown) => {
    const { vault } = requireVault()
    await vault.deletePermanentlyFromTrash(NonEmptyString.parse(rawTrashId))
  })

  ipcMain.handle('fs:empty-trash', async () => {
    const { vault } = requireVault()
    await vault.emptyTrash()
  })

  // Per-page Annotations, Assets & Cache
  ipcMain.handle(
    'annotations:load-page',
    async (_e, relDir: unknown, notebookId: unknown, pageId: unknown) => {
      const { annotations } = requireVault()
      return annotations.loadPageAnnotations(
        RelPathSchema.parse(relDir),
        NonEmptyString.parse(notebookId),
        NonEmptyString.parse(pageId)
      )
    }
  )

  ipcMain.handle(
    'annotations:save-page',
    async (
      _e,
      relDir: unknown,
      notebookId: unknown,
      pageId: unknown,
      rawData: unknown,
      compress?: unknown
    ) => {
      const { annotations } = requireVault()
      const data = PageAnnotationDataSchema.parse(rawData)
      return annotations.savePageAnnotations(
        RelPathSchema.parse(relDir),
        NonEmptyString.parse(notebookId),
        NonEmptyString.parse(pageId),
        data,
        typeof compress === 'boolean' ? compress : true
      )
    }
  )

  ipcMain.handle(
    'annotations:save-asset',
    async (_e, relDir: unknown, notebookId: unknown, bytes: Uint8Array, ext: unknown) => {
      const { annotations } = requireVault()
      return annotations.saveAsset(
        RelPathSchema.parse(relDir),
        NonEmptyString.parse(notebookId),
        bytes,
        NonEmptyString.parse(ext)
      )
    }
  )

  ipcMain.handle(
    'annotations:save-audio',
    async (_e, relDir: unknown, notebookId: unknown, bytes: Uint8Array, ext?: unknown) => {
      const { annotations } = requireVault()
      return annotations.saveAudio(
        RelPathSchema.parse(relDir),
        NonEmptyString.parse(notebookId),
        bytes,
        typeof ext === 'string' ? ext : 'webm'
      )
    }
  )

  ipcMain.handle(
    'annotations:save-cover-thumb',
    async (_e, relDir: unknown, notebookId: unknown, webpBytes: Uint8Array) => {
      const { annotations } = requireVault()
      await annotations.saveCoverThumb(
        RelPathSchema.parse(relDir),
        NonEmptyString.parse(notebookId),
        webpBytes
      )
    }
  )

  ipcMain.handle(
    'annotations:save-ink-cache',
    async (_e, relDir: unknown, notebookId: unknown, pageId: unknown, webpBytes: Uint8Array) => {
      const { annotations } = requireVault()
      await annotations.savePageInkCache(
        RelPathSchema.parse(relDir),
        NonEmptyString.parse(notebookId),
        NonEmptyString.parse(pageId),
        webpBytes
      )
    }
  )
}
