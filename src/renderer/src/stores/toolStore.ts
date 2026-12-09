import { create } from 'zustand'
import type { Shape, Stroke } from '@shared/schemas'
import { PEN_PROFILES, type PenStyleId } from '@renderer/lib/inkEngine'
import type { ProtractorState, RulerState } from '@renderer/lib/shapeEngine'

export const MAX_PINNED_COLORS = 10

export type ActiveToolId =
  | 'pen'
  | 'highlighter'
  | 'eraser'
  | 'line'
  | 'shape'
  | 'lasso'
  | 'text'
  | 'laser'
  | 'pan'

export type EraserModeId = 'stroke' | 'partial' | 'highlighter-only'
export type ToolbarFlyoutId =
  | 'pen'
  | 'highlighter'
  | 'eraser'
  | 'shape'
  | 'lasso'
  | 'color'
  | 'more'
  | null

export interface VectorClipboard {
  strokes: Stroke[]
  shapes: Shape[]
}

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

  // Eraser config (granular filter checkboxes!)
  eraserMode: EraserModeId
  eraserSize: number
  erasePen: boolean
  eraseHighlighter: boolean
  eraseLines: boolean
  eraseShapes: boolean

  // Shape & Line config
  shapeType: Shape['shapeType']
  shapeStrokeWidth: number
  shapeBorderEnabled: boolean
  shapeFillEnabled: boolean
  shapeFillColor: string
  shapeFillOpacity: number
  shapeDash: 'solid' | 'dashed' | 'dotted'

  // Lasso config (granular element filters + cross-notebook clipboard)
  lassoMode: 'freehand' | 'rect'
  lassoPen: boolean
  lassoHighlighter: boolean
  lassoShapes: boolean
  clipboard: VectorClipboard | null

  // Precision Tools (100% Free — Ruler, Protractor, Laser Pointer!)
  ruler: RulerState
  protractor: ProtractorState
  laserMode: 'comet' | 'dot' | 'halo'
  laserColor: string

  // Unlimited pinned color swatches + custom spectrum palette colors
  colorSwatches: string[]
  customPaletteColors: string[]
  activeColor: string

  // Ergonomics
  stylusOnly: boolean
  toolbarDock: 'top' | 'bottom'
  toolbarCollapsed: boolean

  setActiveToolSilent: (tool: ActiveToolId) => void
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
  setShapeConfig: (
    patch: Partial<
      Pick<
        ToolState,
        | 'shapeType'
        | 'shapeStrokeWidth'
        | 'shapeBorderEnabled'
        | 'shapeFillEnabled'
        | 'shapeFillColor'
        | 'shapeFillOpacity'
        | 'shapeDash'
      >
    >
  ) => void
  setLassoConfig: (
    patch: Partial<Pick<ToolState, 'lassoMode' | 'lassoPen' | 'lassoHighlighter' | 'lassoShapes'>>
  ) => void
  setClipboard: (clip: VectorClipboard | null) => void
  setRuler: (patch: Partial<RulerState>) => void
  toggleRuler: () => void
  setProtractor: (patch: Partial<ProtractorState>) => void
  toggleProtractor: () => void
  setLaserConfig: (patch: Partial<Pick<ToolState, 'laserMode' | 'laserColor'>>) => void
  selectColor: (hex: string) => void
  addColorSwatch: (hex: string) => void
  replaceColorSwatch: (index: number, hex: string) => void
  removeColorSwatch: (hex: string) => void
  addCustomPaletteColor: (hex: string) => number
  updateCustomPaletteColor: (index: number, hex: string) => void
  removeCustomPaletteColor: (index: number) => void
  toggleStylusOnly: () => void
  setToolbarDock: (dock: 'top' | 'bottom') => void
  toggleToolbarCollapsed: () => void
}

export const useToolStore = create<ToolState>((set, get) => ({
  activeTool: 'pen',
  openFlyout: null,

  penStyle: 'ballpoint',
  penSize: 2.8,
  penOpacity: 1,
  penSmoothing: 0.45,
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

  shapeType: 'rect',
  shapeStrokeWidth: 2.5,
  shapeBorderEnabled: true,
  shapeFillEnabled: false,
  shapeFillColor: '#ef4444',
  shapeFillOpacity: 0.25,
  shapeDash: 'solid',

  lassoMode: 'freehand',
  lassoPen: true,
  lassoHighlighter: true,
  lassoShapes: true,
  clipboard: null,

  ruler: {
    visible: false,
    x: 340,
    y: 260,
    angleDeg: 0,
    length: 520,
    thickness: 78
  },
  protractor: {
    visible: false,
    x: 340,
    y: 300,
    radius: 185,
    angleDeg: 0,
    fullCircle: false
  },
  laserMode: 'comet',
  laserColor: '#f43f5e',

  colorSwatches: (() => {
    try {
      const raw = typeof localStorage !== 'undefined' ? localStorage.getItem('notify:pinned-colors') : null
      if (raw) {
        const parsed = JSON.parse(raw)
        if (Array.isArray(parsed) && parsed.length > 0 && parsed.every((x) => typeof x === 'string')) {
          return parsed.slice(0, MAX_PINNED_COLORS)
        }
      }
    } catch {
      // ignore
    }
    return ['#18181b', '#ef4444', '#d946ef', '#3b82f6', '#10b981', '#f59e0b', '#f4f4f6']
  })(),
  customPaletteColors: (() => {
    try {
      const raw =
        typeof localStorage !== 'undefined' ? localStorage.getItem('notify:custom-palette-colors') : null
      if (raw) {
        const parsed = JSON.parse(raw)
        if (Array.isArray(parsed) && parsed.every((x) => typeof x === 'string')) {
          return parsed.slice(0, 18)
        }
      }
    } catch {
      // ignore
    }
    return []
  })(),
  activeColor: '#ef4444',

  stylusOnly: false,
  toolbarDock: 'top',
  toolbarCollapsed: false,

  setActiveToolSilent: (tool) => {
    set({ activeTool: tool, openFlyout: null })
  },

  selectTool: (tool) => {
    const { activeTool, openFlyout } = get()
    const flyoutTools: ActiveToolId[] = ['pen', 'highlighter', 'eraser', 'shape', 'lasso']
    if (activeTool === tool && flyoutTools.includes(tool)) {
      const target = tool as ToolbarFlyoutId
      set({ openFlyout: openFlyout === target ? null : target })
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
  setShapeConfig: (patch) => set((s) => ({ ...s, ...patch })),
  setLassoConfig: (patch) => set((s) => ({ ...s, ...patch })),
  setClipboard: (clipboard) => set({ clipboard }),

  setRuler: (patch) => set((s) => ({ ruler: { ...s.ruler, ...patch } })),
  toggleRuler: () => set((s) => ({ ruler: { ...s.ruler, visible: !s.ruler.visible }, openFlyout: null })),

  setProtractor: (patch) => set((s) => ({ protractor: { ...s.protractor, ...patch } })),
  toggleProtractor: () =>
    set((s) => ({ protractor: { ...s.protractor, visible: !s.protractor.visible }, openFlyout: null })),

  setLaserConfig: (patch) => set((s) => ({ ...s, ...patch })),

  selectColor: (hex) => {
    const { activeTool } = get()
    if (activeTool === 'highlighter') {
      set({ highlighterColor: hex })
    } else if (activeTool === 'laser') {
      set({ laserColor: hex })
    } else {
      set({ activeColor: hex })
    }
  },

  addColorSwatch: (hex) => {
    const norm = hex.toLowerCase()
    const current = get().colorSwatches.slice(0, MAX_PINNED_COLORS)
    if (!current.some((c) => c.toLowerCase() === norm)) {
      const next =
        current.length < MAX_PINNED_COLORS
          ? [...current, hex]
          : [...current.slice(0, MAX_PINNED_COLORS - 1), hex]
      set({ colorSwatches: next })
      try {
        localStorage.setItem('notify:pinned-colors', JSON.stringify(next))
      } catch {
        // ignore
      }
    }
    get().selectColor(hex)
  },

  replaceColorSwatch: (index, hex) => {
    const current = get().colorSwatches
    if (index >= 0 && index < current.length) {
      const next = [...current]
      next[index] = hex
      set({ colorSwatches: next })
      try {
        localStorage.setItem('notify:pinned-colors', JSON.stringify(next))
      } catch {
        // ignore
      }
    }
    get().selectColor(hex)
  },

  removeColorSwatch: (hex) => {
    const current = get().colorSwatches
    if (current.length <= 1) return
    const next = current.filter((c) => c.toLowerCase() !== hex.toLowerCase())
    set({ colorSwatches: next })
    try {
      localStorage.setItem('notify:pinned-colors', JSON.stringify(next))
    } catch {
      // ignore
    }
  },

  addCustomPaletteColor: (hex) => {
    const current = get().customPaletteColors
    const next = [...current, hex.toUpperCase()].slice(-18)
    set({ customPaletteColors: next })
    try {
      localStorage.setItem('notify:custom-palette-colors', JSON.stringify(next))
    } catch {
      // ignore
    }
    return next.length - 1
  },

  updateCustomPaletteColor: (index, hex) => {
    const current = get().customPaletteColors
    if (index < 0 || index >= current.length) return
    const next = [...current]
    next[index] = hex.toUpperCase()
    set({ customPaletteColors: next })
    try {
      localStorage.setItem('notify:custom-palette-colors', JSON.stringify(next))
    } catch {
      // ignore
    }
  },

  removeCustomPaletteColor: (index) => {
    const current = get().customPaletteColors
    if (index < 0 || index >= current.length) return
    const next = current.filter((_, i) => i !== index)
    set({ customPaletteColors: next })
    try {
      localStorage.setItem('notify:custom-palette-colors', JSON.stringify(next))
    } catch {
      // ignore
    }
  },

  toggleStylusOnly: () => set((s) => ({ stylusOnly: !s.stylusOnly })),
  setToolbarDock: (toolbarDock) => set({ toolbarDock }),
  toggleToolbarCollapsed: () => set((s) => ({ toolbarCollapsed: !s.toolbarCollapsed }))
}))
