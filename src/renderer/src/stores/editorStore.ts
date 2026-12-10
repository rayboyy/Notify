import { create } from 'zustand'
import { toast } from 'sonner'
import type { LibraryNotebookEntry } from '@shared/types'
import type { NotebookManifest, PageRef, PaperTemplate, RevisionFlag } from '@shared/schemas'
import { getEffectivePageDimensions } from '@shared/pageDimensions'
import { pdfCache, type PdfOutlineItem } from '@renderer/lib/pdfCache'
import { useAnnotationStore } from './annotationStore'
import { useTabsStore } from './tabsStore'

export type ReadingLayoutMode = 'vertical' | 'horizontal' | 'spread'
export type PdfEyeCareFilter = 'original' | 'smart-dark' | 'sepia' | 'comfort'
export type ZoomMode = 'fit-width' | 'fit-page' | 'custom'
export type SideDrawerTab = 'outline' | 'bookmarks' | 'pages'

export interface ActiveDocument {
  entry: LibraryNotebookEntry
  manifest: NotebookManifest
  pdfRelPath: string | null
}

let progressTimer: ReturnType<typeof setTimeout> | null = null

interface CachedDocSession {
  manifest: NotebookManifest
  currentPageIndex: number
  zoom: number
  zoomMode: ZoomMode
  outline: PdfOutlineItem[]
  scrollTop: number | null
  scrollLeft: number | null
  lastUsed: number
}

const MAX_CACHED_SESSIONS = 12
const docSessionCache = new Map<string, CachedDocSession>()

function evictSessionCacheIfNeeded(): void {
  if (docSessionCache.size <= MAX_CACHED_SESSIONS) return
  const sorted = Array.from(docSessionCache.entries()).sort(
    (a, b) => a[1].lastUsed - b[1].lastUsed
  )
  for (let i = 0; i < docSessionCache.size - MAX_CACHED_SESSIONS; i++) {
    docSessionCache.delete(sorted[i][0])
  }
}

export function saveDocScrollPosition(docId: string, scrollTop: number, scrollLeft: number): void {
  const existing = docSessionCache.get(docId)
  if (existing) {
    existing.scrollTop = scrollTop
    existing.scrollLeft = scrollLeft
    existing.lastUsed = Date.now()
  }
}

export function getDocScrollPosition(docId: string): { scrollTop: number; scrollLeft: number } | null {
  const existing = docSessionCache.get(docId)
  if (!existing || existing.scrollTop === null || existing.scrollLeft === null) return null
  return { scrollTop: existing.scrollTop, scrollLeft: existing.scrollLeft }
}

function makePageId(): string {
  const rand = Math.random().toString(36).slice(2, 8)
  return `pg_${Date.now().toString(36)}_${rand}`
}

export interface ZoomAnchor {
  clientX: number
  clientY: number
}

export interface SmoothZoomRequest {
  target: number
  mode: ZoomMode
  nonce: number
  anchor?: ZoomAnchor
}

interface EditorState {
  activeDoc: ActiveDocument | null
  currentPageIndex: number
  scrollToPageRequest: { index: number; nonce: number; behavior?: 'instant' | 'smooth' } | null
  highlightedPageId: string | null

  zoom: number
  visualZoom: number
  targetZoom: number
  zoomRequest: SmoothZoomRequest | null
  zoomMode: ZoomMode
  layoutMode: ReadingLayoutMode
  pdfFilter: PdfEyeCareFilter
  zoomLock: boolean
  panningLock: boolean
  textSelectionEnabled: boolean

  sideDrawerOpen: boolean
  sideDrawerTab: SideDrawerTab
  outline: PdfOutlineItem[]
  minimalTopBar: boolean

  openDocument: (entry: LibraryNotebookEntry) => Promise<void>
  prefetchDocument: (entry: LibraryNotebookEntry) => Promise<void>
  closeDocument: () => Promise<void>

  setCurrentPageIndex: (index: number) => void
  jumpToPage: (index: number) => void
  setZoom: (zoom: number, mode?: ZoomMode) => void
  setVisualZoom: (zoom: number) => void
  requestSmoothZoom: (target: number, mode?: ZoomMode, anchor?: ZoomAnchor) => void
  zoomBy: (delta: number, anchor?: ZoomAnchor) => void
  setZoomMode: (mode: ZoomMode) => void
  setLayoutMode: (mode: ReadingLayoutMode) => void
  setPdfFilter: (filter: PdfEyeCareFilter) => void
  toggleZoomLock: () => void
  togglePanningLock: () => void
  toggleTextSelection: () => void
  toggleMinimalTopBar: () => void
  setSideDrawer: (open: boolean, tab?: SideDrawerTab) => void

  insertTemplatePage: (
    afterIndex: number,
    options?: {
      template?: PaperTemplate
      paperColor?: string
      width?: number
      height?: number
      count?: number
    }
  ) => Promise<void>
  insertImportedPages: (
    afterIndex: number,
    pages: Array<{ imageAsset: string; width: number; height: number }>
  ) => Promise<void>
  duplicatePage: (pageIndex: number) => Promise<void>
  rotatePage: (pageId: string, delta: 90 | -90) => Promise<void>
  toggleBookmark: (pageId: string) => Promise<void>
  setPageFlag: (pageId: string, flag: RevisionFlag) => Promise<void>
  deletePage: (pageId: string) => Promise<void>
  toggleDocFavorite: () => Promise<void>
}

export const useEditorStore = create<EditorState>((set, get) => ({
  activeDoc: null,
  currentPageIndex: 0,
  scrollToPageRequest: null,
  highlightedPageId: null,

  zoom: 1,
  visualZoom: 1,
  targetZoom: 1,
  zoomRequest: null,
  zoomMode: 'fit-width',
  layoutMode: 'vertical',
  pdfFilter: 'original',
  zoomLock: false,
  panningLock: true,
  textSelectionEnabled: true,

  sideDrawerOpen: false,
  sideDrawerTab: 'pages',
  outline: [],
  minimalTopBar: (() => {
    try {
      return localStorage.getItem('notify:minimalTopBar') === '1'
    } catch {
      return false
    }
  })(),

  openDocument: async (entry) => {
    try {
      const prev = get()
      if (prev.activeDoc?.entry.id === entry.id) return

      // Snapshot outgoing document's live state so switching back is instant (0ms) with exact zoom & scroll
      if (prev.activeDoc) {
        const outId = prev.activeDoc.entry.id
        const prevCached = docSessionCache.get(outId)
        docSessionCache.set(outId, {
          manifest: prev.activeDoc.manifest,
          currentPageIndex: prev.currentPageIndex,
          zoom: prev.zoom,
          zoomMode: prev.zoomMode,
          outline: prev.outline,
          scrollTop: prevCached?.scrollTop ?? null,
          scrollLeft: prevCached?.scrollLeft ?? null,
          lastUsed: Date.now()
        })
        evictSessionCacheIfNeeded()
        // Persist outgoing doc's reading progress asynchronously in background
        void window.notifyAPI.fs
          .updateManifest(prev.activeDoc.entry.relDir, outId, {
            lastPageIndex: prev.currentPageIndex,
            lastZoom: prev.zoom
          })
          .catch(() => {})
      }

      const cachedSession = docSessionCache.get(entry.id)
      const freshManifest =
        cachedSession?.manifest ??
        (await window.notifyAPI.fs.readManifest(entry.relDir, entry.id))

      const pdfRelPath =
        freshManifest.kind === 'pdf' && freshManifest.sourcePdfName
          ? entry.relDir
            ? `${entry.relDir}/${freshManifest.sourcePdfName}`
            : freshManifest.sourcePdfName
          : null

      const targetPageIndex = cachedSession
        ? cachedSession.currentPageIndex
        : freshManifest.lastPageIndex
      const clampedIndex = Math.min(
        Math.max(0, targetPageIndex),
        Math.max(0, freshManifest.pages.length - 1)
      )

      useAnnotationStore.getState().bindDocument(entry.relDir, entry.id)
      useTabsStore.getState().addOrFocusTab(entry)

      const initialZoom = cachedSession
        ? cachedSession.zoom
        : freshManifest.lastZoom || 1
      const initialZoomMode: ZoomMode = cachedSession
        ? cachedSession.zoomMode
        : freshManifest.lastZoom && freshManifest.lastZoom !== 1
          ? 'custom'
          : 'fit-width'

      if (!cachedSession) {
        docSessionCache.set(entry.id, {
          manifest: freshManifest,
          currentPageIndex: clampedIndex,
          zoom: initialZoom,
          zoomMode: initialZoomMode,
          outline: [],
          scrollTop: null,
          scrollLeft: null,
          lastUsed: Date.now()
        })
        evictSessionCacheIfNeeded()
      } else {
        cachedSession.lastUsed = Date.now()
      }

      set({
        activeDoc: { entry, manifest: freshManifest, pdfRelPath },
        currentPageIndex: clampedIndex,
        scrollToPageRequest:
          cachedSession && cachedSession.scrollTop !== null
            ? null
            : { index: clampedIndex, nonce: Date.now() },
        zoom: initialZoom,
        visualZoom: initialZoom,
        targetZoom: initialZoom,
        zoomRequest: null,
        zoomMode: initialZoomMode,
        outline: cachedSession?.outline ?? []
      })

      // Update lastOpenedAt in background
      void window.notifyAPI.fs
        .updateManifest(entry.relDir, entry.id, {
          lastOpenedAt: new Date().toISOString()
        })
        .catch(() => {})

      // Extract embedded PDF TOC outline & lazy page-1 cover thumbnail (skip if already cached)
      if (pdfRelPath) {
        if (!cachedSession || cachedSession.outline.length === 0) {
          void pdfCache.extractOutline(pdfRelPath).then((outline) => {
            const s = docSessionCache.get(entry.id)
            if (s) s.outline = outline
            if (get().activeDoc?.entry.id === entry.id) {
              set({ outline })
            }
          })
        }

        if (!entry.hasCoverThumb) {
          void pdfCache.generateCoverThumbnail(pdfRelPath).then((bytes) => {
            if (bytes && get().activeDoc?.entry.id === entry.id) {
              void window.notifyAPI.annotations.saveCoverThumb(entry.relDir, entry.id, bytes)
            }
          })
        }
      }
    } catch (err) {
      toast.error('Unable to open document', {
        description: err instanceof Error ? err.message : undefined
      })
    }
  },

  prefetchDocument: async (entry) => {
    try {
      if (get().activeDoc?.entry.id === entry.id) return
      let session = docSessionCache.get(entry.id)
      if (!session) {
        const manifest = await window.notifyAPI.fs.readManifest(entry.relDir, entry.id)
        const clampedIndex = Math.min(
          Math.max(0, manifest.lastPageIndex),
          Math.max(0, manifest.pages.length - 1)
        )
        const initialZoom = manifest.lastZoom || 1
        session = {
          manifest,
          currentPageIndex: clampedIndex,
          zoom: initialZoom,
          zoomMode: manifest.lastZoom && manifest.lastZoom !== 1 ? 'custom' : 'fit-width',
          outline: [],
          scrollTop: null,
          scrollLeft: null,
          lastUsed: Date.now()
        }
        docSessionCache.set(entry.id, session)
        evictSessionCacheIfNeeded()
      }

      const targetPage = session.manifest.pages[session.currentPageIndex]
      if (targetPage) {
        void useAnnotationStore.getState().prefetchPage(entry.relDir, entry.id, targetPage.id)
      }
      if (session.manifest.kind === 'pdf' && session.manifest.sourcePdfName) {
        const pdfRelPath = entry.relDir
          ? `${entry.relDir}/${session.manifest.sourcePdfName}`
          : session.manifest.sourcePdfName
        void pdfCache.getDocument(pdfRelPath).catch(() => {})
      }
    } catch {
      // Ignore prefetch errors
    }
  },

  closeDocument: async () => {
    const { activeDoc, currentPageIndex, zoom } = get()
    if (progressTimer) {
      clearTimeout(progressTimer)
      progressTimer = null
    }
    await useAnnotationStore.getState().unbindDocument()
    if (activeDoc) {
      await window.notifyAPI.fs
        .updateManifest(activeDoc.entry.relDir, activeDoc.entry.id, {
          lastPageIndex: currentPageIndex,
          lastZoom: zoom
        })
        .catch(() => {})
    }
    set({ activeDoc: null, outline: [], sideDrawerOpen: false, zoomRequest: null })
  },

  setCurrentPageIndex: (index) => {
    const { activeDoc, currentPageIndex } = get()
    if (!activeDoc) return
    const clamped = Math.min(Math.max(0, index), Math.max(0, activeDoc.manifest.pages.length - 1))
    if (clamped === currentPageIndex) return
    set({ currentPageIndex: clamped })

    if (progressTimer) clearTimeout(progressTimer)
    progressTimer = setTimeout(() => {
      const latest = get()
      if (!latest.activeDoc) return
      void window.notifyAPI.fs
        .updateManifest(latest.activeDoc.entry.relDir, latest.activeDoc.entry.id, {
          lastPageIndex: latest.currentPageIndex,
          lastZoom: latest.zoom
        })
        .catch(() => {})
    }, 1500)
  },

  jumpToPage: (index) => {
    const { activeDoc } = get()
    if (!activeDoc) return
    const clamped = Math.min(Math.max(0, index), Math.max(0, activeDoc.manifest.pages.length - 1))
    set({
      currentPageIndex: clamped,
      scrollToPageRequest: { index: clamped, nonce: Date.now() }
    })
  },

  setZoom: (zoom, mode = 'custom') => {
    if (get().zoomLock) return
    const clamped = Math.min(5, Math.max(0.25, Math.round(zoom * 1000) / 1000))
    set({ zoom: clamped, visualZoom: clamped, targetZoom: clamped, zoomMode: mode })
  },

  setVisualZoom: (zoom) => {
    const clamped = Math.min(5, Math.max(0.25, zoom))
    set({ visualZoom: clamped })
  },

  requestSmoothZoom: (target, mode = 'custom', anchor) => {
    if (get().zoomLock) return
    const clamped = Math.min(5, Math.max(0.25, Math.round(target * 1000) / 1000))
    set({
      targetZoom: clamped,
      zoomMode: mode,
      zoomRequest: {
        target: clamped,
        mode,
        nonce: Date.now() + Math.random(),
        anchor
      }
    })
  },

  zoomBy: (delta, anchor) => {
    const { targetZoom, zoomLock } = get()
    if (zoomLock) return
    // Multiplicative steps (25% per standard click) so zooming feels equally smooth at 50% and 300%
    const steps = delta / 0.15
    const factor = Math.pow(1.25, steps)
    const next = Math.min(5, Math.max(0.25, Math.round(targetZoom * factor * 1000) / 1000))
    set({
      targetZoom: next,
      zoomMode: 'custom',
      zoomRequest: {
        target: next,
        mode: 'custom',
        nonce: Date.now() + Math.random(),
        anchor
      }
    })
  },

  setZoomMode: (zoomMode) => {
    if (get().zoomLock) return
    set({ zoomMode })
  },

  setLayoutMode: (layoutMode) =>
    set((s) => ({
      layoutMode,
      zoomMode: layoutMode === 'spread' ? 'fit-page' : s.zoomMode
    })),
  setPdfFilter: (pdfFilter) => set({ pdfFilter }),
  toggleZoomLock: () =>
    set((s) => {
      toast.info(s.zoomLock ? 'Zoom unlocked' : 'Zoom locked')
      return { zoomLock: !s.zoomLock }
    }),
  togglePanningLock: () =>
    set((s) => {
      toast.info(s.panningLock ? 'Panning unlocked' : 'Panning locked for steady writing')
      return { panningLock: !s.panningLock }
    }),
  toggleTextSelection: () => set((s) => ({ textSelectionEnabled: !s.textSelectionEnabled })),
  toggleMinimalTopBar: () =>
    set((s) => {
      const next = !s.minimalTopBar
      try {
        localStorage.setItem('notify:minimalTopBar', next ? '1' : '0')
      } catch {
        // Ignore storage quota issues
      }
      return { minimalTopBar: next }
    }),
  setSideDrawer: (open, tab) =>
    set((s) => ({
      sideDrawerOpen: open,
      sideDrawerTab: tab ?? s.sideDrawerTab
    })),

  insertTemplatePage: async (afterIndex, options) => {
    const { activeDoc } = get()
    if (!activeDoc) return
    const { entry, manifest } = activeDoc
    const refPage = manifest.pages[afterIndex] ?? manifest.pages[0]
    const refEff = refPage ? getEffectivePageDimensions(refPage) : null
    const width = Math.max(120, Math.round(options?.width ?? refEff?.width ?? 595))
    const height = Math.max(120, Math.round(options?.height ?? refEff?.height ?? 842))
    const count = Math.max(1, Math.min(50, Math.round(options?.count ?? 1)))

    const newPages: PageRef[] = Array.from({ length: count }, () => ({
      id: makePageId(),
      kind: 'template',
      template: options?.template ?? manifest.defaultTemplate,
      paperColor: options?.paperColor ?? manifest.defaultPaperColor,
      lineSpacing: 28,
      width,
      height,
      rotation: 0,
      bookmarked: false,
      flag: 'none',
      hasAnnotations: false,
      hasAudio: false
    }))

    const insertAt = Math.min(Math.max(0, afterIndex + 1), manifest.pages.length)
    const nextPages = [...manifest.pages]
    nextPages.splice(insertAt, 0, ...newPages)

    const updated = await window.notifyAPI.fs.updateManifest(entry.relDir, entry.id, {
      pages: nextPages
    })
    if (get().activeDoc?.entry.id !== entry.id) return
    set({
      activeDoc: { ...activeDoc, manifest: updated },
      currentPageIndex: insertAt,
      scrollToPageRequest: { index: insertAt, nonce: Date.now(), behavior: 'smooth' },
      highlightedPageId: newPages[0]?.id ?? null
    })
    toast.success(
      count === 1
        ? `Added page ${insertAt + 1}`
        : `Added ${count} pages starting at Page ${insertAt + 1}`
    )
  },

  insertImportedPages: async (afterIndex, imported) => {
    const { activeDoc } = get()
    if (!activeDoc || imported.length === 0) return
    const { entry, manifest } = activeDoc

    const newPages: PageRef[] = imported.map((item) => ({
      id: makePageId(),
      kind: 'image',
      imageAsset: item.imageAsset,
      paperColor: '#ffffff',
      lineSpacing: 28,
      width: Math.max(120, Math.round(item.width)),
      height: Math.max(120, Math.round(item.height)),
      rotation: 0,
      bookmarked: false,
      flag: 'none',
      hasAnnotations: false,
      hasAudio: false
    }))

    const insertAt = Math.min(Math.max(0, afterIndex + 1), manifest.pages.length)
    const nextPages = [...manifest.pages]
    nextPages.splice(insertAt, 0, ...newPages)

    const updated = await window.notifyAPI.fs.updateManifest(entry.relDir, entry.id, {
      pages: nextPages
    })
    if (get().activeDoc?.entry.id !== entry.id) return
    set({
      activeDoc: { ...activeDoc, manifest: updated },
      currentPageIndex: insertAt,
      scrollToPageRequest: { index: insertAt, nonce: Date.now(), behavior: 'smooth' },
      highlightedPageId: newPages[0]?.id ?? null
    })
    toast.success(
      `Imported ${newPages.length} ${newPages.length === 1 ? 'page' : 'pages'} at Page ${insertAt + 1}`
    )
  },

  duplicatePage: async (pageIndex) => {
    const { activeDoc } = get()
    if (!activeDoc) return
    const { entry, manifest } = activeDoc
    const sourcePage = manifest.pages[pageIndex]
    if (!sourcePage) return

    // Flush & load source page annotations so every stroke, text box, math eq, sticky note & image is cloned!
    const annStore = useAnnotationStore.getState()
    await annStore.flushPage(sourcePage.id)
    await annStore.ensurePageLoaded(sourcePage.id)
    const srcAnn =
      useAnnotationStore.getState().pages[sourcePage.id] ??
      (await window.notifyAPI.annotations.loadPage(entry.relDir, entry.id, sourcePage.id))

    const newPageId = makePageId()
    const stamp = Date.now().toString(36)
    const uid = (prefix: string, idx: number) =>
      `${prefix}_${stamp}_${idx}_${Math.random().toString(36).slice(2, 6)}`

    const clonedAnn = {
      ...srcAnn,
      schemaVersion: 1 as const,
      pageId: newPageId,
      updatedAt: new Date().toISOString(),
      strokes: srcAnn.strokes.map((s, i) => ({
        ...s,
        id: uid('st', i),
        points: s.points.map((pt) => [...pt] as [number, number, number])
      })),
      shapes: srcAnn.shapes.map((sh, i) => ({ ...sh, id: uid('sh', i) })),
      textBoxes: srcAnn.textBoxes.map((tb, i) => ({ ...tb, id: uid('tb', i) })),
      mathBoxes: srcAnn.mathBoxes.map((mb, i) => ({ ...mb, id: uid('mb', i) })),
      stickyNotes: srcAnn.stickyNotes.map((sn, i) => ({ ...sn, id: uid('sn', i) })),
      images: srcAnn.images.map((im, i) => ({ ...im, id: uid('im', i) })),
      audioPins: srcAnn.audioPins.map((ap, i) => ({ ...ap, id: uid('au', i) }))
    }

    const hasAnyContent =
      clonedAnn.strokes.length > 0 ||
      clonedAnn.shapes.length > 0 ||
      clonedAnn.textBoxes.length > 0 ||
      clonedAnn.mathBoxes.length > 0 ||
      clonedAnn.stickyNotes.length > 0 ||
      clonedAnn.images.length > 0 ||
      clonedAnn.audioPins.length > 0

    if (hasAnyContent) {
      await window.notifyAPI.annotations.savePage(entry.relDir, entry.id, newPageId, clonedAnn)
    }
    useAnnotationStore.setState((s) => ({
      pages: { ...s.pages, [newPageId]: clonedAnn }
    }))

    const clonedPage: PageRef = {
      ...sourcePage,
      id: newPageId,
      hasAnnotations: hasAnyContent || sourcePage.hasAnnotations,
      hasAudio: clonedAnn.audioPins.length > 0
    }

    const insertAt = Math.min(pageIndex + 1, manifest.pages.length)
    const nextPages = [...manifest.pages]
    nextPages.splice(insertAt, 0, clonedPage)

    const updated = await window.notifyAPI.fs.updateManifest(entry.relDir, entry.id, {
      pages: nextPages
    })
    if (get().activeDoc?.entry.id !== entry.id) return
    set({
      activeDoc: { ...activeDoc, manifest: updated },
      currentPageIndex: insertAt,
      scrollToPageRequest: { index: insertAt, nonce: Date.now(), behavior: 'smooth' },
      highlightedPageId: newPageId
    })
    toast.success(`Duplicated Page ${pageIndex + 1}`)
  },

  rotatePage: async (pageId, delta) => {
    const { activeDoc } = get()
    if (!activeDoc) return
    const nextPages = activeDoc.manifest.pages.map((p) => {
      if (p.id !== pageId) return p
      const nextRot = (((p.rotation + delta) % 360) + 360) % 360
      return { ...p, rotation: nextRot as 0 | 90 | 180 | 270 }
    })
    const updated = await window.notifyAPI.fs.updateManifest(
      activeDoc.entry.relDir,
      activeDoc.entry.id,
      { pages: nextPages }
    )
    if (get().activeDoc?.entry.id !== activeDoc.entry.id) return
    set({ activeDoc: { ...activeDoc, manifest: updated } })
  },

  toggleBookmark: async (pageId) => {
    const { activeDoc } = get()
    if (!activeDoc) return
    let nowBookmarked = false
    const nextPages = activeDoc.manifest.pages.map((p) => {
      if (p.id !== pageId) return p
      nowBookmarked = !p.bookmarked
      return { ...p, bookmarked: nowBookmarked }
    })
    const updated = await window.notifyAPI.fs.updateManifest(
      activeDoc.entry.relDir,
      activeDoc.entry.id,
      { pages: nextPages }
    )
    if (get().activeDoc?.entry.id !== activeDoc.entry.id) return
    set({ activeDoc: { ...activeDoc, manifest: updated } })
    toast.success(nowBookmarked ? 'Page bookmarked' : 'Bookmark removed')
  },

  setPageFlag: async (pageId, flag) => {
    const { activeDoc } = get()
    if (!activeDoc) return
    const nextPages = activeDoc.manifest.pages.map((p) =>
      p.id === pageId ? { ...p, flag } : p
    )
    const updated = await window.notifyAPI.fs.updateManifest(
      activeDoc.entry.relDir,
      activeDoc.entry.id,
      { pages: nextPages }
    )
    if (get().activeDoc?.entry.id !== activeDoc.entry.id) return
    set({ activeDoc: { ...activeDoc, manifest: updated } })
  },

  deletePage: async (pageId) => {
    const { activeDoc, currentPageIndex } = get()
    if (!activeDoc) return
    if (activeDoc.manifest.pages.length <= 1) {
      toast.error('A notebook must have at least one page')
      return
    }
    const nextPages = activeDoc.manifest.pages.filter((p) => p.id !== pageId)
    const updated = await window.notifyAPI.fs.updateManifest(
      activeDoc.entry.relDir,
      activeDoc.entry.id,
      { pages: nextPages }
    )
    if (get().activeDoc?.entry.id !== activeDoc.entry.id) return
    set({
      activeDoc: { ...activeDoc, manifest: updated },
      currentPageIndex: Math.min(currentPageIndex, nextPages.length - 1)
    })
    toast.success('Page removed')
  },

  toggleDocFavorite: async () => {
    const { activeDoc } = get()
    if (!activeDoc) return
    const nextFav = !activeDoc.manifest.favorite
    const updated = await window.notifyAPI.fs.updateManifest(
      activeDoc.entry.relDir,
      activeDoc.entry.id,
      { favorite: nextFav }
    )
    if (get().activeDoc?.entry.id !== activeDoc.entry.id) return
    set({ activeDoc: { ...activeDoc, manifest: updated } })
  }
}))

export function clearEditorVaultCaches(): void {
  if (progressTimer) {
    clearTimeout(progressTimer)
    progressTimer = null
  }
  docSessionCache.clear()
  useEditorStore.setState({
    activeDoc: null,
    currentPageIndex: 0,
    outline: []
  })
}
