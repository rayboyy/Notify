import type { AppSettings, AppSettingsPatch } from './settingsSchema'

export interface WindowState {
  isMaximized: boolean
  isFullScreen: boolean
  isFocused: boolean
}

export interface VaultInitResult {
  ok: boolean
  vaultPath: string
  created: boolean
  error?: string
}

export interface NotifyAPI {
  platform: NodeJS.Platform
  versions: {
    electron: string
    chrome: string
    node: string
  }
  window: {
    minimize: () => Promise<void>
    toggleMaximize: () => Promise<void>
    toggleFullscreen: () => Promise<void>
    close: () => Promise<void>
    getState: () => Promise<WindowState>
    onStateChange: (callback: (state: WindowState) => void) => () => void
  }
  settings: {
    get: () => Promise<AppSettings>
    update: (patch: AppSettingsPatch) => Promise<AppSettings>
  }
  vault: {
    getDefaultPath: () => Promise<string>
    pickFolder: () => Promise<string | null>
    initVault: (folderPath: string) => Promise<VaultInitResult>
    revealInExplorer: (folderPath: string) => Promise<boolean>
  }
}
