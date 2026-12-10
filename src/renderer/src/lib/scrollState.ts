/**
 * Lightweight zero-React-re-render scroll velocity & idle tracker.
 * Used by DocumentCanvas (producer) and VirtualPage / pdfCache (consumers)
 * so heavy PDF.js rasterizations pause during rapid 300–2,000+ page flings
 * and resume immediately once scrolling slows or settles.
 */

type ScrollIdleListener = () => void

const FAST_VELOCITY_PX_PER_MS = 1.6 // ~1600 px/s triggers fast-scroll deferral
const SCROLL_IDLE_MS = 95

class ScrollStateController {
  private lastScrollTop = 0
  private lastEventTime = 0
  private smoothedVelocity = 0
  private scrolling = false
  private idleTimer: ReturnType<typeof setTimeout> | null = null
  private idleListeners = new Set<ScrollIdleListener>()

  notifyScroll(scrollTop: number): void {
    const now = performance.now()
    const dt = now - this.lastEventTime
    if (dt > 0 && dt < 250) {
      const instVel = Math.abs(scrollTop - this.lastScrollTop) / dt
      this.smoothedVelocity = this.smoothedVelocity * 0.55 + instVel * 0.45
    } else if (dt >= 250) {
      this.smoothedVelocity = 0
    }
    this.lastScrollTop = scrollTop
    this.lastEventTime = now
    this.scrolling = true

    if (this.idleTimer !== null) {
      clearTimeout(this.idleTimer)
    }
    this.idleTimer = setTimeout(() => {
      this.idleTimer = null
      this.scrolling = false
      this.smoothedVelocity = 0
      const listeners = Array.from(this.idleListeners)
      for (const fn of listeners) {
        fn()
      }
    }, SCROLL_IDLE_MS)
  }

  isScrolling(): boolean {
    return this.scrolling
  }

  isFastScrolling(): boolean {
    return this.scrolling && this.smoothedVelocity >= FAST_VELOCITY_PX_PER_MS
  }

  getVelocity(): number {
    return this.smoothedVelocity
  }

  onScrollIdle(listener: ScrollIdleListener): () => void {
    this.idleListeners.add(listener)
    return () => {
      this.idleListeners.delete(listener)
    }
  }

  reset(): void {
    if (this.idleTimer !== null) {
      clearTimeout(this.idleTimer)
      this.idleTimer = null
    }
    this.scrolling = false
    this.smoothedVelocity = 0
    this.lastScrollTop = 0
    this.lastEventTime = 0
  }
}

export const scrollState = new ScrollStateController()
