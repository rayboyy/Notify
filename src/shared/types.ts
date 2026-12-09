import type { AppSettings, AppSettingsPatch } from './settingsSchema'
import type {
  CoverConfig,
  FolderMeta,
  NotebookManifest,
  PageAnnotationData,
  PaperTemplate,
  RevisionFlag,
  TrashMeta
} from './schemas'
import type { PageSizeId } from './constants'

export interface LibraryFolderEntry {
  kind: 'folder'
  name: string
  relPath: string
  parentRelPath: string
  itemCount: number
  meta: FolderMeta
}

export interface LibraryNotebookEntry {
  kind: 'pdf' | 'notebook'
  id: string
  title: string
  entryFileName: string
  relDir: string
  relPath: string
  pageCount: number
  sizeBytes: number
  hasCoverThumb: boolean
  coverThumbRelPath: string | null
  manifest: NotebookManifest
}

export interface DirectoryListing {
  relPath: string
  folderMeta: FolderMeta
  folders: LibraryFolderEntry[]
  notebooks: LibraryNotebookEntry[]
}

export interface VaultStats {
  vaultPath: string
  folderCount: number
  notebookCount: number
  pdfCount: number
  totalPages: number
  totalBytes: number
  trashCount: number
}

export interface MoveItemRef {
  kind: 'folder' | 'pdf' | 'notebook'
  relDir: string
  entryName: string
  notebookId?: string
}

export interface VaultChangeEvent {
  reason: 'external-fs'
  affectedDirs: string[]
  timestamp: number
}

export interface WindowState {
  isMaximized: boolean
  isFullScreen: boolean
  isFocused: boolean
}

export interface VaultInitResult {
  ok: boolean
  vaultPath: string
  created: boolean
  error?: string
}

export interface CreateNotebookPayload {
  title: string
  cover?: Partial<CoverConfig>
  defaultTemplate?: PaperTemplate
  defaultPaperColor?: string
  pageSize?: PageSizeId
}

export interface NotifyAPI {
  platform: NodeJS.Platform
  versions: {
    electron: string
    chrome: string
    node: string
  }
  window: {
    minimize: () => Promise<void>
    toggleMaximize: () => Promise<void>
    toggleFullscreen: () => Promise<void>
    close: () => Promise<void>
    getState: () => Promise<WindowState>
    onStateChange: (callback: (state: WindowState) => void) => () => void
    onBeforeClose: (callback: () => void) => () => void
    confirmClose: () => void
  }
  settings: {
    get: () => Promise<AppSettings>
    update: (patch: AppSettingsPatch) => Promise<AppSettings>
  }
  vault: {
    getDefaultPath: () => Promise<string>
    pickFolder: () => Promise<string | null>
    pickPdfFiles: () => Promise<string[]>
    getPathForFile: (file: File) => string
    initVault: (folderPath: string) => Promise<VaultInitResult>
    revealInExplorer: (targetPath: string) => Promise<boolean>
    getStats: () => Promise<VaultStats>
    onChanged: (callback: (event: VaultChangeEvent) => void) => () => void
  }
  fs: {
    listDirectory: (relPath?: string) => Promise<DirectoryListing>
    listAll: () => Promise<{ folders: LibraryFolderEntry[]; notebooks: LibraryNotebookEntry[] }>
    listRecent: (limit?: number) => Promise<LibraryNotebookEntry[]>
    listFavorites: () => Promise<LibraryNotebookEntry[]>
    listByFlag: (flag: RevisionFlag) => Promise<LibraryNotebookEntry[]>
    listByTag: (tag: string) => Promise<LibraryNotebookEntry[]>
    createFolder: (
      parentRelPath: string,
      name: string,
      options?: { color?: string; icon?: string | null }
    ) => Promise<LibraryFolderEntry>
    updateFolder: (
      folderRelPath: string,
      patch: { name?: string; color?: string | null; icon?: string | null; pinned?: boolean }
    ) => Promise<LibraryFolderEntry>
    createNotebook: (
      parentRelPath: string,
      input: CreateNotebookPayload
    ) => Promise<LibraryNotebookEntry>
    importPdfFiles: (
      parentRelPath: string,
      sourceFilePaths: string[]
    ) => Promise<LibraryNotebookEntry[]>
    readManifest: (relDir: string, notebookId: string) => Promise<NotebookManifest>
    updateManifest: (
      relDir: string,
      notebookId: string,
      patch: Partial<NotebookManifest>
    ) => Promise<NotebookManifest>
    duplicateNotebook: (relDir: string, notebookId: string) => Promise<LibraryNotebookEntry>
    moveItems: (items: MoveItemRef[], destFolderRelPath: string) => Promise<void>
    softDeleteItems: (items: MoveItemRef[]) => Promise<TrashMeta[]>
    listTrash: () => Promise<TrashMeta[]>
    restoreFromTrash: (trashId: string) => Promise<void>
    deletePermanentlyFromTrash: (trashId: string) => Promise<void>
    emptyTrash: () => Promise<void>
  }
  annotations: {
    loadPage: (relDir: string, notebookId: string, pageId: string) => Promise<PageAnnotationData>
    savePage: (
      relDir: string,
      notebookId: string,
      pageId: string,
      data: PageAnnotationData,
      compress?: boolean
    ) => Promise<{ savedAt: string; hasAnnotations: boolean }>
    saveAsset: (
      relDir: string,
      notebookId: string,
      bytes: Uint8Array,
      ext: string
    ) => Promise<string>
    saveAudio: (
      relDir: string,
      notebookId: string,
      bytes: Uint8Array,
      ext?: string
    ) => Promise<string>
    saveCoverThumb: (relDir: string, notebookId: string, webpBytes: Uint8Array) => Promise<void>
    savePageInkCache: (
      relDir: string,
      notebookId: string,
      pageId: string,
      webpBytes: Uint8Array
    ) => Promise<void>
  }
  export: {
    pdf: (options: {
      relDir: string
      notebookId: string
      defaultFileName: string
      rangeMode: 'all' | 'current' | 'bookmarked' | 'annotated' | 'custom'
      currentPageIndex?: number
      customRange?: string
    }) => Promise<{ ok: boolean; canceled?: boolean; exportedPages?: number; filePath?: string; error?: string }>
    archive: (
      relDir: string,
      notebookId: string,
      defaultFileName: string
    ) => Promise<{ ok: boolean; canceled?: boolean; filePath?: string; error?: string }>
    importArchive: (
      destRelDir: string
    ) => Promise<{ ok: boolean; canceled?: boolean; title?: string; error?: string }>
    backupVault: () => Promise<{ ok: boolean; canceled?: boolean; filePath?: string; error?: string }>
    printWindow: () => Promise<void>
  }
  ocr: {
    recognize: (
      pngBytes: Uint8Array
    ) => Promise<{ ok: boolean; text?: string; error?: string }>
  }
  updater: {
    getState: () => Promise<UpdateState>
    checkForUpdates: () => Promise<UpdateState>
    downloadUpdate: () => Promise<UpdateState>
    installUpdate: () => Promise<void>
    onStateChange: (callback: (state: UpdateState) => void) => () => void
  }
}

export type UpdateStatus =
  | 'idle'
  | 'checking'
  | 'available'
  | 'not-available'
  | 'downloading'
  | 'downloaded'
  | 'error'

export interface UpdateState {
  status: UpdateStatus
  currentVersion: string
  availableVersion: string | null
  progress: number
  error: string | null
}
