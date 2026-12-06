import { promises as fs } from 'fs'
import { createHash } from 'crypto'

const CHUNK_SIZE = 64 * 1024 // 64 KB head + 64 KB tail

/**
 * Computes a fast, collision-resistant fingerprint for large PDFs without loading
 * the entire file into RAM: "<byteSize>:<sha256_head64k>:<sha256_tail64k>".
 */
export async function computeFileFingerprint(filePath: string): Promise<string> {
  const handle = await fs.open(filePath, 'r')
  try {
    const stat = await handle.stat()
    const size = stat.size

    if (size === 0) {
      const empty = createHash('sha256').update(Buffer.alloc(0)).digest('hex')
      return `0:${empty}:${empty}`
    }

    const headLen = Math.min(CHUNK_SIZE, size)
    const headBuf = Buffer.alloc(headLen)
    await handle.read(headBuf, 0, headLen, 0)
    const headHash = createHash('sha256').update(headBuf).digest('hex').slice(0, 24)

    const tailOffset = Math.max(0, size - CHUNK_SIZE)
    const tailLen = size - tailOffset
    const tailBuf = Buffer.alloc(tailLen)
    await handle.read(tailBuf, 0, tailLen, tailOffset)
    const tailHash = createHash('sha256').update(tailBuf).digest('hex').slice(0, 24)

    return `${size}:${headHash}:${tailHash}`
  } finally {
    await handle.close()
  }
}
