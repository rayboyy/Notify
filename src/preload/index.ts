import { contextBridge, ipcRenderer, webUtils } from 'electron'
import type { AppSettingsPatch } from '@shared/settingsSchema'
import type {
  CreateNotebookPayload,
  MoveItemRef,
  NotifyAPI,
  UpdateState,
  VaultChangeEvent,
  WindowState
} from '@shared/types'
import type { NotebookManifest, PageAnnotationData, RevisionFlag } from '@shared/schemas'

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
    },
    onBeforeClose: (callback: () => void) => {
      const listener = (): void => {
        callback()
      }
      ipcRenderer.on('window:before-close', listener)
      return () => {
        ipcRenderer.removeListener('window:before-close', listener)
      }
    },
    confirmClose: () => {
      ipcRenderer.send('window:confirm-close')
    }
  },
  settings: {
    get: () => ipcRenderer.invoke('settings:get'),
    update: (patch: AppSettingsPatch) => ipcRenderer.invoke('settings:update', patch)
  },
  vault: {
    getDefaultPath: () => ipcRenderer.invoke('vault:get-default-path'),
    pickFolder: () => ipcRenderer.invoke('vault:pick-folder'),
    pickPdfFiles: () => ipcRenderer.invoke('vault:pick-pdf-files'),
    getPathForFile: (file: File) => webUtils.getPathForFile(file),
    initVault: (folderPath: string) => ipcRenderer.invoke('vault:init', folderPath),
    revealInExplorer: (targetPath: string) => ipcRenderer.invoke('vault:reveal-in-explorer', targetPath),
    getStats: () => ipcRenderer.invoke('vault:get-stats'),
    onChanged: (callback: (event: VaultChangeEvent) => void) => {
      const listener = (_event: Electron.IpcRendererEvent, payload: VaultChangeEvent): void => {
        callback(payload)
      }
      ipcRenderer.on('vault:changed', listener)
      return () => {
        ipcRenderer.removeListener('vault:changed', listener)
      }
    }
  },
  fs: {
    listDirectory: (relPath = '') => ipcRenderer.invoke('fs:list-directory', relPath),
    listAll: () => ipcRenderer.invoke('fs:list-all'),
    listRecent: (limit = 24) => ipcRenderer.invoke('fs:list-recent', limit),
    listFavorites: () => ipcRenderer.invoke('fs:list-favorites'),
    listByFlag: (flag: RevisionFlag) => ipcRenderer.invoke('fs:list-by-flag', flag),
    listByTag: (tag: string) => ipcRenderer.invoke('fs:list-by-tag', tag),
    createFolder: (parentRelPath, name, options) =>
      ipcRenderer.invoke('fs:create-folder', parentRelPath, name, options),
    updateFolder: (folderRelPath, patch) =>
      ipcRenderer.invoke('fs:update-folder', folderRelPath, patch),
    createNotebook: (parentRelPath: string, input: CreateNotebookPayload) =>
      ipcRenderer.invoke('fs:create-notebook', parentRelPath, input),
    importPdfFiles: (parentRelPath: string, sourceFilePaths: string[]) =>
      ipcRenderer.invoke('fs:import-pdfs', parentRelPath, sourceFilePaths),
    readManifest: (relDir: string, notebookId: string) =>
      ipcRenderer.invoke('fs:read-manifest', relDir, notebookId),
    updateManifest: (relDir: string, notebookId: string, patch: Partial<NotebookManifest>) =>
      ipcRenderer.invoke('fs:update-manifest', relDir, notebookId, patch),
    duplicateNotebook: (relDir: string, notebookId: string) =>
      ipcRenderer.invoke('fs:duplicate-notebook', relDir, notebookId),
    moveItems: (items: MoveItemRef[], destFolderRelPath: string) =>
      ipcRenderer.invoke('fs:move-items', items, destFolderRelPath),
    softDeleteItems: (items: MoveItemRef[]) => ipcRenderer.invoke('fs:soft-delete-items', items),
    listTrash: () => ipcRenderer.invoke('fs:list-trash'),
    restoreFromTrash: (trashId: string) => ipcRenderer.invoke('fs:restore-trash', trashId),
    deletePermanentlyFromTrash: (trashId: string) =>
      ipcRenderer.invoke('fs:delete-trash-item', trashId),
    emptyTrash: () => ipcRenderer.invoke('fs:empty-trash')
  },
  annotations: {
    loadPage: (relDir: string, notebookId: string, pageId: string) =>
      ipcRenderer.invoke('annotations:load-page', relDir, notebookId, pageId),
    savePage: (
      relDir: string,
      notebookId: string,
      pageId: string,
      data: PageAnnotationData,
      compress = true
    ) => ipcRenderer.invoke('annotations:save-page', relDir, notebookId, pageId, data, compress),
    saveAsset: (relDir: string, notebookId: string, bytes: Uint8Array, ext: string) =>
      ipcRenderer.invoke('annotations:save-asset', relDir, notebookId, bytes, ext),
    saveAudio: (relDir: string, notebookId: string, bytes: Uint8Array, ext = 'webm') =>
      ipcRenderer.invoke('annotations:save-audio', relDir, notebookId, bytes, ext),
    saveCoverThumb: (relDir: string, notebookId: string, webpBytes: Uint8Array) =>
      ipcRenderer.invoke('annotations:save-cover-thumb', relDir, notebookId, webpBytes),
    savePageInkCache: (
      relDir: string,
      notebookId: string,
      pageId: string,
      webpBytes: Uint8Array
    ) => ipcRenderer.invoke('annotations:save-ink-cache', relDir, notebookId, pageId, webpBytes)
  },
  export: {
    pdf: (options) => ipcRenderer.invoke('export:pdf', options),
    archive: (relDir, notebookId, defaultFileName) =>
      ipcRenderer.invoke('export:archive', relDir, notebookId, defaultFileName),
    importArchive: (destRelDir) => ipcRenderer.invoke('export:import-archive', destRelDir),
    backupVault: () => ipcRenderer.invoke('export:backup-vault'),
    printWindow: () => ipcRenderer.invoke('export:print-window')
  },
  ocr: {
    recognize: (pngBytes: Uint8Array) => ipcRenderer.invoke('ocr:recognize', pngBytes)
  },
  updater: {
    getState: () => ipcRenderer.invoke('updater:get-state'),
    checkForUpdates: () => ipcRenderer.invoke('updater:check'),
    downloadUpdate: () => ipcRenderer.invoke('updater:download'),
    installUpdate: () => ipcRenderer.invoke('updater:install'),
    onStateChange: (callback: (state: UpdateState) => void) => {
      const listener = (_event: Electron.IpcRendererEvent, nextState: UpdateState): void => {
        callback(nextState)
      }
      ipcRenderer.on('updater:state-changed', listener)
      return () => {
        ipcRenderer.removeListener('updater:state-changed', listener)
      }
    }
  }
}

contextBridge.exposeInMainWorld('notifyAPI', notifyAPI)
