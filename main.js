const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');
const GatewayController = require('./controllers/gatewayController');
require('dotenv').config();

let mainWindow;
const gatewayController = new GatewayController();

function createWindow() {
    mainWindow = new BrowserWindow({
        width: 820,
        height: 710,
        webPreferences: {
            preload: path.join(__dirname, 'preload.js'),
            contextIsolation: true,
            nodeIntegration: false
        }
    });

    mainWindow.loadFile('index.html');
    gatewayController.setMainWindow(mainWindow);
}

app.whenReady().then(() => {
    createWindow();
    console.log('startSerial');
    gatewayController.startSerial();

    // IPC Handlers
    ipcMain.on('clear-chip-list', () => {
        gatewayController.clearChipList();
    });

    ipcMain.on('save-chip-list', (event, content) => {
        console.log('save-chip-list', content);
    });

    ipcMain.handle('save-file', async (event, data) => {
        return await gatewayController.saveFile(data);
    });

    ipcMain.handle('show-message', async (event, options) => {
        const result = await dialog.showMessageBox(mainWindow, {
            type: options.type || 'info',
            title: options.title || 'Message',
            message: options.message || '',
            detail: options.detail || '',
            buttons: options.buttons || ['OK'],
            defaultId: 0
        });
        return result;
    });

    // Serial Port Handlers
    ipcMain.handle('send-serial-command', async (event, command) => {
        return await gatewayController.sendSerialCommand(command);
    });

    ipcMain.handle('test-serial-command', async (event, command) => {
        return await gatewayController.testSerialCommand(command);
    });

    ipcMain.handle('connect-serial', async (event, port) => {
        return await gatewayController.connectSerial(port);
    });

    ipcMain.handle('disconnect-serial', async (event) => {
        return await gatewayController.disconnectSerial();
    });

    // Gateway Configuration Handlers
    ipcMain.handle('configure-gateway', async (event, config) => {
        return await gatewayController.configureGateway(config);
    });

    ipcMain.handle('gateway-control', async (event, action) => {
        return await gatewayController.gatewayControl(action);
    });

    ipcMain.handle('reset-gateway', async (event) => {
        return await gatewayController.resetGateway();
    });

    ipcMain.handle('set-energy-pattern', async (event, energyPattern) => {
        return await gatewayController.setEnergyPattern(energyPattern);
    });

    ipcMain.handle('get-gateway-status', async (event) => {
        return gatewayController.getGatewayStatus();
    });

    // MQTT Handlers
    ipcMain.handle('mqtt-connect', async (event, config) => {
        return await gatewayController.mqttConnect(config);
    });

    ipcMain.handle('mqtt-disconnect', async (event) => {
        return await gatewayController.mqttDisconnect();
    });

    ipcMain.handle('mqtt-publish', async (event, { topic, message, retain = false }) => {
        return await gatewayController.mqttPublish({ topic, message, retain });
    });

    ipcMain.handle('mqtt-subscribe', async (event, topic) => {
        return await gatewayController.mqttSubscribe(topic);
    });

    ipcMain.handle('test-mqtt-publish', async (event, testData) => {
        return await gatewayController.testMqttPublish(testData);
    });

    ipcMain.handle('publish-settings-mqtt', async (event, settings) => {
        return await gatewayController.publishSettingsMqtt(settings);
    });

    ipcMain.handle('get-mqtt-status', async (event) => {
        return gatewayController.getMqttStatus();
    });

    ipcMain.handle('get-mqtt-config', async (event) => {
        return gatewayController.getMqttConfig();
    });
});

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
});
