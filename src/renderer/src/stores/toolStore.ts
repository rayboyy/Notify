import { create } from 'zustand'
import { PEN_PROFILES, type PenStyleId } from '@renderer/lib/inkEngine'

export type ActiveToolId = 'pen' | 'highlighter' | 'eraser' | 'pan'
export type EraserModeId = 'stroke' | 'partial' | 'highlighter-only'
export type ToolbarFlyoutId = 'pen' | 'highlighter' | 'eraser' | 'color' | null

export const CURATED_INK_PALETTES = {
  'Dark Slide': ['#f4f4f6', '#f43f5e', '#fbbf24', '#34d399', '#60a5fa', '#c4a7f7', '#fb923c'],
  'Classic Ink': ['#18181b', '#dc2626', '#2563eb', '#16a34a', '#7c3aed', '#ea580c', '#0d9488'],
  Highlighters: ['#fde047', '#86efac', '#7dd3fc', '#f9a8d4', '#fdba74', '#d8b4fe'],
  Nord: ['#eceff4', '#88c0d0', '#81a1c1', '#bf616a', '#ebcb8b', '#a3be8c', '#b48ead']
} as const

interface ToolState {
  activeTool: ActiveToolId
  openFlyout: ToolbarFlyoutId

  // Pen config
  penStyle: PenStyleId
  penSize: number
  penOpacity: number
  penSmoothing: number
  penPressure: boolean
  penDash: 'solid' | 'dashed' | 'dotted'
  holdToShape: boolean

  // Highlighter config
  highlighterSize: number
  highlighterOpacity: number
  highlighterColor: string
  highlighterStraightLine: boolean

  // Eraser config (with Noteastic-style granular filter checkboxes!)
  eraserMode: EraserModeId
  eraserSize: number
  erasePen: boolean
  eraseHighlighter: boolean
  eraseLines: boolean
  eraseShapes: boolean

  // Unlimited pinned color swatches
  colorSwatches: string[]
  activeColor: string

  // Ergonomics
  stylusOnly: boolean
  toolbarDock: 'top' | 'bottom'
  toolbarCollapsed: boolean

  selectTool: (tool: ActiveToolId) => void
  setOpenFlyout: (flyout: ToolbarFlyoutId) => void
  setPenStyle: (style: PenStyleId) => void
  setPenConfig: (
    patch: Partial<
      Pick<
        ToolState,
        'penSize' | 'penOpacity' | 'penSmoothing' | 'penPressure' | 'penDash' | 'holdToShape'
      >
    >
  ) => void
  setHighlighterConfig: (
    patch: Partial<
      Pick<
        ToolState,
        'highlighterSize' | 'highlighterOpacity' | 'highlighterColor' | 'highlighterStraightLine'
      >
    >
  ) => void
  setEraserConfig: (
    patch: Partial<
      Pick<
        ToolState,
        'eraserMode' | 'eraserSize' | 'erasePen' | 'eraseHighlighter' | 'eraseLines' | 'eraseShapes'
      >
    >
  ) => void
  selectColor: (hex: string) => void
  addColorSwatch: (hex: string) => void
  removeColorSwatch: (hex: string) => void
  toggleStylusOnly: () => void
  setToolbarDock: (dock: 'top' | 'bottom') => void
  toggleToolbarCollapsed: () => void
}

export const useToolStore = create<ToolState>((set, get) => ({
  activeTool: 'pen',
  openFlyout: null,

  penStyle: 'fountain',
  penSize: 3.2,
  penOpacity: 1,
  penSmoothing: 0.58,
  penPressure: true,
  penDash: 'solid',
  holdToShape: true,

  highlighterSize: 18,
  highlighterOpacity: 0.36,
  highlighterColor: '#fde047',
  highlighterStraightLine: false,

  eraserMode: 'partial',
  eraserSize: 16,
  erasePen: true,
  eraseHighlighter: true,
  eraseLines: true,
  eraseShapes: true,

  colorSwatches: ['#18181b', '#ef4444', '#d946ef', '#3b82f6', '#10b981', '#f59e0b', '#f4f4f6'],
  activeColor: '#ef4444',

  stylusOnly: false,
  toolbarDock: 'top',
  toolbarCollapsed: false,

  selectTool: (tool) => {
    const { activeTool, openFlyout } = get()
    // Second-tap / double-press active tool toggles its configuration flyout!
    if (activeTool === tool && (tool === 'pen' || tool === 'highlighter' || tool === 'eraser')) {
      set({ openFlyout: openFlyout === tool ? null : tool })
      return
    }
    set({ activeTool: tool, openFlyout: null })
  },

  setOpenFlyout: (openFlyout) => set({ openFlyout }),

  setPenStyle: (penStyle) => {
    const preset = PEN_PROFILES[penStyle]
    set({
      penStyle,
      penSmoothing: preset.smoothing,
      penDash: preset.defaultDash
    })
  },

  setPenConfig: (patch) => set((s) => ({ ...s, ...patch })),
  setHighlighterConfig: (patch) => set((s) => ({ ...s, ...patch })),
  setEraserConfig: (patch) => set((s) => ({ ...s, ...patch })),

  selectColor: (hex) => {
    const { activeTool } = get()
    if (activeTool === 'highlighter') {
      set({ highlighterColor: hex })
    } else {
      set({ activeColor: hex })
    }
  },

  addColorSwatch: (hex) => {
    const norm = hex.toLowerCase()
    const current = get().colorSwatches
    if (!current.some((c) => c.toLowerCase() === norm)) {
      set({ colorSwatches: [...current, hex] })
    }
    get().selectColor(hex)
  },

  removeColorSwatch: (hex) => {
    const current = get().colorSwatches
    if (current.length <= 2) return
    set({ colorSwatches: current.filter((c) => c.toLowerCase() !== hex.toLowerCase()) })
  },

  toggleStylusOnly: () => set((s) => ({ stylusOnly: !s.stylusOnly })),
  setToolbarDock: (toolbarDock) => set({ toolbarDock }),
  toggleToolbarCollapsed: () => set((s) => ({ toolbarCollapsed: !s.toolbarCollapsed }))
}))
