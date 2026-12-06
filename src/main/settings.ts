import { app } from 'electron'
import { promises as fs } from 'fs'
import { dirname, join } from 'path'
import { randomBytes } from 'crypto'
import {
  AppSettingsSchema,
  AppSettingsPatchSchema,
  type AppSettings,
  type AppSettingsPatch
} from '@shared/settingsSchema'

let cachedSettings: AppSettings | null = null
let writeQueue: Promise<void> = Promise.resolve()

export function getSettingsFilePath(): string {
  return join(app.getPath('userData'), 'settings.json')
}

async function atomicWriteJson(filePath: string, data: unknown): Promise<void> {
  await fs.mkdir(dirname(filePath), { recursive: true })
  const tmpPath = `${filePath}.${randomBytes(6).toString('hex')}.tmp`
  const payload = JSON.stringify(data, null, 2)
  await fs.writeFile(tmpPath, payload, 'utf8')
  await fs.rename(tmpPath, filePath)
}

export async function loadSettings(): Promise<AppSettings> {
  if (cachedSettings) return cachedSettings

  const filePath = getSettingsFilePath()
  try {
    const raw = await fs.readFile(filePath, 'utf8')
    const parsed = AppSettingsSchema.safeParse(JSON.parse(raw))
    if (parsed.success) {
      cachedSettings = parsed.data
      return cachedSettings
    }
  } catch {
    // Missing or unreadable settings file falls back cleanly to defaults.
  }

  cachedSettings = AppSettingsSchema.parse({})
  await persistSettings(cachedSettings)
  return cachedSettings
}

function persistSettings(settings: AppSettings): Promise<void> {
  const filePath = getSettingsFilePath()
  const next = writeQueue.then(() => atomicWriteJson(filePath, settings))
  writeQueue = next.catch(() => {})
  return next
}

export async function updateSettings(patchInput: AppSettingsPatch): Promise<AppSettings> {
  const patch = AppSettingsPatchSchema.parse(patchInput)
  const current = await loadSettings()

  const merged: AppSettings = AppSettingsSchema.parse({
    ...current,
    ...patch,
    windowBounds: patch.windowBounds
      ? { ...current.windowBounds, ...patch.windowBounds }
      : current.windowBounds
  })

  cachedSettings = merged
  await persistSettings(merged)
  return merged
}

export function getCachedSettings(): AppSettings {
  return cachedSettings ?? AppSettingsSchema.parse({})
}
