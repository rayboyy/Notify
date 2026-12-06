import { promises as fs } from 'fs'
import { dirname } from 'path'
import { randomBytes } from 'crypto'
import { gunzip, gzip } from 'zlib'
import { promisify } from 'util'

const gzipAsync = promisify(gzip)
const gunzipAsync = promisify(gunzip)

// Per-path mutex queue prevents overlapping writes to the same file.
const fileWriteQueues = new Map<string, Promise<void>>()

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms))
}

async function renameWithRetry(src: string, dest: string, attempts = 5): Promise<void> {
  for (let i = 0; i < attempts; i++) {
    try {
      await fs.rename(src, dest)
      return
    } catch (err) {
      const code = (err as NodeJS.ErrnoException)?.code
      const retryable = code === 'EPERM' || code === 'EBUSY' || code === 'EACCES'
      if (!retryable || i === attempts - 1) {
        throw err
      }
      await sleep(15 * (i + 1))
    }
  }
}

/**
 * Crash-safe atomic write: writes to a temp sibling file then renames over targetPath.
 */
export function atomicWriteFile(filePath: string, data: string | Buffer): Promise<void> {
  const key = process.platform === 'win32' ? filePath.toLowerCase() : filePath
  const prev = fileWriteQueues.get(key) ?? Promise.resolve()

  const next = prev
    .catch(() => {})
    .then(async () => {
      await fs.mkdir(dirname(filePath), { recursive: true })
      const tmpPath = `${filePath}.${randomBytes(6).toString('hex')}.tmp`
      try {
        await fs.writeFile(tmpPath, data)
        await renameWithRetry(tmpPath, filePath)
      } catch (err) {
        await fs.unlink(tmpPath).catch(() => {})
        throw err
      }
    })

  fileWriteQueues.set(key, next)
  void next.finally(() => {
    if (fileWriteQueues.get(key) === next) {
      fileWriteQueues.delete(key)
    }
  })

  return next
}

export async function atomicWriteJson(
  filePath: string,
  value: unknown,
  pretty = true
): Promise<void> {
  const text = pretty ? JSON.stringify(value, null, 2) : JSON.stringify(value)
  await atomicWriteFile(filePath, text)
}

/**
 * Writes gzip-compressed JSON (~70% smaller for dense ink pages).
 */
export async function atomicWriteGzipJson(filePath: string, value: unknown): Promise<void> {
  const jsonBuf = Buffer.from(JSON.stringify(value), 'utf8')
  const compressed = await gzipAsync(jsonBuf, { level: 6 })
  await atomicWriteFile(filePath, compressed)
}

/**
 * Reads either a gzip-compressed `.json.gz` or plain `.json` file.
 */
export async function readJsonOrGzipJson<T = unknown>(basePathWithoutExt: string): Promise<T | null> {
  const gzPath = `${basePathWithoutExt}.json.gz`
  const plainPath = `${basePathWithoutExt}.json`

  try {
    const compressed = await fs.readFile(gzPath)
    const raw = await gunzipAsync(compressed)
    return JSON.parse(raw.toString('utf8')) as T
  } catch (err) {
    if ((err as NodeJS.ErrnoException)?.code !== 'ENOENT') {
      // Fall through to plain JSON check in case only plain exists or gz failed
    }
  }

  try {
    const raw = await fs.readFile(plainPath, 'utf8')
    return JSON.parse(raw) as T
  } catch {
    return null
  }
}
