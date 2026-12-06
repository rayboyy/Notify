import { create } from 'zustand'
import {
  AppSettingsSchema,
  type AccentId,
  type AppSettings,
  type AppSettingsPatch,
  type SurfaceMaterialId,
  type ThemeId
} from '@shared/settingsSchema'

interface SettingsState {
  settings: AppSettings
  loaded: boolean
  load: () => Promise<void>
  update: (patch: AppSettingsPatch) => Promise<AppSettings>
  setTheme: (theme: ThemeId) => Promise<void>
  setAccent: (accent: AccentId) => Promise<void>
  setMaterial: (surfaceMaterial: SurfaceMaterialId) => Promise<void>
  setMica: (enabled: boolean) => Promise<void>
  setReduceAnimations: (enabled: boolean) => Promise<void>
}

export function applyDomTheme(
  settings: Pick<AppSettings, 'theme' | 'accent' | 'surfaceMaterial' | 'useMicaBackdrop'>
): void {
  const root = document.documentElement
  root.setAttribute('data-theme', settings.theme)
  root.setAttribute('data-accent', settings.accent)
  root.setAttribute('data-material', settings.surfaceMaterial ?? 'solid-matte')
  root.setAttribute('data-mica', settings.useMicaBackdrop ? 'true' : 'false')
}

const defaultSettings = AppSettingsSchema.parse({})

export const useSettingsStore = create<SettingsState>((set, get) => ({
  settings: defaultSettings,
  loaded: false,

  load: async () => {
    try {
      const settings = await window.notifyAPI.settings.get()
      applyDomTheme(settings)
      set({ settings, loaded: true })
    } catch {
      applyDomTheme(defaultSettings)
      set({ settings: defaultSettings, loaded: true })
    }
  },

  update: async (patch) => {
    const optimistic: AppSettings = {
      ...get().settings,
      ...patch,
      windowBounds: patch.windowBounds
        ? { ...get().settings.windowBounds, ...patch.windowBounds }
        : get().settings.windowBounds
    }
    applyDomTheme(optimistic)
    set({ settings: optimistic })

    const persisted = await window.notifyAPI.settings.update(patch)
    applyDomTheme(persisted)
    set({ settings: persisted })
    return persisted
  },

  setTheme: async (theme) => {
    await get().update({ theme })
  },

  setAccent: async (accent) => {
    await get().update({ accent })
  },

  setMaterial: async (surfaceMaterial) => {
    await get().update({ surfaceMaterial })
  },

  setMica: async (useMicaBackdrop) => {
    await get().update({ useMicaBackdrop })
  },

  setReduceAnimations: async (reduceAnimations) => {
    await get().update({ reduceAnimations })
  }
}))
