import * as pdfjsLib from 'pdfjs-dist'
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist'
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
  canvas: HTMLCanvasElement
  width: number
  height: number
  lastUsed: number
}

const MAX_CACHED_PAGES = 28

class PdfEngineCache {
  private docs = new Map<string, Promise<PDFDocumentProxy>>()
  private pageBitmaps = new Map<string, CachedBitmap>()
  private activeTasks = new Map<string, RenderTask>()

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
    const loadingTask = pdfjsLib.getDocument({
      url,
      disableRange: false,
      disableStream: false,
      rangeChunkSize: 65536 * 4
    })

    const promise = loadingTask.promise.catch((err) => {
      this.docs.delete(relPath)
      throw err
    })

    this.docs.set(relPath, promise)
    return promise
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
    if (this.pageBitmaps.size <= MAX_CACHED_PAGES) return
    const sorted = Array.from(this.pageBitmaps.values()).sort((a, b) => a.lastUsed - b.lastUsed)
    const toRemove = sorted.slice(0, this.pageBitmaps.size - MAX_CACHED_PAGES)
    for (const item of toRemove) {
      item.canvas.width = 0
      item.canvas.height = 0
      this.pageBitmaps.delete(item.key)
    }
  }

  /**
   * Synchronous fast-path: blits an already-cached PDF page bitmap before first paint
   * so switching between open PDF tabs has ZERO blank-canvas flash!
   */
  drawCachedPageSync(
    relPath: string,
    pdfPageIndex: number,
    scale: number,
    rotation: number,
    targetCanvas: HTMLCanvasElement
  ): boolean {
    const desiredDpr = getDesiredDpr(1.75, 3)
    const quantScale = Math.round(scale * 100) / 100
    const cacheKey = `${relPath}#${pdfPageIndex}@${quantScale.toFixed(2)}r${rotation}d${desiredDpr.toFixed(2)}`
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

  async renderPageToCanvas(
    relPath: string,
    pdfPageIndex: number,
    scale: number,
    rotation: number,
    targetCanvas: HTMLCanvasElement,
    taskKey: string
  ): Promise<{ width: number; height: number }> {
    // Supersample at least 1.75x (up to 3x on HiDPI) capped at 4K (3840px) per full page for crisp text + zero lag
    const desiredDpr = getDesiredDpr(1.75, 3)
    const quantScale = Math.round(scale * 100) / 100
    const cacheKey = `${relPath}#${pdfPageIndex}@${quantScale.toFixed(2)}r${rotation}d${desiredDpr.toFixed(2)}`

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

    // Cancel any previous in-flight render for this mounted page slot
    const prevTask = this.activeTasks.get(taskKey)
    if (prevTask) {
      try {
        prevTask.cancel()
      } catch {
        // ignore
      }
    }

    const doc = await this.getDocument(relPath)
    const page = await doc.getPage(pdfPageIndex + 1)
    const viewport = page.getViewport({ scale: quantScale, rotation })
    const maxEdge = Math.max(viewport.width * desiredDpr, viewport.height * desiredDpr)
    const safeDpr = maxEdge > 3840 ? desiredDpr * (3840 / maxEdge) : desiredDpr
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

    this.pageBitmaps.set(cacheKey, {
      key: cacheKey,
      canvas: offscreen,
      width: viewport.width,
      height: viewport.height,
      lastUsed: Date.now()
    })
    this.evictIfNeeded()

    targetCanvas.width = offscreen.width
    targetCanvas.height = offscreen.height
    const targetCtx = targetCanvas.getContext('2d')
    if (targetCtx) {
      targetCtx.clearRect(0, 0, targetCanvas.width, targetCanvas.height)
      targetCtx.drawImage(offscreen, 0, 0)
    }

    return { width: viewport.width, height: viewport.height }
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
    const prevTask = this.activeTasks.get(taskKey)
    if (prevTask) {
      try {
        prevTask.cancel()
      } catch {
        // ignore
      }
    }

    const doc = await this.getDocument(relPath)
    const page = await doc.getPage(pdfPageIndex + 1)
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
  }

  cancelTask(taskKey: string): void {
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
    const page = await doc.getPage(pdfPageIndex + 1)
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
