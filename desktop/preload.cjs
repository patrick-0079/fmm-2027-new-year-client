const { contextBridge, ipcRenderer } = require('electron')

if (process.isMainFrame) {
  contextBridge.exposeInMainWorld('fmmNative', {
    request: (command) => ipcRenderer.invoke('garden:system', command),
    listen(receive) {
      const deliver = (_event, value) => receive(value)
      ipcRenderer.on('garden:event', deliver)
      return () => ipcRenderer.removeListener('garden:event', deliver)
    },
  })
}
