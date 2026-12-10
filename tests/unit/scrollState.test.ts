import { afterEach, describe, expect, it, vi } from 'vitest'
import { scrollState } from '../../src/renderer/src/lib/scrollState'

describe('ScrollStateController', () => {
  afterEach(() => {
    scrollState.reset()
    vi.useRealTimers()
  })

  it('detects fast scrolling and fires idle listeners once scroll settles', () => {
    vi.useFakeTimers()
    const onIdle = vi.fn()
    const unsub = scrollState.onScrollIdle(onIdle)

    // Simulate rapid 400px jump in 16ms (~25 px/ms -> well above 1.6 px/ms fast threshold)
    scrollState.notifyScroll(0)
    vi.advanceTimersByTime(16)
    scrollState.notifyScroll(400)
    vi.advanceTimersByTime(16)
    scrollState.notifyScroll(850)

    expect(scrollState.isScrolling()).toBe(true)
    expect(scrollState.isFastScrolling()).toBe(true)
    expect(onIdle).not.toHaveBeenCalled()

    // Advance past 95ms settle threshold
    vi.advanceTimersByTime(110)

    expect(scrollState.isScrolling()).toBe(false)
    expect(scrollState.isFastScrolling()).toBe(false)
    expect(onIdle).toHaveBeenCalledTimes(1)

    unsub()
  })

  it('keeps fast-scrolling false during gentle reading scrolls', () => {
    vi.useFakeTimers()

    scrollState.notifyScroll(0)
    vi.advanceTimersByTime(50)
    scrollState.notifyScroll(15)
    vi.advanceTimersByTime(50)
    scrollState.notifyScroll(30)

    expect(scrollState.isScrolling()).toBe(true)
    expect(scrollState.isFastScrolling()).toBe(false)
  })
})
