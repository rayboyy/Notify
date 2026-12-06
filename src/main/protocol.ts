import { protocol } from 'electron'
import { createReadStream, promises as fs } from 'fs'
import { extname } from 'path'
import { Readable } from 'stream'
import { resolveInsideVault } from './storage/paths'

const MIME_TYPES: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.webm': 'audio/webm',
  '.ogg': 'audio/ogg',
  '.mp3': 'audio/mpeg',
  '.json': 'application/json'
}

export function registerVaultSchemePrivilege(): void {
  protocol.registerSchemesAsPrivileged([
    {
      scheme: 'notify-vault',
      privileges: {
        standard: true,
        secure: true,
        supportFetchAPI: true,
        stream: true,
        corsEnabled: true
      }
    }
  ])
}

/**
 * Registers the `notify-vault://file/<relPath>` custom protocol with full HTTP 206
 * byte-range streaming so large 500+ page PDFs stream straight from disk.
 */
export function registerVaultProtocolHandler(getVaultRoot: () => string | null): void {
  protocol.handle('notify-vault', async (request) => {
    const vaultRoot = getVaultRoot()
    if (!vaultRoot) {
      return new Response('No active vault', { status: 404 })
    }

    try {
      const url = new URL(request.url)
      const encodedRel = url.pathname.replace(/^\/+/, '')
      const relPath = decodeURIComponent(encodedRel)
      const absPath = resolveInsideVault(vaultRoot, relPath)

      const stat = await fs.stat(absPath)
      if (!stat.isFile()) {
        return new Response('Not a file', { status: 404 })
      }

      const fileSize = stat.size
      const contentType = MIME_TYPES[extname(absPath).toLowerCase()] ?? 'application/octet-stream'
      const rangeHeader = request.headers.get('range')

      if (rangeHeader) {
        const match = /bytes=(\d*)-(\d*)/.exec(rangeHeader)
        if (!match) {
          return new Response('Malformed Range header', {
            status: 416,
            headers: { 'Content-Range': `bytes */${fileSize}` }
          })
        }

        const start = match[1] ? Number.parseInt(match[1], 10) : 0
        const end = match[2] ? Math.min(Number.parseInt(match[2], 10), fileSize - 1) : fileSize - 1

        if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= fileSize) {
          return new Response('Requested Range Not Satisfiable', {
            status: 416,
            headers: { 'Content-Range': `bytes */${fileSize}` }
          })
        }

        const chunkLength = end - start + 1
        const nodeStream = createReadStream(absPath, { start, end })
        const webStream = Readable.toWeb(nodeStream) as ReadableStream

        return new Response(webStream, {
          status: 206,
          headers: {
            'Content-Type': contentType,
            'Content-Length': String(chunkLength),
            'Content-Range': `bytes ${start}-${end}/${fileSize}`,
            'Accept-Ranges': 'bytes',
            'Cache-Control': 'no-store'
          }
        })
      }

      const nodeStream = createReadStream(absPath)
      const webStream = Readable.toWeb(nodeStream) as ReadableStream
      return new Response(webStream, {
        status: 200,
        headers: {
          'Content-Type': contentType,
          'Content-Length': String(fileSize),
          'Accept-Ranges': 'bytes',
          'Cache-Control': 'no-store'
        }
      })
    } catch {
      return new Response('File not found', { status: 404 })
    }
  })
}
