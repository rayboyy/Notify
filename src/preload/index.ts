import { contextBridge } from 'electron'

const notifyAPI = {
  platform: process.platform,
  versions: {
    electron: process.versions.electron,
    chrome: process.versions.chrome,
    node: process.versions.node
  }
}

contextBridge.exposeInMainWorld('notifyAPI', notifyAPI)
