const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('pianoApp', {
  onCommand: (cb) => ipcRenderer.on('cmd', (_e, cmd) => cb(cmd)),
});
