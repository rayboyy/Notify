import { app, BrowserWindow, ipcMain, screen } from 'electron'
import { join } from 'path'
import { THEME_BACKGROUNDS, type AppSettings, type ThemeId } from '@shared/settingsSchema'
import type { WindowState } from '@shared/types'
import { updateSettings } from './settings'

let mainWindow: BrowserWindow | null = null
let saveBoundsTimer: NodeJS.Timeout | null = null
let forceClosing = false

export function markForceClosing(): void {
  forceClosing = true
}

function getSafeBounds(bounds: AppSettings['windowBounds']): Electron.Rectangle | { width: number; height: number } {
  const width = Math.max(900, bounds.width)
  const height = Math.max(620, bounds.height)

  if (typeof bounds.x === 'number' && typeof bounds.y === 'number') {
    const targetDisplay = screen.getDisplayMatching({ x: bounds.x, y: bounds.y, width, height })
    const workArea = targetDisplay.workArea
    const clampedX = Math.min(Math.max(bounds.x, workArea.x), workArea.x + workArea.width - 200)
    const clampedY = Math.min(Math.max(bounds.y, workArea.y), workArea.y + workArea.height - 120)
    return {
      x: clampedX,
      y: clampedY,
      width: Math.min(width, workArea.width),
      height: Math.min(height, workArea.height)
    }
  }

  return { width, height }
}

export function getWindowState(win: BrowserWindow): WindowState {
  return {
    isMaximized: win.isMaximized(),
    isFullScreen: win.isFullScreen(),
    isFocused: win.isFocused()
  }
}

function broadcastWindowState(win: BrowserWindow): void {
  if (win.isDestroyed()) return
  win.webContents.send('window:state-changed', getWindowState(win))
}

function scheduleBoundsSave(win: BrowserWindow): void {
  if (saveBoundsTimer) clearTimeout(saveBoundsTimer)
  saveBoundsTimer = setTimeout(() => {
    if (win.isDestroyed() || win.isFullScreen()) return
    const isMaximized = win.isMaximized()
    const rect = isMaximized ? win.getNormalBounds() : win.getBounds()
    void updateSettings({
      windowBounds: {
        x: Math.round(rect.x),
        y: Math.round(rect.y),
        width: Math.max(900, Math.round(rect.width)),
        height: Math.max(620, Math.round(rect.height)),
        isMaximized
      }
    })
  }, 350)
}

export function applyWindowAppearance(theme: ThemeId, useMicaBackdrop: boolean): void {
  if (!mainWindow || mainWindow.isDestroyed()) return
  const bg = THEME_BACKGROUNDS[theme]
  mainWindow.setBackgroundColor(bg)

  if (process.platform === 'win32') {
    try {
      mainWindow.setBackgroundMaterial(useMicaBackdrop ? 'mica' : 'none')
    } catch {
      // Gracefully ignore on older Windows builds without Mica support.
    }
  }
}

export function createMainWindow(settings: AppSettings): BrowserWindow {
  const safeBounds = getSafeBounds(settings.windowBounds)
  const bg = THEME_BACKGROUNDS[settings.theme]

  const iconPath = app.isPackaged
    ? join(process.resourcesPath, 'icon.ico')
    : join(__dirname, '../../resources/icon.ico')

  const win = new BrowserWindow({
    ...safeBounds,
    minWidth: 900,
    minHeight: 620,
    frame: false,
    show: false,
    icon: iconPath,
    backgroundColor: bg,
    backgroundMaterial: process.platform === 'win32' && settings.useMicaBackdrop ? 'mica' : 'none',
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: true
    }
  })

  mainWindow = win

  win.once('ready-to-show', () => {
    if (settings.windowBounds.isMaximized) {
      win.maximize()
    }
    win.show()
    broadcastWindowState(win)
  })

  win.on('maximize', () => {
    broadcastWindowState(win)
    scheduleBoundsSave(win)
  })
  win.on('unmaximize', () => {
    broadcastWindowState(win)
    scheduleBoundsSave(win)
  })
  win.on('enter-full-screen', () => broadcastWindowState(win))
  win.on('leave-full-screen', () => broadcastWindowState(win))
  win.on('focus', () => broadcastWindowState(win))
  win.on('blur', () => broadcastWindowState(win))
  win.on('resize', () => scheduleBoundsSave(win))
  win.on('move', () => scheduleBoundsSave(win))

  let allowClose = false
  let closingInProgress = false
  win.on('close', (e) => {
    if (allowClose || forceClosing || win.isDestroyed()) return
    e.preventDefault()
    if (closingInProgress) return
    closingInProgress = true

    const finishClose = () => {
      if (allowClose) return
      allowClose = true
      ipcMain.removeListener('window:confirm-close', onConfirm)
      clearTimeout(fallbackTimer)
      if (!win.isDestroyed()) win.close()
    }

    const onConfirm = () => finishClose()
    const fallbackTimer = setTimeout(finishClose, 1200)
    ipcMain.once('window:confirm-close', onConfirm)

    try {
      win.webContents.send('window:before-close')
    } catch {
      finishClose()
    }
  })

  win.on('closed', () => {
    if (saveBoundsTimer) clearTimeout(saveBoundsTimer)
    mainWindow = null
  })

  if (process.env['ELECTRON_RENDERER_URL']) {
    void win.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    void win.loadFile(join(__dirname, '../renderer/index.html'))
  }

  return win
}

export function getMainWindow(): BrowserWindow | null {
  return mainWindow && !mainWindow.isDestroyed() ? mainWindow : null
}
