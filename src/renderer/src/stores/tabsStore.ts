import { create } from 'zustand'
import type { LibraryNotebookEntry } from '@shared/types'

interface TabsState {
  openTabs: LibraryNotebookEntry[]
  addOrFocusTab: (entry: LibraryNotebookEntry) => void
  removeTab: (id: string) => LibraryNotebookEntry | null
  clearTabs: () => void
}

export const useTabsStore = create<TabsState>((set, get) => ({
  openTabs: [],

  addOrFocusTab: (entry) => {
    const existing = get().openTabs
    if (existing.some((t) => t.id === entry.id)) {
      set({ openTabs: existing.map((t) => (t.id === entry.id ? entry : t)) })
      return
    }
    set({ openTabs: [...existing, entry].slice(-12) })
  },

  removeTab: (id) => {
    const current = get().openTabs
    const idx = current.findIndex((t) => t.id === id)
    if (idx === -1) return null
    const next = current.filter((t) => t.id !== id)
    set({ openTabs: next })
    if (next.length === 0) return null
    return next[Math.min(idx, next.length - 1)]
  },

  clearTabs: () => set({ openTabs: [] })
}))
