import { z } from 'zod'

export const ThemeIdSchema = z.enum([
  'dark-studio',
  'light-paper',
  'warm-sepia',
  'oled-black'
])

export const AccentIdSchema = z.enum([
  'lavender',
  'sky',
  'mint',
  'coral',
  'amber',
  'indigo',
  'emerald',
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
  'dark-studio': '#111114',
  'light-paper': '#f6f6f3',
  'warm-sepia': '#f2ebe0',
  'oled-black': '#000000'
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
    description: 'Soft matte charcoal with ambient glow',
    swatches: ['#111114', '#18181d', '#f4f4f6'],
    isDark: true
  },
  {
    id: 'light-paper',
    label: 'Light Paper',
    description: 'Clean crisp paper surface for daytime',
    swatches: ['#f6f6f3', '#ffffff', '#18181b'],
    isDark: false
  },
  {
    id: 'warm-sepia',
    label: 'Warm Sepia',
    description: 'Low-glare warm tint for long reading',
    swatches: ['#f2ebe0', '#faf5ec', '#2d2217'],
    isDark: false
  },
  {
    id: 'oled-black',
    label: 'OLED Black',
    description: 'True pitch-black canvas for AMOLED displays',
    swatches: ['#000000', '#0b0b0e', '#fafafa'],
    isDark: true
  }
]

export const ACCENT_META: Array<{
  id: AccentId
  label: string
  color: string
}> = [
  { id: 'lavender', label: 'Lavender', color: '#c4a7f7' },
  { id: 'sky', label: 'Sky Blue', color: '#60a5fa' },
  { id: 'mint', label: 'Mint Teal', color: '#34d399' },
  { id: 'coral', label: 'Coral Rose', color: '#fb7185' },
  { id: 'amber', label: 'Warm Amber', color: '#fbbf24' },
  { id: 'indigo', label: 'Indigo', color: '#818cf8' },
  { id: 'emerald', label: 'Emerald', color: '#10b981' },
  { id: 'silver', label: 'Silver', color: '#e4e4e7' }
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
