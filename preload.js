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
    showMessage: (options) => ipcRenderer.invoke('show-message', options),
    sendSerialCommand: (command) => ipcRenderer.invoke('send-serial-command', command),
    testSerialCommand: (command) => ipcRenderer.invoke('test-serial-command', command),
    configureGateway: (config) => ipcRenderer.invoke('configure-gateway', config),
    setEnergyPattern: (energyPattern) => ipcRenderer.invoke('set-energy-pattern', energyPattern),
    gatewayControl: (action) => ipcRenderer.invoke('gateway-control', action),
    resetGateway: () => ipcRenderer.invoke('reset-gateway'),
    getGatewayStatus: () => ipcRenderer.invoke('get-gateway-status'),
    connectSerial: (serial) => ipcRenderer.invoke('connect-serial', serial),
    disconnectSerial: () => ipcRenderer.invoke('disconnect-serial'),
    publishSettingsMqtt: (settings) => ipcRenderer.invoke('publish-settings-mqtt', settings),

    // MQTT functions
    mqttConnect: (config) => ipcRenderer.invoke('mqtt-connect', config),
    mqttDisconnect: () => ipcRenderer.invoke('mqtt-disconnect'),
    mqttPublish: (data) => ipcRenderer.invoke('mqtt-publish', data),
    mqttSubscribe: (topic) => ipcRenderer.invoke('mqtt-subscribe', topic),
    testMqttPublish: (testData) => ipcRenderer.invoke('test-mqtt-publish', testData),
    getMqttStatus: () => ipcRenderer.invoke('get-mqtt-status'),
    getMqttConfig: () => ipcRenderer.invoke('get-mqtt-config'),
    onMqttStatus: (callback) => ipcRenderer.on('mqtt-status', (_, data) => callback(data)),
    onMqttMessage: (callback) => ipcRenderer.on('mqtt-message', (_, data) => callback(data))
});