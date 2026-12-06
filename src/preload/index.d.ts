export interface NotifyAPI {
  platform: NodeJS.Platform
  versions: {
    electron: string
    chrome: string
    node: string
  }
}

declare global {
  interface Window {
    notifyAPI: NotifyAPI
  }
}
