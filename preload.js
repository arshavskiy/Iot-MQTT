const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
    onSerialData: (callback) => {
        console.log('onSerialData', callback)
        ipcRenderer.on('serial-data', (_, data) => callback(data))
    },
    onClearAll: (callback) => ipcRenderer.on('clear-all', callback),
    clearChipList: () => ipcRenderer.send('clear-chip-list')
});