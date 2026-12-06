import chokidar, { type FSWatcher } from 'chokidar'
import { dirname } from 'path'
import {
  NOTIFY_ELEMENTS_DIR,
  NOTIFY_INTERNAL_DIR,
  NOTIFY_TRASH_DIR
} from '@shared/constants'
import { toVaultRelPath } from './paths'
import type { VaultChangeEvent } from '@shared/types'

export type { VaultChangeEvent }

/**
 * Watches the active Windows vault folder so files/folders added, renamed, or deleted
 * in Windows File Explorer appear automatically in Notify without polling.
 */
export class VaultWatcher {
  private watcher: FSWatcher | null = null
  private vaultRoot = ''
  private suppressUntil = 0
  private pendingDirs = new Set<string>()
  private flushTimer: NodeJS.Timeout | null = null
  private onChange: (event: VaultChangeEvent) => void

  constructor(onChange: (event: VaultChangeEvent) => void) {
    this.onChange = onChange
  }

  /**
   * Suppresses watcher broadcasts briefly when Notify itself performs disk writes.
   */
  markInternalWrite(durationMs = 400): void {
    this.suppressUntil = Math.max(this.suppressUntil, Date.now() + durationMs)
  }

  async start(vaultRoot: string): Promise<void> {
    await this.stop()
    this.vaultRoot = vaultRoot

    this.watcher = chokidar.watch(vaultRoot, {
      ignoreInitial: true,
      persistent: true,
      awaitWriteFinish: {
        stabilityThreshold: 220,
        pollInterval: 80
      },
      ignored: (filePath: string) => {
        const norm = filePath.replace(/\\/g, '/').toLowerCase()
        if (norm.includes(`/${NOTIFY_INTERNAL_DIR}/`) || norm.endsWith(`/${NOTIFY_INTERNAL_DIR}`)) {
          return true
        }
        if (norm.includes(`/${NOTIFY_TRASH_DIR}/`) || norm.endsWith(`/${NOTIFY_TRASH_DIR}`)) {
          return true
        }
        if (norm.includes(`/${NOTIFY_ELEMENTS_DIR}/`)) {
          return true
        }
        if (norm.endsWith('.tmp') || norm.endsWith('.crdownload')) {
          return true
        }
        return false
      }
    })

    const handleEvent = (absPath: string): void => {
      if (Date.now() < this.suppressUntil) return
      try {
        const parentRel = toVaultRelPath(this.vaultRoot, dirname(absPath))
        this.pendingDirs.add(parentRel)
      } catch {
        this.pendingDirs.add('')
      }
      this.scheduleFlush()
    }

    this.watcher
      .on('add', handleEvent)
      .on('unlink', handleEvent)
      .on('addDir', handleEvent)
      .on('unlinkDir', handleEvent)
      .on('error', () => {
        // Ignore transient Windows permission errors during Explorer drag-moves
      })
  }

  private scheduleFlush(): void {
    if (this.flushTimer) clearTimeout(this.flushTimer)
    this.flushTimer = setTimeout(() => {
      const dirs = Array.from(this.pendingDirs)
      this.pendingDirs.clear()
      if (dirs.length > 0) {
        this.onChange({
          reason: 'external-fs',
          affectedDirs: dirs,
          timestamp: Date.now()
        })
      }
    }, 240)
  }

  async stop(): Promise<void> {
    if (this.flushTimer) {
      clearTimeout(this.flushTimer)
      this.flushTimer = null
    }
    this.pendingDirs.clear()
    if (this.watcher) {
      await this.watcher.close()
      this.watcher = null
    }
  }
}
