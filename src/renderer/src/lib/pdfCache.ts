import * as pdfjsLib from 'pdfjs-dist'
import type { PDFDocumentProxy, PDFPageProxy, RenderTask } from 'pdfjs-dist'
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { getDesiredDpr, type PageTileRect } from './viewportCanvas'

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl

export interface PdfOutlineItem {
  title: string
  pageIndex: number | null
  children: PdfOutlineItem[]
}

interface CachedBitmap {
  key: string
  pageKey: string // `${relPath}#${pdfPageIndex}r${rotation}`
  scale: number
  canvas: HTMLCanvasElement
  width: number
  height: number
  bytes: number
  lastUsed: number
}

interface QueuedRenderJob {
  taskKey: string
  priority: number // 0 = current page, 1 = visible, 2 = overscan, 3 = idle prefetch
  seq: number
  run: () => Promise<void>
  reject: (err: unknown) => void
  cancelled: boolean
}

const MAX_CACHE_BYTES = 160 * 1024 * 1024 // 160 MB GPU bitmap budget
const MAX_CACHED_PAGES = 64
const MAX_CONCURRENT_RENDERS = 3
const BASE_PAGE_MAX_EDGE = 2800 // Crisp full-page renders; deep zoom uses renderPageTileToCanvas at native HiDPI!

function quantizeScale(scale: number): number {
  return Math.max(0.005, Math.round(scale * 10000) / 10000)
}

class PdfEngineCache {
  private docs = new Map<string, Promise<PDFDocumentProxy>>()
  private pageBitmaps = new Map<string, CachedBitmap>()
  private totalCacheBytes = 0
  private activeTasks = new Map<string, RenderTask>()

  // Concurrency-bounded priority render queue + per-slot generation guard
  private queue: QueuedRenderJob[] = []
  private queuedByKey = new Map<string, QueuedRenderJob>()
  private taskGenerations = new Map<string, number>()
  private inFlightCacheKeys = new Set<string>()
  private inFlightCount = 0
  private jobSeq = 0

  buildVaultUrl(relPath: string): string {
    const encoded = relPath
      .split('/')
      .map((seg) => encodeURIComponent(seg))
      .join('/')
    return `notify-vault://file/${encoded}`
  }

  getDocument(relPath: string): Promise<PDFDocumentProxy> {
    const existing = this.docs.get(relPath)
    if (existing) return existing

    const url = this.buildVaultUrl(relPath)
    const baseOptions = {
      url,
      rangeChunkSize: 65536 * 4,
      wasmUrl: 'notify-vault://pdfjs/wasm/',
      cMapUrl: 'notify-vault://pdfjs/cmaps/',
      cMapPacked: true,
      standardFontDataUrl: 'notify-vault://pdfjs/standard_fonts/',
      iccUrl: 'notify-vault://pdfjs/iccs/',
      useSystemFonts: true
    }

    const loadingTask = pdfjsLib.getDocument({
      ...baseOptions,
      disableRange: false,
      disableStream: false
    })

    const promise = loadingTask.promise.catch(async () => {
      // Fallback for non-standard PDFs whose xref/compression fails with HTTP 206 range streaming
      try {
        const fallbackTask = pdfjsLib.getDocument({
          ...baseOptions,
          disableRange: true,
          disableStream: true
        })
        return await fallbackTask.promise
      } catch (err) {
        this.docs.delete(relPath)
        throw err
      }
    })

    this.docs.set(relPath, promise)
    return promise
  }

  private async getManagedPage(
    doc: PDFDocumentProxy,
    _relPath: string,
    pdfPageIndex: number
  ): Promise<PDFPageProxy> {
    return doc.getPage(pdfPageIndex + 1)
  }

  async extractOutline(relPath: string): Promise<PdfOutlineItem[]> {
    try {
      const doc = await this.getDocument(relPath)
      const raw = await doc.getOutline()
      if (!raw || raw.length === 0) return []

      const resolveNode = async (
        node: NonNullable<Awaited<ReturnType<PDFDocumentProxy['getOutline']>>>[number]
      ): Promise<PdfOutlineItem> => {
        let pageIndex: number | null = null
        try {
          if (typeof node.dest === 'string') {
            const dest = await doc.getDestination(node.dest)
            if (dest && dest[0]) {
              pageIndex = await doc.getPageIndex(dest[0])
            }
          } else if (Array.isArray(node.dest) && node.dest[0]) {
            pageIndex = await doc.getPageIndex(node.dest[0])
          }
        } catch {
          pageIndex = null
        }

        const children = node.items
          ? await Promise.all(node.items.map((child) => resolveNode(child)))
          : []

        return {
          title: node.title || 'Section',
          pageIndex,
          children
        }
      }

      return Promise.all(raw.map((item) => resolveNode(item)))
    } catch {
      return []
    }
  }

  private evictIfNeeded(): void {
    if (this.pageBitmaps.size <= MAX_CACHED_PAGES && this.totalCacheBytes <= MAX_CACHE_BYTES) {
      return
    }
    const sorted = Array.from(this.pageBitmaps.values()).sort((a, b) => a.lastUsed - b.lastUsed)
    for (const item of sorted) {
      if (this.pageBitmaps.size <= MAX_CACHED_PAGES && this.totalCacheBytes <= MAX_CACHE_BYTES) {
        break
      }
      item.canvas.width = 0
      item.canvas.height = 0
      this.totalCacheBytes = Math.max(0, this.totalCacheBytes - item.bytes)
      this.pageBitmaps.delete(item.key)
    }
  }

  private enqueueRender<T>(
    taskKey: string,
    priority: number,
    executor: (isStale: () => boolean) => Promise<T>
  ): Promise<T> {
    const existingQueued = this.queuedByKey.get(taskKey)
    if (existingQueued) {
      existingQueued.cancelled = true
      this.queuedByKey.delete(taskKey)
    }
    const gen = (this.taskGenerations.get(taskKey) ?? 0) + 1
    this.taskGenerations.set(taskKey, gen)
    const isStale = () => this.taskGenerations.get(taskKey) !== gen

    return new Promise<T>((resolve, reject) => {
      const job: QueuedRenderJob = {
        taskKey,
        priority,
        seq: ++this.jobSeq,
        cancelled: false,
        reject,
        run: async () => {
          if (job.cancelled || isStale()) {
            resolve(undefined as T)
            return
          }
          try {
            const res = await executor(isStale)
            resolve(res)
          } catch (err) {
            reject(err)
          }
        }
      }
      this.queuedByKey.set(taskKey, job)
      this.queue.push(job)
      this.drainQueue()
    })
  }

  private drainQueue(): void {
    while (this.inFlightCount < MAX_CONCURRENT_RENDERS && this.queue.length > 0) {
      // Pick highest-priority (lowest number), newest job
      let bestIdx = -1
      for (let i = 0; i < this.queue.length; i++) {
        const j = this.queue[i]
        if (j.cancelled) continue
        if (
          bestIdx === -1 ||
          j.priority < this.queue[bestIdx].priority ||
          (j.priority === this.queue[bestIdx].priority && j.seq > this.queue[bestIdx].seq)
        ) {
          bestIdx = i
        }
      }

      if (bestIdx === -1) {
        this.queue.length = 0
        return
      }

      const [job] = this.queue.splice(bestIdx, 1)
      if (this.queuedByKey.get(job.taskKey) === job) {
        this.queuedByKey.delete(job.taskKey)
      }
      if (job.cancelled) continue

      this.inFlightCount++
      void job.run().finally(() => {
        this.inFlightCount--
        this.drainQueue()
      })
    }
  }

  /**
   * Synchronous fast-path: blits an already-cached PDF page bitmap before first paint
   * so switching tabs or scrolling back to recently visited pages has ZERO blank-canvas flash!
   */
  drawCachedPageSync(
    relPath: string,
    pdfPageIndex: number,
    scale: number,
    rotation: number,
    targetCanvas: HTMLCanvasElement
  ): boolean {
    const desiredDpr = getDesiredDpr(1.5, 2.25)
    const quantScale = quantizeScale(scale)
    const cacheKey = `${relPath}#${pdfPageIndex}@${quantScale.toFixed(4)}r${rotation}d${desiredDpr.toFixed(2)}`
    const cached = this.pageBitmaps.get(cacheKey)
    if (!cached) return false
    cached.lastUsed = Date.now()
    targetCanvas.width = cached.canvas.width
    targetCanvas.height = cached.canvas.height
    const ctx = targetCanvas.getContext('2d')
    if (ctx) {
      ctx.clearRect(0, 0, targetCanvas.width, targetCanvas.height)
      ctx.drawImage(cached.canvas, 0, 0)
    }
    return true
  }

  /**
   * Nearest-scale synchronous fallback: if this page was cached at a different zoom level,
   * immediately blit it so the page is visible with zero blank flash while the exact scale renders.
   */
  drawNearestCachedPageSync(
    relPath: string,
    pdfPageIndex: number,
    scale: number,
    rotation: number,
    targetCanvas: HTMLCanvasElement
  ): boolean {
    const pageKey = `${relPath}#${pdfPageIndex}r${rotation}`
    let best: CachedBitmap | null = null
    let bestDiff = Infinity
    for (const item of this.pageBitmaps.values()) {
      if (item.pageKey !== pageKey) continue
      const diff = Math.abs(item.scale - scale)
      if (diff < bestDiff) {
        bestDiff = diff
        best = item
      }
    }
    if (!best) return false
    best.lastUsed = Date.now()
    targetCanvas.width = best.canvas.width
    targetCanvas.height = best.canvas.height
    const ctx = targetCanvas.getContext('2d')
    if (ctx) {
      ctx.clearRect(0, 0, targetCanvas.width, targetCanvas.height)
      ctx.drawImage(best.canvas, 0, 0)
    }
    return true
  }

  async renderPageToCanvas(
    relPath: string,
    pdfPageIndex: number,
    scale: number,
    rotation: number,
    targetCanvas: HTMLCanvasElement,
    taskKey: string,
    priority = 1
  ): Promise<{ width: number; height: number }> {
    const desiredDpr = getDesiredDpr(1.5, 2.25)
    const quantScale = quantizeScale(scale)
    const pageKey = `${relPath}#${pdfPageIndex}r${rotation}`
    const cacheKey = `${relPath}#${pdfPageIndex}@${quantScale.toFixed(4)}r${rotation}d${desiredDpr.toFixed(2)}`

    const cached = this.pageBitmaps.get(cacheKey)
    if (cached) {
      cached.lastUsed = Date.now()
      targetCanvas.width = cached.canvas.width
      targetCanvas.height = cached.canvas.height
      const ctx = targetCanvas.getContext('2d')
      if (ctx) {
        ctx.clearRect(0, 0, targetCanvas.width, targetCanvas.height)
        ctx.drawImage(cached.canvas, 0, 0)
      }
      return { width: cached.width, height: cached.height }
    }

    return this.enqueueRender(taskKey, priority, async (isStale) => {
      if (isStale()) return { width: 0, height: 0 }
      // Re-check cache in case another request rendered it while queued
      const nowCached = this.pageBitmaps.get(cacheKey)
      if (nowCached) {
        nowCached.lastUsed = Date.now()
        targetCanvas.width = nowCached.canvas.width
        targetCanvas.height = nowCached.canvas.height
        const ctx = targetCanvas.getContext('2d')
        if (ctx) {
          ctx.clearRect(0, 0, targetCanvas.width, targetCanvas.height)
          ctx.drawImage(nowCached.canvas, 0, 0)
        }
        return { width: nowCached.width, height: nowCached.height }
      }

      const prevTask = this.activeTasks.get(taskKey)
      if (prevTask) {
        try {
          prevTask.cancel()
        } catch {
          // ignore
        }
      }

      const doc = await this.getDocument(relPath)
      if (isStale()) return { width: 0, height: 0 }
      const page = await this.getManagedPage(doc, relPath, pdfPageIndex)
      if (isStale()) return { width: 0, height: 0 }
      const viewport = page.getViewport({ scale: quantScale, rotation })
      const maxEdge = Math.max(viewport.width * desiredDpr, viewport.height * desiredDpr)
      const safeDpr =
        maxEdge > BASE_PAGE_MAX_EDGE ? desiredDpr * (BASE_PAGE_MAX_EDGE / maxEdge) : desiredDpr
      const hiResViewport = page.getViewport({ scale: quantScale * safeDpr, rotation })

      const offscreen = document.createElement('canvas')
      offscreen.width = Math.max(1, Math.floor(hiResViewport.width))
      offscreen.height = Math.max(1, Math.floor(hiResViewport.height))
      const offCtx = offscreen.getContext('2d')
      if (!offCtx) {
        return { width: viewport.width, height: viewport.height }
      }

      const renderTask = page.render({
        canvasContext: offCtx,
        canvas: offscreen,
        viewport: hiResViewport,
        annotationMode: pdfjsLib.AnnotationMode.ENABLE
      })
      this.activeTasks.set(taskKey, renderTask)

      try {
        await renderTask.promise
      } finally {
        if (this.activeTasks.get(taskKey) === renderTask) {
          this.activeTasks.delete(taskKey)
        }
      }

      const bytes = offscreen.width * offscreen.height * 4
      const prevEntry = this.pageBitmaps.get(cacheKey)
      if (prevEntry) {
        this.totalCacheBytes = Math.max(0, this.totalCacheBytes - prevEntry.bytes)
      }
      this.pageBitmaps.set(cacheKey, {
        key: cacheKey,
        pageKey,
        scale: quantScale,
        canvas: offscreen,
        width: viewport.width,
        height: viewport.height,
        bytes,
        lastUsed: Date.now()
      })
      this.totalCacheBytes += bytes
      this.evictIfNeeded()

      if (!isStale()) {
        targetCanvas.width = offscreen.width
        targetCanvas.height = offscreen.height
        const targetCtx = targetCanvas.getContext('2d')
        if (targetCtx) {
          targetCtx.clearRect(0, 0, targetCanvas.width, targetCanvas.height)
          targetCtx.drawImage(offscreen, 0, 0)
        }
      }

      return { width: viewport.width, height: viewport.height }
    })
  }

  /**
   * Low-priority idle prefetch: quietly warms an adjacent page into the bitmap cache
   * after scrolling settles so the next page turn is instant (0ms).
   */
  prefetchPageBitmap(
    relPath: string,
    pdfPageIndex: number,
    scale: number,
    rotation: number
  ): void {
    const desiredDpr = getDesiredDpr(1.5, 2.25)
    const quantScale = quantizeScale(scale)
    const pageKey = `${relPath}#${pdfPageIndex}r${rotation}`
    const cacheKey = `${relPath}#${pdfPageIndex}@${quantScale.toFixed(4)}r${rotation}d${desiredDpr.toFixed(2)}`
    if (this.pageBitmaps.has(cacheKey) || this.inFlightCacheKeys.has(cacheKey)) return

    const taskKey = `prefetch_${relPath}_${pdfPageIndex}`
    void this.enqueueRender(taskKey, 3, async (isStale) => {
      if (isStale() || this.pageBitmaps.has(cacheKey) || this.inFlightCacheKeys.has(cacheKey)) return
      this.inFlightCacheKeys.add(cacheKey)
      try {
        const doc = await this.getDocument(relPath)
        if (isStale()) return
        const page = await this.getManagedPage(doc, relPath, pdfPageIndex)
        if (isStale()) return
        const viewport = page.getViewport({ scale: quantScale, rotation })
        const maxEdge = Math.max(viewport.width * desiredDpr, viewport.height * desiredDpr)
        const safeDpr =
          maxEdge > BASE_PAGE_MAX_EDGE ? desiredDpr * (BASE_PAGE_MAX_EDGE / maxEdge) : desiredDpr
        const hiResViewport = page.getViewport({ scale: quantScale * safeDpr, rotation })

        const offscreen = document.createElement('canvas')
        offscreen.width = Math.max(1, Math.floor(hiResViewport.width))
        offscreen.height = Math.max(1, Math.floor(hiResViewport.height))
        const offCtx = offscreen.getContext('2d')
        if (!offCtx) return

        const renderTask = page.render({
          canvasContext: offCtx,
          canvas: offscreen,
          viewport: hiResViewport,
          annotationMode: pdfjsLib.AnnotationMode.ENABLE
        })
        this.activeTasks.set(taskKey, renderTask)
        try {
          await renderTask.promise
        } finally {
          if (this.activeTasks.get(taskKey) === renderTask) {
            this.activeTasks.delete(taskKey)
          }
        }

        const bytes = offscreen.width * offscreen.height * 4
        this.pageBitmaps.set(cacheKey, {
          key: cacheKey,
          pageKey,
          scale: quantScale,
          canvas: offscreen,
          width: viewport.width,
          height: viewport.height,
          bytes,
          lastUsed: Date.now()
        })
        this.totalCacheBytes += bytes
        this.evictIfNeeded()
      } finally {
        this.inFlightCacheKeys.delete(cacheKey)
      }
    }).catch(() => {})
  }

  /**
   * Renders ONLY the visible viewport-clipped tile of a PDF page at full native HiDPI resolution.
   * Keeps text and vector graphics razor-sharp at 200%–500%+ zoom with bounded GPU memory.
   */
  async renderPageTileToCanvas(
    relPath: string,
    pdfPageIndex: number,
    scale: number,
    rotation: number,
    displayWidth: number,
    displayHeight: number,
    tile: PageTileRect,
    targetCanvas: HTMLCanvasElement,
    taskKey: string
  ): Promise<void> {
    return this.enqueueRender(taskKey, 0, async () => {
      const prevTask = this.activeTasks.get(taskKey)
      if (prevTask) {
        try {
          prevTask.cancel()
        } catch {
          // ignore
        }
      }

      const doc = await this.getDocument(relPath)
      const page = await this.getManagedPage(doc, relPath, pdfPageIndex)
      const viewport = page.getViewport({ scale, rotation })
      const scaleX = (displayWidth / Math.max(1, viewport.width)) * tile.dpr
      const scaleY = (displayHeight / Math.max(1, viewport.height)) * tile.dpr

      const offscreen = document.createElement('canvas')
      offscreen.width = Math.max(1, tile.backingWidth)
      offscreen.height = Math.max(1, tile.backingHeight)
      const offCtx = offscreen.getContext('2d')
      if (!offCtx) return

      const renderTask = page.render({
        canvasContext: offCtx,
        canvas: offscreen,
        viewport,
        transform: [scaleX, 0, 0, scaleY, -tile.x * tile.dpr, -tile.y * tile.dpr],
        annotationMode: pdfjsLib.AnnotationMode.ENABLE
      })
      this.activeTasks.set(taskKey, renderTask)

      try {
        await renderTask.promise
      } finally {
        if (this.activeTasks.get(taskKey) === renderTask) {
          this.activeTasks.delete(taskKey)
        }
      }

      targetCanvas.width = offscreen.width
      targetCanvas.height = offscreen.height
      const targetCtx = targetCanvas.getContext('2d')
      if (targetCtx) {
        targetCtx.setTransform(1, 0, 0, 1, 0, 0)
        targetCtx.clearRect(0, 0, targetCanvas.width, targetCanvas.height)
        targetCtx.drawImage(offscreen, 0, 0)
      }
    })
  }

  cancelTask(taskKey: string): void {
    this.taskGenerations.set(taskKey, (this.taskGenerations.get(taskKey) ?? 0) + 1)
    const queued = this.queuedByKey.get(taskKey)
    if (queued) {
      queued.cancelled = true
      this.queuedByKey.delete(taskKey)
    }
    const task = this.activeTasks.get(taskKey)
    if (task) {
      try {
        task.cancel()
      } catch {
        // ignore
      }
      this.activeTasks.delete(taskKey)
    }
  }

  async getPageTextContent(relPath: string, pdfPageIndex: number) {
    const doc = await this.getDocument(relPath)
    const page = await this.getManagedPage(doc, relPath, pdfPageIndex)
    const textContent = await page.getTextContent()
    return { page, textContent }
  }

  async generateCoverThumbnail(relPath: string): Promise<Uint8Array | null> {
    try {
      const doc = await this.getDocument(relPath)
      const page = await doc.getPage(1)
      const baseVp = page.getViewport({ scale: 1 })
      const scale = Math.min(340 / Math.max(1, baseVp.width), 1.5)
      const vp = page.getViewport({ scale })
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.floor(vp.width))
      canvas.height = Math.max(1, Math.floor(vp.height))
      const ctx = canvas.getContext('2d')
      if (!ctx) return null
      await page.render({ canvasContext: ctx, canvas, viewport: vp }).promise
      const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/webp', 0.82))
      if (!blob) return null
      const buf = await blob.arrayBuffer()
      return new Uint8Array(buf)
    } catch {
      return null
    }
  }
}

export const pdfCache = new PdfEngineCache()
