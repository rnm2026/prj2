const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('neothesiaMidi', {
  isSupported: process.platform === 'win32',
  listOutputs: () => ipcRenderer.invoke('midi:listOutputs'),
  openOutput: (deviceId) => ipcRenderer.invoke('midi:openOutput', deviceId),
  send: (bytes) => ipcRenderer.send('midi:send', bytes),
  reset: () => ipcRenderer.send('midi:reset'),
  closeOutput: () => ipcRenderer.send('midi:closeOutput'),
});
