import { create } from 'zustand'
import type { PageAnnotationData, Shape, Stroke } from '@shared/schemas'
import { invalidateStrokePath } from '@renderer/lib/inkEngine'

interface HistoryEntry {
  pageId: string
  before: PageAnnotationData
  after: PageAnnotationData
}

const MAX_UNDO_STEPS = 200
const saveTimers = new Map<string, ReturnType<typeof setTimeout>>()

function emptyPageData(pageId: string): PageAnnotationData {
  return {
    schemaVersion: 1,
    pageId,
    updatedAt: new Date().toISOString(),
    strokes: [],
    shapes: [],
    textBoxes: [],
    mathBoxes: [],
    stickyNotes: [],
    images: [],
    audioPins: []
  }
}

export interface ClearPageOptions {
  erasePen?: boolean
  eraseHighlighter?: boolean
  eraseLines?: boolean
  eraseShapes?: boolean
  clearAll?: boolean
}

interface AnnotationState {
  docKey: string | null
  relDir: string
  notebookId: string
  pages: Record<string, PageAnnotationData>
  loadingPages: Record<string, boolean>
  dirtyPages: Record<string, boolean>
  saveStatus: 'idle' | 'saving' | 'saved'

  undoStack: HistoryEntry[]
  redoStack: HistoryEntry[]

  bindDocument: (relDir: string, notebookId: string) => void
  unbindDocument: () => Promise<void>
  ensurePageLoaded: (pageId: string) => Promise<void>

  addStroke: (pageId: string, stroke: Stroke) => void
  addShape: (pageId: string, shape: Shape) => void
  replacePageStrokes: (pageId: string, nextStrokes: Stroke[]) => void
  replacePageElements: (pageId: string, nextStrokes: Stroke[], nextShapes: Shape[]) => void
  clearPage: (pageId: string, options?: ClearPageOptions) => void
  mutatePage: (
    pageId: string,
    updater: (prev: PageAnnotationData) => PageAnnotationData
  ) => void

  undo: () => void
  redo: () => void
  flushPage: (pageId: string) => Promise<void>
  flushAllDirty: () => Promise<void>
}

export const useAnnotationStore = create<AnnotationState>((set, get) => ({
  docKey: null,
  relDir: '',
  notebookId: '',
  pages: {},
  loadingPages: {},
  dirtyPages: {},
  saveStatus: 'idle',

  undoStack: [],
  redoStack: [],

  bindDocument: (relDir, notebookId) => {
    const key = `${relDir}::${notebookId}`
    if (get().docKey === key) return
    for (const timer of saveTimers.values()) clearTimeout(timer)
    saveTimers.clear()

    set({
      docKey: key,
      relDir,
      notebookId,
      pages: {},
      loadingPages: {},
      dirtyPages: {},
      saveStatus: 'idle',
      undoStack: [],
      redoStack: []
    })
  },

  unbindDocument: async () => {
    await get().flushAllDirty()
    set({
      docKey: null,
      relDir: '',
      notebookId: '',
      pages: {},
      loadingPages: {},
      dirtyPages: {},
      saveStatus: 'idle',
      undoStack: [],
      redoStack: []
    })
  },

  ensurePageLoaded: async (pageId) => {
    const state = get()
    if (!state.docKey || state.pages[pageId] || state.loadingPages[pageId]) return

    const expectedDocKey = state.docKey
    set((s) => ({ loadingPages: { ...s.loadingPages, [pageId]: true } }))
    try {
      const data = await window.notifyAPI.annotations.loadPage(
        state.relDir,
        state.notebookId,
        pageId
      )
      if (get().docKey !== expectedDocKey) return
      set((s) => ({
        pages: { ...s.pages, [pageId]: data },
        loadingPages: { ...s.loadingPages, [pageId]: false }
      }))
    } catch {
      if (get().docKey !== expectedDocKey) return
      set((s) => ({
        pages: { ...s.pages, [pageId]: emptyPageData(pageId) },
        loadingPages: { ...s.loadingPages, [pageId]: false }
      }))
    }
  },

  mutatePage: (pageId, updater) => {
    const state = get()
    if (!state.docKey) return
    const prev = state.pages[pageId] ?? emptyPageData(pageId)
    const next: PageAnnotationData = {
      ...updater(prev),
      pageId,
      updatedAt: new Date().toISOString()
    }

    const nextUndo = [...state.undoStack, { pageId, before: prev, after: next }].slice(
      -MAX_UNDO_STEPS
    )

    set({
      pages: { ...state.pages, [pageId]: next },
      dirtyPages: { ...state.dirtyPages, [pageId]: true },
      saveStatus: 'saving',
      undoStack: nextUndo,
      redoStack: []
    })

    // Debounced atomic gzip auto-save (500ms)
    const existingTimer = saveTimers.get(pageId)
    if (existingTimer) clearTimeout(existingTimer)
    saveTimers.set(
      pageId,
      setTimeout(() => {
        saveTimers.delete(pageId)
        void get().flushPage(pageId)
      }, 500)
    )
  },

  addStroke: (pageId, stroke) => {
    get().mutatePage(pageId, (prev) => ({
      ...prev,
      strokes: [...prev.strokes, stroke]
    }))
  },

  addShape: (pageId, shape) => {
    get().mutatePage(pageId, (prev) => ({
      ...prev,
      shapes: [...prev.shapes, shape]
    }))
  },

  replacePageStrokes: (pageId, nextStrokes) => {
    const prev = get().pages[pageId]
    if (prev) {
      for (const s of prev.strokes) invalidateStrokePath(s.id)
    }
    get().mutatePage(pageId, (p) => ({
      ...p,
      strokes: nextStrokes
    }))
  },

  replacePageElements: (pageId, nextStrokes, nextShapes) => {
    const prev = get().pages[pageId]
    if (prev) {
      for (const s of prev.strokes) invalidateStrokePath(s.id)
    }
    get().mutatePage(pageId, (p) => ({
      ...p,
      strokes: nextStrokes,
      shapes: nextShapes
    }))
  },

  clearPage: (pageId, options) => {
    const prev = get().pages[pageId]
    if (prev) {
      for (const s of prev.strokes) invalidateStrokePath(s.id)
    }
    if (!options || options.clearAll) {
      get().mutatePage(pageId, () => emptyPageData(pageId))
      return
    }
    const LINE_TYPES = new Set(['line', 'arrow', 'double-arrow', 'curved-arrow'])
    get().mutatePage(pageId, (p) => ({
      ...p,
      strokes: p.strokes.filter((s) => {
        const isHl = s.tool === 'highlighter'
        if (isHl) return !options.eraseHighlighter
        return !options.erasePen
      }),
      shapes: p.shapes.filter((sh) => {
        const isLine = LINE_TYPES.has(sh.shapeType)
        if (isLine) return !options.eraseLines
        return !options.eraseShapes
      })
    }))
  },

  undo: () => {
    const { undoStack, redoStack, pages, dirtyPages } = get()
    if (undoStack.length === 0) return
    const entry = undoStack[undoStack.length - 1]
    set({
      pages: { ...pages, [entry.pageId]: entry.before },
      dirtyPages: { ...dirtyPages, [entry.pageId]: true },
      saveStatus: 'saving',
      undoStack: undoStack.slice(0, -1),
      redoStack: [...redoStack, entry]
    })

    const existingTimer = saveTimers.get(entry.pageId)
    if (existingTimer) clearTimeout(existingTimer)
    saveTimers.set(
      entry.pageId,
      setTimeout(() => {
        saveTimers.delete(entry.pageId)
        void get().flushPage(entry.pageId)
      }, 450)
    )
  },

  redo: () => {
    const { undoStack, redoStack, pages, dirtyPages } = get()
    if (redoStack.length === 0) return
    const entry = redoStack[redoStack.length - 1]
    set({
      pages: { ...pages, [entry.pageId]: entry.after },
      dirtyPages: { ...dirtyPages, [entry.pageId]: true },
      saveStatus: 'saving',
      undoStack: [...undoStack, entry],
      redoStack: redoStack.slice(0, -1)
    })

    const existingTimer = saveTimers.get(entry.pageId)
    if (existingTimer) clearTimeout(existingTimer)
    saveTimers.set(
      entry.pageId,
      setTimeout(() => {
        saveTimers.delete(entry.pageId)
        void get().flushPage(entry.pageId)
      }, 450)
    )
  },

  flushPage: async (pageId) => {
    const state = get()
    if (!state.docKey || !state.dirtyPages[pageId]) return
    const data = state.pages[pageId]
    if (!data) return

    const expectedKey = state.docKey
    try {
      await window.notifyAPI.annotations.savePage(state.relDir, state.notebookId, pageId, data, true)
      if (get().docKey !== expectedKey) return
      const nextDirty = { ...get().dirtyPages }
      delete nextDirty[pageId]
      const stillDirty = Object.keys(nextDirty).length > 0
      set({
        dirtyPages: nextDirty,
        saveStatus: stillDirty ? 'saving' : 'saved'
      })
    } catch {
      // Keep dirty flag so next flush retries
    }
  },

  flushAllDirty: async () => {
    for (const timer of saveTimers.values()) clearTimeout(timer)
    saveTimers.clear()
    const dirtyIds = Object.keys(get().dirtyPages)
    if (dirtyIds.length === 0) return
    await Promise.all(dirtyIds.map((id) => get().flushPage(id)))
  }
}))
