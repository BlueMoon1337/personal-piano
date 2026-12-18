const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('pianoApp', {
  onCommand: (cb) => ipcRenderer.on('cmd', (_e, cmd) => cb(cmd)),
  onUpdate: (cb) => ipcRenderer.on('update', (_e, state) => cb(state)),
  update: (action) => ipcRenderer.send('update-action', action),
});
