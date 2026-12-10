import { create } from 'zustand'
import { toast } from 'sonner'
import type {
  CreateNotebookPayload,
  LibraryFolderEntry,
  LibraryNotebookEntry,
  MoveItemRef,
  VaultStats
} from '@shared/types'
import type { NotebookManifest, RevisionFlag, TrashMeta } from '@shared/schemas'

export type LibraryNavMode = 'browse' | 'recent' | 'favorites' | 'flag' | 'tag' | 'trash'
export type LibrarySortBy = 'name' | 'modified' | 'created' | 'pages' | 'size'
export type LibraryCardScale = 'sm' | 'md' | 'lg'

let libraryRefreshSeq = 0

export function folderKey(relPath: string): string {
  return `folder:${relPath}`
}

export function notebookKey(id: string): string {
  return `nb:${id}`
}

interface LibraryState {
  navMode: LibraryNavMode
  currentPath: string
  history: string[]
  historyIndex: number
  navDirection: -1 | 0 | 1
  activeFlag: RevisionFlag
  activeTag: string

  folders: LibraryFolderEntry[]
  notebooks: LibraryNotebookEntry[]
  allFolders: LibraryFolderEntry[]
  allNotebooks: LibraryNotebookEntry[]
  trashItems: TrashMeta[]
  stats: VaultStats | null
  loading: boolean

  viewMode: 'grid' | 'list'
  cardScale: LibraryCardScale
  sortBy: LibrarySortBy
  sortDir: 'asc' | 'desc'
  searchQuery: string
  sidebarOpen: boolean

  selectMode: boolean
  selectedKeys: string[]
  commandPaletteOpen: boolean

  refresh: () => Promise<void>
  navigateTo: (relPath: string) => Promise<void>
  goBack: () => Promise<void>
  goForward: () => Promise<void>
  goHome: () => Promise<void>
  setNavMode: (mode: LibraryNavMode, opts?: { flag?: RevisionFlag; tag?: string }) => Promise<void>

  setViewMode: (mode: 'grid' | 'list') => void
  setCardScale: (scale: LibraryCardScale) => void
  setSort: (sortBy: LibrarySortBy, sortDir?: 'asc' | 'desc') => void
  setSearchQuery: (q: string) => void
  toggleSidebar: () => void
  setCommandPaletteOpen: (open: boolean) => void

  toggleSelectMode: () => void
  toggleSelectKey: (key: string) => void
  setSelectedKeys: (keys: string[]) => void
  clearSelection: () => void

  createFolder: (name: string, options?: { color?: string; icon?: string | null }) => Promise<void>
  updateFolder: (
    folderRelPath: string,
    patch: { name?: string; color?: string | null; icon?: string | null; pinned?: boolean }
  ) => Promise<void>
  createNotebook: (input: CreateNotebookPayload) => Promise<LibraryNotebookEntry | null>
  importPdfPaths: (paths: string[], targetRelDir?: string) => Promise<void>
  pickAndImportPdfs: () => Promise<void>
  updateNotebook: (
    relDir: string,
    notebookId: string,
    patch: Partial<NotebookManifest>
  ) => Promise<void>
  duplicateNotebook: (relDir: string, notebookId: string) => Promise<void>
  moveItems: (items: MoveItemRef[], destRelPath: string) => Promise<void>
  softDeleteItems: (items: MoveItemRef[]) => Promise<void>
  restoreTrashItem: (trashId: string) => Promise<void>
  deleteTrashItem: (trashId: string) => Promise<void>
  emptyTrash: () => Promise<void>
}

export const useLibraryStore = create<LibraryState>((set, get) => ({
  navMode: 'browse',
  currentPath: '',
  history: [''],
  historyIndex: 0,
  navDirection: 0,
  activeFlag: 'red',
  activeTag: '',

  folders: [],
  notebooks: [],
  allFolders: [],
  allNotebooks: [],
  trashItems: [],
  stats: null,
  loading: false,

  viewMode: 'grid',
  cardScale: 'md',
  sortBy: 'name',
  sortDir: 'asc',
  searchQuery: '',
  sidebarOpen: true,

  selectMode: false,
  selectedKeys: [],
  commandPaletteOpen: false,

  refresh: async () => {
    const reqSeq = ++libraryRefreshSeq
    const state = get()
    set({ loading: true })
    try {
      const [allData, stats, trashItems] = await Promise.all([
        window.notifyAPI.fs.listAll(),
        window.notifyAPI.vault.getStats(),
        window.notifyAPI.fs.listTrash()
      ])
      if (reqSeq !== libraryRefreshSeq) return

      if (state.navMode === 'browse') {
        const listing = await window.notifyAPI.fs.listDirectory(state.currentPath)
        if (reqSeq !== libraryRefreshSeq) return
        set({
          folders: listing.folders,
          notebooks: listing.notebooks,
          allFolders: allData.folders,
          allNotebooks: allData.notebooks,
          stats,
          trashItems,
          loading: false
        })
      } else if (state.navMode === 'recent') {
        const notebooks = await window.notifyAPI.fs.listRecent(40)
        if (reqSeq !== libraryRefreshSeq) return
        set({
          folders: [],
          notebooks,
          allFolders: allData.folders,
          allNotebooks: allData.notebooks,
          stats,
          trashItems,
          loading: false
        })
      } else if (state.navMode === 'favorites') {
        const notebooks = await window.notifyAPI.fs.listFavorites()
        if (reqSeq !== libraryRefreshSeq) return
        set({
          folders: [],
          notebooks,
          allFolders: allData.folders,
          allNotebooks: allData.notebooks,
          stats,
          trashItems,
          loading: false
        })
      } else if (state.navMode === 'flag') {
        const notebooks = await window.notifyAPI.fs.listByFlag(state.activeFlag)
        if (reqSeq !== libraryRefreshSeq) return
        set({
          folders: [],
          notebooks,
          allFolders: allData.folders,
          allNotebooks: allData.notebooks,
          stats,
          trashItems,
          loading: false
        })
      } else if (state.navMode === 'tag') {
        const notebooks = state.activeTag
          ? await window.notifyAPI.fs.listByTag(state.activeTag)
          : []
        if (reqSeq !== libraryRefreshSeq) return
        set({
          folders: [],
          notebooks,
          allFolders: allData.folders,
          allNotebooks: allData.notebooks,
          stats,
          trashItems,
          loading: false
        })
      } else {
        // trash
        set({
          folders: [],
          notebooks: [],
          allFolders: allData.folders,
          allNotebooks: allData.notebooks,
          stats,
          trashItems,
          loading: false
        })
      }
    } catch (err) {
      if (reqSeq !== libraryRefreshSeq) return
      set({ loading: false })
      toast.error('Failed to read local library', {
        description: err instanceof Error ? err.message : undefined
      })
    }
  },

  navigateTo: async (relPath) => {
    const { history, historyIndex, currentPath, navMode } = get()
    if (navMode === 'browse' && relPath === currentPath) return
    const nextHistory = history.slice(0, historyIndex + 1)
    nextHistory.push(relPath)
    set({
      navMode: 'browse',
      currentPath: relPath,
      history: nextHistory,
      historyIndex: nextHistory.length - 1,
      navDirection: 1,
      selectedKeys: [],
      selectMode: false,
      searchQuery: ''
    })
    await get().refresh()
  },

  goBack: async () => {
    const { history, historyIndex, navMode } = get()
    if (navMode !== 'browse') {
      set({ navMode: 'browse', navDirection: -1, selectedKeys: [], selectMode: false })
      await get().refresh()
      return
    }
    if (historyIndex <= 0) return
    const nextIdx = historyIndex - 1
    set({
      currentPath: history[nextIdx],
      historyIndex: nextIdx,
      navDirection: -1,
      selectedKeys: [],
      selectMode: false
    })
    await get().refresh()
  },

  goForward: async () => {
    const { history, historyIndex } = get()
    if (historyIndex >= history.length - 1) return
    const nextIdx = historyIndex + 1
    set({
      navMode: 'browse',
      currentPath: history[nextIdx],
      historyIndex: nextIdx,
      navDirection: 1,
      selectedKeys: [],
      selectMode: false
    })
    await get().refresh()
  },

  goHome: async () => {
    await get().navigateTo('')
  },

  setNavMode: async (mode, opts) => {
    set({
      navMode: mode,
      activeFlag: opts?.flag ?? get().activeFlag,
      activeTag: opts?.tag ?? get().activeTag,
      navDirection: 0,
      selectedKeys: [],
      selectMode: false,
      searchQuery: ''
    })
    await get().refresh()
  },

  setViewMode: (viewMode) => set({ viewMode }),
  setCardScale: (cardScale) => set({ cardScale }),
  setSort: (sortBy, sortDir) => {
    const current = get()
    const nextDir =
      sortDir ?? (current.sortBy === sortBy ? (current.sortDir === 'asc' ? 'desc' : 'asc') : 'asc')
    set({ sortBy, sortDir: nextDir })
  },
  setSearchQuery: (searchQuery) => set({ searchQuery }),
  toggleSidebar: () => set((s) => ({ sidebarOpen: !s.sidebarOpen })),
  setCommandPaletteOpen: (commandPaletteOpen) => set({ commandPaletteOpen }),

  toggleSelectMode: () =>
    set((s) => ({
      selectMode: !s.selectMode,
      selectedKeys: s.selectMode ? [] : s.selectedKeys
    })),

  toggleSelectKey: (key) =>
    set((s) => {
      const exists = s.selectedKeys.includes(key)
      const next = exists ? s.selectedKeys.filter((k) => k !== key) : [...s.selectedKeys, key]
      return { selectedKeys: next }
    }),

  setSelectedKeys: (selectedKeys) => set({ selectedKeys }),
  clearSelection: () => set({ selectedKeys: [], selectMode: false }),

  createFolder: async (name, options) => {
    const parent = get().navMode === 'browse' ? get().currentPath : ''
    const created = await window.notifyAPI.fs.createFolder(parent, name, options)
    toast.success(`Folder "${created.name}" created`)
    await get().refresh()
  },

  updateFolder: async (folderRelPath, patch) => {
    await window.notifyAPI.fs.updateFolder(folderRelPath, patch)
    toast.success('Folder updated')
    await get().refresh()
  },

  createNotebook: async (input) => {
    const parent = get().navMode === 'browse' ? get().currentPath : ''
    const created = await window.notifyAPI.fs.createNotebook(parent, input)
    toast.success(`Notebook "${created.title}" created`)
    await get().refresh()
    return created
  },

  importPdfPaths: async (paths, targetRelDir) => {
    const pdfs = paths.filter((p) => p.toLowerCase().endsWith('.pdf'))
    if (pdfs.length === 0) {
      toast.error('Please drop or select .pdf files')
      return
    }
    const target = targetRelDir ?? (get().navMode === 'browse' ? get().currentPath : '')
    const toastId = toast.loading(
      pdfs.length === 1 ? 'Importing PDF...' : `Importing ${pdfs.length} PDFs...`
    )
    try {
      const imported = await window.notifyAPI.fs.importPdfFiles(target, pdfs)
      if (imported.length > 0) {
        toast.success(
          imported.length === 1
            ? `Imported "${imported[0].title}" (${imported[0].pageCount} pages)`
            : `Imported ${imported.length} PDFs into library`,
          { id: toastId }
        )
        await get().refresh()
      } else {
        toast.dismiss(toastId)
      }
    } catch (err) {
      toast.error('PDF import failed', {
        id: toastId,
        description: err instanceof Error ? err.message : undefined
      })
    }
  },

  pickAndImportPdfs: async () => {
    const files = await window.notifyAPI.vault.pickPdfFiles()
    if (files.length === 0) return
    await get().importPdfPaths(files)
  },

  updateNotebook: async (relDir, notebookId, patch) => {
    await window.notifyAPI.fs.updateManifest(relDir, notebookId, patch)
    await get().refresh()
  },

  duplicateNotebook: async (relDir, notebookId) => {
    const copy = await window.notifyAPI.fs.duplicateNotebook(relDir, notebookId)
    toast.success(`Duplicated as "${copy.title}"`)
    await get().refresh()
  },

  moveItems: async (items, destRelPath) => {
    try {
      await window.notifyAPI.fs.moveItems(items, destRelPath)
      toast.success(
        items.length === 1
          ? `Moved "${items[0].entryName}"`
          : `Moved ${items.length} items`
      )
      set({ selectedKeys: [], selectMode: false })
      await get().refresh()
    } catch (err) {
      toast.error('Could not move item', {
        description: err instanceof Error ? err.message : undefined
      })
    }
  },

  softDeleteItems: async (items) => {
    const trashed = await window.notifyAPI.fs.softDeleteItems(items)
    if (trashed.length > 0) {
      toast.success(
        trashed.length === 1 ? `Moved "${trashed[0].name}" to Trash` : `Moved ${trashed.length} items to Trash`,
        {
          action: {
            label: 'Undo',
            onClick: () => {
              void Promise.all(trashed.map((t) => window.notifyAPI.fs.restoreFromTrash(t.trashId))).then(
                () => get().refresh()
              )
            }
          }
        }
      )
    }
    set({ selectedKeys: [], selectMode: false })
    await get().refresh()
  },

  restoreTrashItem: async (trashId) => {
    await window.notifyAPI.fs.restoreFromTrash(trashId)
    toast.success('Restored to original folder')
    await get().refresh()
  },

  deleteTrashItem: async (trashId) => {
    await window.notifyAPI.fs.deletePermanentlyFromTrash(trashId)
    toast.success('Permanently deleted')
    await get().refresh()
  },

  emptyTrash: async () => {
    await window.notifyAPI.fs.emptyTrash()
    toast.success('Trash emptied')
    await get().refresh()
  }
}))
