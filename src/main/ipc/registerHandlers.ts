import { app, dialog, ipcMain, shell } from 'electron'
import { promises as fs } from 'fs'
import { join, resolve } from 'path'
import { z } from 'zod'
import { AppSettingsPatchSchema } from '@shared/settingsSchema'
import type { VaultInitResult } from '@shared/types'
import { loadSettings, updateSettings } from '../settings'
import { applyWindowAppearance, getMainWindow, getWindowState } from '../window'

const FolderPathSchema = z.string().min(1)

export function registerIpcHandlers(): void {
  // Window controls
  ipcMain.handle('window:minimize', () => {
    getMainWindow()?.minimize()
  })

  ipcMain.handle('window:toggle-maximize', () => {
    const win = getMainWindow()
    if (!win) return
    if (win.isMaximized()) {
      win.unmaximize()
    } else {
      win.maximize()
    }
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
  ipcMain.handle('settings:get', async () => {
    return loadSettings()
  })

  ipcMain.handle('settings:update', async (_event, rawPatch: unknown) => {
    const patch = AppSettingsPatchSchema.parse(rawPatch)
    const updated = await updateSettings(patch)
    if (patch.theme !== undefined || patch.useMicaBackdrop !== undefined) {
      applyWindowAppearance(updated.theme, updated.useMicaBackdrop)
    }
    return updated
  })

  // Vault onboarding & local Windows folder actions
  ipcMain.handle('vault:get-default-path', () => {
    return join(app.getPath('documents'), 'Notify')
  })

  ipcMain.handle('vault:pick-folder', async () => {
    const win = getMainWindow()
    const result = await dialog.showOpenDialog(win ?? undefined!, {
      title: 'Choose Notify Library Folder',
      defaultPath: join(app.getPath('documents'), 'Notify'),
      properties: ['openDirectory', 'createDirectory', 'promptToCreate']
    })
    if (result.canceled || result.filePaths.length === 0) {
      return null
    }
    return result.filePaths[0]
  })

  ipcMain.handle('vault:init', async (_event, rawPath: unknown): Promise<VaultInitResult> => {
    const parsedPath = FolderPathSchema.parse(rawPath)
    const vaultPath = resolve(parsedPath)

    try {
      await fs.mkdir(vaultPath, { recursive: true })
      const notifyDir = join(vaultPath, '.notify')
      await fs.mkdir(notifyDir, { recursive: true })

      const vaultMetaPath = join(vaultPath, '.notify-vault.json')
      let created = false
      try {
        await fs.access(vaultMetaPath)
      } catch {
        created = true
        const now = new Date().toISOString()
        await fs.writeFile(
          vaultMetaPath,
          JSON.stringify(
            {
              schemaVersion: 1,
              name: 'Notify Library',
              createdAt: now,
              updatedAt: now
            },
            null,
            2
          ),
          'utf8'
        )
      }

      const rootFolderMetaPath = join(notifyDir, 'folder.json')
      try {
        await fs.access(rootFolderMetaPath)
      } catch {
        const now = new Date().toISOString()
        await fs.writeFile(
          rootFolderMetaPath,
          JSON.stringify(
            {
              schemaVersion: 1,
              color: null,
              icon: null,
              sortBy: 'name',
              sortDir: 'asc',
              createdAt: now,
              updatedAt: now
            },
            null,
            2
          ),
          'utf8'
        )
      }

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

  ipcMain.handle('vault:reveal-in-explorer', async (_event, rawPath: unknown): Promise<boolean> => {
    const folderPath = resolve(FolderPathSchema.parse(rawPath))
    const err = await shell.openPath(folderPath)
    return err === ''
  })
}
