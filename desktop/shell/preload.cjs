const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('islandDesktop', {
  quit: () => ipcRenderer.send('island:quit'),
  readSave: key => ipcRenderer.sendSync('island:read', key),
  writeSave: (key, value) => ipcRenderer.sendSync('island:write', key, value)
});
