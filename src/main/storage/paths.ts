import { promises as fs } from 'fs'
import { isAbsolute, join, normalize, relative, resolve, sep } from 'path'
import {
  NOTIFY_ELEMENTS_DIR,
  NOTIFY_INTERNAL_DIR,
  NOTIFY_TRASH_DIR,
  NOTIFY_VAULT_FILE
} from '@shared/constants'

const WINDOWS_RESERVED_NAMES = new Set([
  'CON',
  'PRN',
  'AUX',
  'NUL',
  'COM1',
  'COM2',
  'COM3',
  'COM4',
  'COM5',
  'COM6',
  'COM7',
  'COM8',
  'COM9',
  'LPT1',
  'LPT2',
  'LPT3',
  'LPT4',
  'LPT5',
  'LPT6',
  'LPT7',
  'LPT8',
  'LPT9'
])

const INTERNAL_ENTRIES = new Set([
  NOTIFY_INTERNAL_DIR.toLowerCase(),
  NOTIFY_TRASH_DIR.toLowerCase(),
  NOTIFY_ELEMENTS_DIR.toLowerCase(),
  NOTIFY_VAULT_FILE.toLowerCase(),
  'desktop.ini',
  'thumbs.db',
  '.ds_store'
])

/**
 * Sanitizes a user-provided folder or notebook name for safe Windows storage.
 */
export function sanitizeWindowsName(raw: string, fallback = 'Untitled'): string {
  // Remove control characters and illegal Windows filename chars: < > : " / \ | ? *
  let cleaned = raw
    .replace(/[\u0000-\u001f<>:"/\\|?*]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[. ]+$/g, '')

  if (!cleaned) {
    cleaned = fallback
  }

  // Guard against Windows reserved device names (e.g., CON, NUL, COM1)
  const baseUpper = cleaned.split('.')[0].toUpperCase()
  if (WINDOWS_RESERVED_NAMES.has(baseUpper)) {
    cleaned = `${cleaned}_`
  }

  // Keep individual path segments well within Windows MAX_PATH limits
  if (cleaned.length > 140) {
    cleaned = cleaned.slice(0, 140).trim().replace(/[. ]+$/g, '')
  }

  return cleaned || fallback
}

/**
 * Normalizes a POSIX-style vault-relative path ("", "Physics", "Physics/Rotation").
 * Rejects path traversal ("..") and absolute paths.
 */
export function normalizeRelPath(relPath: string): string {
  if (!relPath || relPath === '/' || relPath === '.') return ''
  const forward = relPath.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '')
  if (!forward) return ''

  if (isAbsolute(relPath) || /^[a-zA-Z]:/.test(forward)) {
    throw new Error(`Invalid relative vault path: "${relPath}"`)
  }

  const segments = forward.split('/').filter(Boolean)
  for (const seg of segments) {
    if (seg === '.' || seg === '..') {
      throw new Error(`Path traversal rejected: "${relPath}"`)
    }
  }
  return segments.join('/')
}

/**
 * Resolves a relative path inside vaultRoot and guarantees containment.
 */
export function resolveInsideVault(vaultRoot: string, relPath = ''): string {
  const rootResolved = resolve(vaultRoot)
  const safeRel = normalizeRelPath(relPath)
  const target = safeRel ? resolve(rootResolved, ...safeRel.split('/')) : rootResolved
  assertInsideVault(rootResolved, target)
  return target
}

/**
 * Ensures targetPath is strictly equal to or nested inside vaultRoot.
 */
export function assertInsideVault(vaultRoot: string, targetPath: string): void {
  const rootNorm = normalize(resolve(vaultRoot))
  const targetNorm = normalize(resolve(targetPath))

  const rootCmp = process.platform === 'win32' ? rootNorm.toLowerCase() : rootNorm
  const targetCmp = process.platform === 'win32' ? targetNorm.toLowerCase() : targetNorm

  if (targetCmp === rootCmp) return
  const prefix = rootCmp.endsWith(sep) ? rootCmp : `${rootCmp}${sep}`
  if (!targetCmp.startsWith(prefix)) {
    throw new Error(`Security violation: path escapes vault root (${targetPath})`)
  }
}

/**
 * Converts an absolute path inside vaultRoot to a POSIX-style relative path.
 */
export function toVaultRelPath(vaultRoot: string, absolutePath: string): string {
  assertInsideVault(vaultRoot, absolutePath)
  const rel = relative(resolve(vaultRoot), resolve(absolutePath))
  if (!rel || rel === '.') return ''
  return rel.split(sep).join('/')
}

export function isHiddenOrInternalEntry(name: string): boolean {
  const lower = name.toLowerCase()
  if (INTERNAL_ENTRIES.has(lower)) return true
  if (lower.endsWith('.tmp') || lower.startsWith('~$')) return true
  return false
}

/**
 * Returns a unique filename/foldername inside dirPath ("Notes", "Notes (2)", etc.).
 */
export async function uniqueEntryName(
  dirPath: string,
  desiredBaseName: string,
  ext = ''
): Promise<string> {
  const safeBase = sanitizeWindowsName(desiredBaseName)
  const suffix = ext && !ext.startsWith('.') ? `.${ext}` : ext

  let candidate = `${safeBase}${suffix}`
  let counter = 2

  while (true) {
    try {
      await fs.access(join(dirPath, candidate))
      candidate = `${safeBase} (${counter})${suffix}`
      counter += 1
    } catch {
      return candidate
    }
  }
}
