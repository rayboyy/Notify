import { app, BrowserWindow, ipcMain } from 'electron'
import { autoUpdater } from 'electron-updater'
import type { UpdateState } from '@shared/types'
import { markForceClosing } from './window'

let state: UpdateState = {
  status: 'idle',
  currentVersion: app.getVersion(),
  availableVersion: null,
  progress: 0,
  error: null
}

function broadcast(patch: Partial<UpdateState>): void {
  state = { ...state, ...patch }
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) {
      win.webContents.send('updater:state-changed', state)
    }
  }
}

export function initAutoUpdater(): void {
  state = {
    status: 'idle',
    currentVersion: app.getVersion(),
    availableVersion: null,
    progress: 0,
    error: null
  }

  autoUpdater.autoDownload = false
  autoUpdater.autoInstallOnAppQuit = true

  autoUpdater.on('checking-for-update', () => {
    broadcast({ status: 'checking', error: null })
  })

  autoUpdater.on('update-available', (info) => {
    broadcast({
      status: 'available',
      availableVersion: info.version,
      progress: 0,
      error: null
    })
  })

  autoUpdater.on('update-not-available', () => {
    broadcast({
      status: 'not-available',
      availableVersion: null,
      progress: 0,
      error: null
    })
  })

  autoUpdater.on('download-progress', (prog) => {
    broadcast({
      status: 'downloading',
      progress: Math.round(prog.percent ?? 0),
      error: null
    })
  })

  autoUpdater.on('update-downloaded', (info) => {
    broadcast({
      status: 'downloaded',
      availableVersion: info.version,
      progress: 100,
      error: null
    })
  })

  autoUpdater.on('error', (err) => {
    broadcast({
      status: 'error',
      error: err instanceof Error ? err.message : String(err)
    })
  })

  ipcMain.handle('updater:get-state', () => state)

  ipcMain.handle('updater:check', async () => {
    if (!app.isPackaged) {
      broadcast({
        status: 'not-available',
        availableVersion: null,
        error: null
      })
      return state
    }
    try {
      await autoUpdater.checkForUpdates()
    } catch (err) {
      broadcast({
        status: 'error',
        error: err instanceof Error ? err.message : String(err)
      })
    }
    return state
  })

  ipcMain.handle('updater:download', async () => {
    if (!app.isPackaged) return state
    try {
      broadcast({ status: 'downloading', progress: 0, error: null })
      await autoUpdater.downloadUpdate()
    } catch (err) {
      broadcast({
        status: 'error',
        error: err instanceof Error ? err.message : String(err)
      })
    }
    return state
  })

  ipcMain.handle('updater:install', () => {
    if (!app.isPackaged) return
    // Allow immediate window teardown (renderer already flushes dirty pages before calling installUpdate)
    markForceClosing()
    // isSilent = true (no NSIS uninstall/setup wizard), isForceRunAfter = true (auto-relaunch updated app)
    autoUpdater.quitAndInstall(true, true)
  })

  // Quiet background check 4 seconds after launch in packaged builds
  if (app.isPackaged) {
    setTimeout(() => {
      void autoUpdater.checkForUpdates().catch(() => {
        // Ignore offline/network errors during background startup check
      })
    }, 4000)
  }
}
