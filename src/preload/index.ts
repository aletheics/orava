import { contextBridge, ipcRenderer } from 'electron'
import type { OravaApi, Snapshot } from '../shared/contracts'
const api: OravaApi = {
  pick: (p) => ipcRenderer.invoke('orava:pick', p),
  send: (action) => ipcRenderer.invoke('orava:action', action),
  subscribe(cb) {
    const listener = (_: unknown, state: Snapshot) => cb(state)
    ipcRenderer.on('orava:state', listener)
    return () => ipcRenderer.removeListener('orava:state', listener)
  },
}
contextBridge.exposeInMainWorld('orava', api)
