import { contextBridge, ipcRenderer } from 'electron'
import type { AppSettingsPatch } from '@shared/settingsSchema'
import type { NotifyAPI, WindowState } from '@shared/types'

const notifyAPI: NotifyAPI = {
  platform: process.platform,
  versions: {
    electron: process.versions.electron,
    chrome: process.versions.chrome,
    node: process.versions.node
  },
  window: {
    minimize: () => ipcRenderer.invoke('window:minimize'),
    toggleMaximize: () => ipcRenderer.invoke('window:toggle-maximize'),
    toggleFullscreen: () => ipcRenderer.invoke('window:toggle-fullscreen'),
    close: () => ipcRenderer.invoke('window:close'),
    getState: () => ipcRenderer.invoke('window:get-state'),
    onStateChange: (callback: (state: WindowState) => void) => {
      const listener = (_event: Electron.IpcRendererEvent, state: WindowState): void => {
        callback(state)
      }
      ipcRenderer.on('window:state-changed', listener)
      return () => {
        ipcRenderer.removeListener('window:state-changed', listener)
      }
    }
  },
  settings: {
    get: () => ipcRenderer.invoke('settings:get'),
    update: (patch: AppSettingsPatch) => ipcRenderer.invoke('settings:update', patch)
  },
  vault: {
    getDefaultPath: () => ipcRenderer.invoke('vault:get-default-path'),
    pickFolder: () => ipcRenderer.invoke('vault:pick-folder'),
    initVault: (folderPath: string) => ipcRenderer.invoke('vault:init', folderPath),
    revealInExplorer: (folderPath: string) => ipcRenderer.invoke('vault:reveal-in-explorer', folderPath)
  }
}

contextBridge.exposeInMainWorld('notifyAPI', notifyAPI)
