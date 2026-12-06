import { app, BrowserWindow } from 'electron'
import { loadSettings } from './settings'
import { createMainWindow, getMainWindow } from './window'
import { registerIpcHandlers } from './ipc/registerHandlers'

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
    registerIpcHandlers()
    const settings = await loadSettings()
    createMainWindow(settings)

    app.on('activate', async () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        const latest = await loadSettings()
        createMainWindow(latest)
      }
    })
  })

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit()
    }
  })
}
