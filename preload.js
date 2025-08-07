const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
    onSerialData: (callback) => {
        console.log('onSerialData', callback)
        ipcRenderer.on('serial-data', (_, data) => callback(data))
    },
    onClearAll: (callback) => ipcRenderer.on('clear-all', callback),
    clearChipList: () => ipcRenderer.send('clear-chip-list'),
    saveChipList: (chipsList) => ipcRenderer.send('save-chip-list', chipsList),
    saveFile: (content) => ipcRenderer.invoke('save-file', content),
    showMessage: (options) => ipcRenderer.invoke('show-message', options)
});