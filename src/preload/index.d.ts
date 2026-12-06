import type { NotifyAPI } from '@shared/types'

declare global {
  interface Window {
    notifyAPI: NotifyAPI
  }
}
