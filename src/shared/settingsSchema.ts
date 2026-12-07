import { z } from 'zod'

export const ThemeIdSchema = z.enum([
  'dark-studio',
  'oled-black',
  'midnight-nord',
  'forest-pine',
  'light-paper',
  'warm-sepia',
  'matcha-cream',
  'rose-quartz'
])

export const AccentIdSchema = z.enum([
  'lavender',
  'indigo',
  'sky',
  'teal',
  'mint',
  'emerald',
  'amber',
  'crimson',
  'coral',
  'silver'
])

export const SurfaceMaterialIdSchema = z.enum([
  'solid-matte',
  'elevated-card',
  'crisp-border',
  'soft-tinted'
])

export const WindowBoundsSchema = z.object({
  x: z.number().int().optional(),
  y: z.number().int().optional(),
  width: z.number().int().min(900).default(1320),
  height: z.number().int().min(620).default(840),
  isMaximized: z.boolean().default(false)
})

export const AppSettingsSchema = z.object({
  schemaVersion: z.literal(1).default(1),
  theme: ThemeIdSchema.default('dark-studio'),
  accent: AccentIdSchema.default('lavender'),
  surfaceMaterial: SurfaceMaterialIdSchema.default('solid-matte'),
  useMicaBackdrop: z.boolean().default(false),
  reduceAnimations: z.boolean().default(false),
  vaultPath: z.string().nullable().default(null),
  recentVaults: z.array(z.string()).default([]),
  onboardingCompleted: z.boolean().default(false),
  windowBounds: WindowBoundsSchema.default({
    width: 1320,
    height: 840,
    isMaximized: false
  })
})

export const WindowBoundsPatchSchema = z.object({
  x: z.number().int().optional(),
  y: z.number().int().optional(),
  width: z.number().int().min(900).optional(),
  height: z.number().int().min(620).optional(),
  isMaximized: z.boolean().optional()
})

export const AppSettingsPatchSchema = z.object({
  schemaVersion: z.literal(1).optional(),
  theme: ThemeIdSchema.optional(),
  accent: AccentIdSchema.optional(),
  surfaceMaterial: SurfaceMaterialIdSchema.optional(),
  useMicaBackdrop: z.boolean().optional(),
  reduceAnimations: z.boolean().optional(),
  vaultPath: z.string().nullable().optional(),
  recentVaults: z.array(z.string()).optional(),
  onboardingCompleted: z.boolean().optional(),
  windowBounds: WindowBoundsPatchSchema.optional()
})

export type ThemeId = z.infer<typeof ThemeIdSchema>
export type AccentId = z.infer<typeof AccentIdSchema>
export type SurfaceMaterialId = z.infer<typeof SurfaceMaterialIdSchema>
export type WindowBounds = z.infer<typeof WindowBoundsSchema>
export type AppSettings = z.infer<typeof AppSettingsSchema>
export type AppSettingsPatch = z.infer<typeof AppSettingsPatchSchema>

export const THEME_BACKGROUNDS: Record<ThemeId, string> = {
  'dark-studio': '#121216',
  'oled-black': '#000000',
  'midnight-nord': '#0e1522',
  'forest-pine': '#0d1613',
  'light-paper': '#f2f2ee',
  'warm-sepia': '#ede4d5',
  'matcha-cream': '#e8efe8',
  'rose-quartz': '#f3e9ec'
}

export const THEME_META: Array<{
  id: ThemeId
  label: string
  description: string
  swatches: [string, string, string]
  isDark: boolean
}> = [
  {
    id: 'dark-studio',
    label: 'Dark Studio',
    description: 'Soft matte charcoal for focused sessions',
    swatches: ['#121216', '#1b1b21', '#f7f7fa'],
    isDark: true
  },
  {
    id: 'oled-black',
    label: 'OLED Black',
    description: 'True pitch-black canvas for AMOLED displays',
    swatches: ['#000000', '#101014', '#ffffff'],
    isDark: true
  },
  {
    id: 'midnight-nord',
    label: 'Midnight Nord',
    description: 'Deep arctic slate-navy for late-night study',
    swatches: ['#0e1522', '#172236', '#edf2f8'],
    isDark: true
  },
  {
    id: 'forest-pine',
    label: 'Forest Pine',
    description: 'Calming deep evergreen study desk',
    swatches: ['#0d1613', '#15241f', '#ecf5f1'],
    isDark: true
  },
  {
    id: 'light-paper',
    label: 'Light Paper',
    description: 'Clean crisp paper surface for daytime',
    swatches: ['#f2f2ee', '#ffffff', '#111116'],
    isDark: false
  },
  {
    id: 'warm-sepia',
    label: 'Warm Sepia',
    description: 'Low-glare warm parchment for long reading',
    swatches: ['#ede4d5', '#fbf7ef', '#21170d'],
    isDark: false
  },
  {
    id: 'matcha-cream',
    label: 'Matcha Cream',
    description: 'Soft botanical sage paper that rests the eyes',
    swatches: ['#e8efe8', '#f6faf6', '#15241a'],
    isDark: false
  },
  {
    id: 'rose-quartz',
    label: 'Rose Quartz',
    description: 'Subtle warm editorial blush surface',
    swatches: ['#f3e9ec', '#fcf7f8', '#26161c'],
    isDark: false
  }
]

export const ACCENT_META: Array<{
  id: AccentId
  label: string
  color: string
  lightColor: string
}> = [
  { id: 'lavender', label: 'Violet', color: '#8b5cf6', lightColor: '#6d28d9' },
  { id: 'indigo', label: 'Royal Indigo', color: '#6366f1', lightColor: '#4338ca' },
  { id: 'sky', label: 'Ocean Blue', color: '#3b82f6', lightColor: '#2563eb' },
  { id: 'teal', label: 'Arctic Teal', color: '#14b8a6', lightColor: '#0d9488' },
  { id: 'mint', label: 'Mint', color: '#34d399', lightColor: '#059669' },
  { id: 'emerald', label: 'Emerald', color: '#10b981', lightColor: '#047857' },
  { id: 'amber', label: 'Amber Gold', color: '#f59e0b', lightColor: '#b45309' },
  { id: 'crimson', label: 'Crimson', color: '#ef4444', lightColor: '#dc2626' },
  { id: 'coral', label: 'Rose', color: '#f43f5e', lightColor: '#e11d48' },
  { id: 'silver', label: 'Graphite', color: '#a1a1aa', lightColor: '#27272a' }
]

export const MATERIAL_META: Array<{
  id: SurfaceMaterialId
  label: string
  description: string
}> = [
  {
    id: 'solid-matte',
    label: 'Solid Matte',
    description: 'Clean opaque studio surfaces with crisp contrast'
  },
  {
    id: 'elevated-card',
    label: 'Elevated Depth',
    description: 'Layered matte panels with deeper elevation shadows'
  },
  {
    id: 'crisp-border',
    label: 'High-Contrast Ink',
    description: 'Sharper borders for maximum light & dark clarity'
  },
  {
    id: 'soft-tinted',
    label: 'Accent Tinted',
    description: 'Subtle accent-infused matte panels and popovers'
  }
]
