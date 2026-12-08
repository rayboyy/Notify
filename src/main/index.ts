import { app, BrowserWindow } from 'electron'
import { loadSettings } from './settings'
import { createMainWindow, getMainWindow } from './window'
import {
  activateVault,
  getActiveVaultRoot,
  registerIpcHandlers,
  stopVaultWatcher
} from './ipc/registerHandlers'
import { registerVaultProtocolHandler, registerVaultSchemePrivilege } from './protocol'
import { initAutoUpdater } from './updater'

registerVaultSchemePrivilege()

const gotSingleInstanceLock = app.requestSingleInstanceLock()

if (!gotSingleInstanceLock) {
  app.quit()
} else {
  app.on('second-instance', () => {
    const win = getMainWindow()
    if (!win) return
    if (win.isMinimized()) win.restore()
    win.focus()
  })

  app.whenReady().then(async () => {
    app.setAppUserModelId('com.notify.desktop')
    registerVaultProtocolHandler(getActiveVaultRoot)
    registerIpcHandlers()

    const settings = await loadSettings()
    if (settings.vaultPath) {
      await activateVault(settings.vaultPath).catch(() => {
        // Vault folder may have been moved/unmounted; user can re-select in UI
      })
    }

    createMainWindow(settings)
    initAutoUpdater()

    app.on('activate', async () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        const latest = await loadSettings()
        createMainWindow(latest)
      }
    })
  })

  app.on('before-quit', () => {
    void stopVaultWatcher()
  })

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit()
    }
  })
}
