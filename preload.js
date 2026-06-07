const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  listPorts: () => ipcRenderer.invoke('serial:list'),
  openPort: (portPath, options) => ipcRenderer.invoke('serial:open', portPath, options),
  closePort: () => ipcRenderer.invoke('serial:close'),
  sendData: (data) => ipcRenderer.invoke('serial:send', data),
  onSerialData: (callback) => ipcRenderer.on('serial:data', (_event, data) => callback(data)),
  onSerialStatus: (callback) => ipcRenderer.on('serial:status', (_event, status) => callback(status)),
  removeSerialListeners: () => {
    ipcRenderer.removeAllListeners('serial:data');
    ipcRenderer.removeAllListeners('serial:status');
  }
});
