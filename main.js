const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const mqtt = require('mqtt');

const { SerialPort } = require('serialport');
const process = require("process");
require('dotenv').config();


let mainWindow;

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
}

app.whenReady().then(() => {
    createWindow();
    console.log('startSerial')
    startSerial();

    ipcMain.on('clear-chip-list', () => {
        clearChipList()
    });
    ipcMain.on('save-chip-list', (event, content) => {
        console.log('save-chip-list', content)
        // You can process the chipsList data here if needed
    });

    ipcMain.handle('save-file', async (event, data) => {
        const { filePath, canceled } = await dialog.showSaveDialog({
            title: 'Save Chip List',
            defaultPath: 'chipsList.csv',
            filters: [
                { name: 'CSV Files', extensions: ['csv'] },
                { name: 'All Files', extensions: ['*'] }
            ]
        });

        if (canceled || !filePath) return { canceled: true };

        // Convert data to CSV format
        const csvHeader = 'ID,Counter,Sequence Number,User Sequence\n';
        const csvRows = data.map(chip =>
            `${chip.id},${chip.counter},${chip.number},${chip.sequence || 0}`
        ).join('\n');
        const csvContent = csvHeader + csvRows;

        fs.writeFileSync(filePath, csvContent, 'utf-8');
        return { canceled: false, filePath };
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

    // Handle sending commands to serial port
    ipcMain.handle('send-serial-command', async (event, command) => {
        if (!serialPort || !serialPort.isOpen) {
            return { success: false, error: 'Serial port not available' };
        }

        try {
            await new Promise((resolve, reject) => {
                serialPort.write(command + '\n', (err) => {
                    if (err) reject(err);
                    else resolve();
                });
            });

            console.log('📤 Command sent:', command);
            return { success: true, command: command };
        } catch (error) {
            console.error('❌ Error sending command:', error);
            return { success: false, error: error.message };
        }
    });

    // Test serial port with custom command
    ipcMain.handle('test-serial-command', async (event, command) => {
        if (!serialPort || !serialPort.isOpen) {
            return { success: false, error: 'Serial port not available' };
        }

        try {
            console.log('🧪 Testing serial command:', command);
            await new Promise((resolve, reject) => {
                serialPort.write(command + '\n', (err) => {
                    if (err) {
                        console.error('❌ Test command failed:', err);
                        reject(err);
                    } else {
                        console.log('✅ Test command sent successfully');
                        resolve();
                    }
                });
            });

            return { success: true, command: command };
        } catch (error) {
            console.error('❌ Error sending test command:', error);
            return { success: false, error: error.message };
        }
    });

    // Handle gateway configuration
    ipcMain.handle('configure-gateway', async (event, config) => {
        if (!serialPort || !serialPort.isOpen) {
            return { success: false, error: 'Serial port not available' };
        }

        try {
            const commands = [
                `!set_energizing_pattern ${config.energyPattern}`,
                `!time_profile ${config.timingProfilePeriod} ${config.timingProfileOn}`,
                `!scan_ch ${config.receivedChannel}`,
                `!set_rssi_th ${config.rssiThreshold}`,
                `!set_output_power ${config.outputPower}`
            ];

            // Send commands to COM4 (serial port)
            console.log('📤 Sending configuration commands to COM4:');
            for (const cmd of commands) {
                console.log('   >', cmd);
                await new Promise((resolve, reject) => {
                    serialPort.write(cmd + '\n', (err) => {
                        if (err) {
                            console.error('   ❌ Failed to send:', cmd, err);
                            reject(err);
                        } else {
                            console.log('   ✅ Sent successfully:', cmd);
                            resolve();
                        }
                    });
                });
                await new Promise(resolve => setTimeout(resolve, 100)); // Small delay between commands
            }

            gatewayConfig = { ...config };
            console.log('📋 Gateway configured via COM4:', gatewayConfig);

            // Also publish gateway configuration to MQTT
            if (mqttClient && mqttClient.connected) {
                const configMessage = {
                    timestamp: new Date().toISOString(),
                    type: 'gateway_configuration',
                    gateway: {
                        clientId: mqttConfig.clientId,
                        port: 'COM4'
                    },
                    configuration: {
                        energyPattern: config.energyPattern,
                        timingProfileOn: config.timingProfileOn,
                        timingProfilePeriod: config.timingProfilePeriod,
                        receivedChannel: config.receivedChannel,
                        rssiThreshold: config.rssiThreshold,
                        outputPower: config.outputPower,
                        symbol: config.symbol || '1Mhz'
                    },
                    commands: commands
                };

                mqttClient.publish(mqttConfig.topic + '/config', JSON.stringify(configMessage));
                console.log('📤 MQTT Published gateway config to:', mqttConfig.topic + '/config');
            }

            return { success: true, config: gatewayConfig };
        } catch (error) {
            console.error('❌ Error configuring gateway:', error);
            return { success: false, error: error.message };
        }
    });

    // Handle gateway start/stop
    ipcMain.handle('gateway-control', async (event, action) => {
        if (!serialPort || !serialPort.isOpen) {
            return { success: false, error: 'Serial port not available' };
        }

        try {
            const command = action === 'start' ? '!run' : '!stop';
            await new Promise((resolve, reject) => {
                serialPort.write(command + '\n', (err) => {
                    if (err) reject(err);
                    else resolve();
                });
            });

            isGatewayRunning = action === 'start';
            console.log(`🎮 Gateway ${action}ed via COM4`);

            // Also publish gateway control to MQTT
            if (mqttClient && mqttClient.connected) {
                const controlMessage = {
                    timestamp: new Date().toISOString(),
                    type: 'gateway_control',
                    gateway: {
                        clientId: mqttConfig.clientId,
                        port: 'COM4'
                    },
                    action: action,
                    running: isGatewayRunning,
                    command: command
                };

                mqttClient.publish(mqttConfig.topic + '/control', JSON.stringify(controlMessage));
                console.log(`📤 MQTT Published gateway control (${action}) to:`, mqttConfig.topic + '/control');
            }

            return { success: true, action: action, running: isGatewayRunning };
        } catch (error) {
            console.error('❌ Error controlling gateway:', error);
            return { success: false, error: error.message };
        }
    });

    // Handle gateway reset
    ipcMain.handle('reset-gateway', async (event) => {
        if (!serialPort || !serialPort.isOpen) {
            return { success: false, error: 'Serial port not available' };
        }

        try {
            await new Promise((resolve, reject) => {
                serialPort.write('!reset\n', (err) => {
                    if (err) reject(err);
                    else resolve();
                });
            });

            isGatewayRunning = false;
            console.log('🔄 Gateway reset');
            return { success: true };
        } catch (error) {
            console.error('❌ Error resetting gateway:', error);
            return { success: false, error: error.message };
        }
    });

    // Send individual Energy Pattern command
    ipcMain.handle('set-energy-pattern', async (event, energyPattern) => {
        if (!serialPort || !serialPort.isOpen) {
            return { success: false, error: 'Serial port not available' };
        }

        try {
            const command = `!set_energizing_pattern ${energyPattern}`;

            await new Promise((resolve, reject) => {
                serialPort.write(command + '\n', (err) => {
                    if (err) reject(err);
                    else resolve();
                });
            });

            // Update the stored config
            gatewayConfig.energyPattern = energyPattern;

            console.log('📋 Energy Pattern changed to:', energyPattern);
            console.log('📤 Command sent to COM4:', command);

            // Also publish to MQTT if connected
            if (mqttClient && mqttClient.connected) {
                const patternMessage = {
                    timestamp: new Date().toISOString(),
                    type: 'energy_pattern_change',
                    gateway: {
                        clientId: mqttConfig.clientId,
                        port: 'COM4'
                    },
                    energyPattern: energyPattern,
                    command: command
                };

                mqttClient.publish(mqttConfig.topic + '/energy-pattern', JSON.stringify(patternMessage));
                console.log('📤 MQTT Published energy pattern change to:', mqttConfig.topic + '/energy-pattern');
            }

            return { success: true, energyPattern: energyPattern, command: command };
        } catch (error) {
            console.error('❌ Error setting energy pattern:', error);
            return { success: false, error: error.message };
        }
    });

    // Send settings via MQTT only (without COM4)
    ipcMain.handle('publish-settings-mqtt', async (event, settings) => {
        try {
            if (!mqttClient || !mqttClient.connected) {
                return { success: false, error: 'MQTT not connected' };
            }

            const settingsMessage = {
                timestamp: new Date().toISOString(),
                type: 'mqtt_only_settings',
                gateway: {
                    clientId: mqttConfig.clientId,
                    source: 'ui_direct'
                },
                settings: settings
            };

            mqttClient.publish(mqttConfig.topic + '/settings', JSON.stringify(settingsMessage));
            console.log('📤 MQTT Published settings to:', mqttConfig.topic + '/settings');
            console.log('📋 Settings:', settings);

            return { success: true, settings: settings };
        } catch (error) {
            console.error('❌ Error publishing settings to MQTT:', error);
            return { success: false, error: error.message };
        }
    });

    // Get gateway status
    ipcMain.handle('get-gateway-status', async (event) => {
        return {
            running: isGatewayRunning,
            config: gatewayConfig,
            portConnected: serialPort && serialPort.isOpen
        };
    });

    // MQTT connection handlers
    ipcMain.handle('mqtt-connect', async (event, config) => {
        try {
            if (mqttClient && mqttClient.connected) {
                mqttClient.end();
            }

            mqttConfig = { ...mqttConfig, ...config };

            const options = {
                clientId: mqttConfig.clientId,
                clean: true,
                connectTimeout: 10000, // Increased timeout to 10 seconds
                reconnectPeriod: 2000, // Increased reconnect period
            };

            if (mqttConfig.username) {
                options.username = mqttConfig.username;
                options.password = mqttConfig.password;
            }

            console.log('Connecting to MQTT broker:', mqttConfig.broker, 'with options:', options);

            mqttClient = mqtt.connect(mqttConfig.broker, options);


            return new Promise((resolve) => {
                mqttClient.on('connect', () => {
                    mqttConnected = true;
                    console.log('📡 MQTT Connected to', mqttConfig.broker);

                    // Auto-subscribe to your own topic to see published messages
                    mqttClient.subscribe(mqttConfig.topic);
                    console.log('📥 Auto-subscribed to topic:', mqttConfig.topic);

                    // Also subscribe to the wildcard to see all wiliot chip messages
                    mqttClient.subscribe(mqttConfig.topic);
                    console.log('📥 Auto-subscribed to wildcard: wiliot/chips/+');

                    mainWindow.webContents.send('mqtt-status', { connected: true, broker: mqttConfig.broker });
                    resolve({ success: true, broker: mqttConfig.broker });
                });

                mqttClient.on('error', (err) => {
                    mqttConnected = false;
                    console.error('❌ MQTT Connection error:', err);
                    mainWindow.webContents.send('mqtt-status', { connected: false, error: err });
                    resolve({ success: false, error: err });
                });

                mqttClient.on('close', () => {
                    mqttConnected = false;
                    console.log('📡 MQTT Disconnected');
                    mainWindow.webContents.send('mqtt-status', { connected: false });
                });

                mqttClient.on('message', (topic, message) => {
                    console.log('📥 MQTT Message received:', message.toString());
                    // console.log('   Topic:', topic);
                    // console.log('   Message:', message.toString());
                    // console.log('   Timestamp:', new Date().toISOString());

                    // Try to parse as JSON to show structured data
                    try {
                        const parsedMessage = JSON.parse(message.toString());
                        console.log('   Parsed Data:', parsedMessage);
                    } catch (e) {
                        console.log('   Raw Data:', message.toString());
                    }

                    mainWindow.webContents.send('mqtt-message', { topic, message: message.toString() });
                });
            });
        } catch (error) {
            console.error('❌ MQTT Connection error:', error);
            return { success: false, error: error.message };
        }
    });

    ipcMain.handle('mqtt-disconnect', async (event) => {
        try {
            if (mqttClient) {
                mqttClient.end();
                mqttClient = null;
                mqttConnected = false;
                console.log('📡 MQTT Disconnected');
                return { success: true };
            }
            return { success: false, error: 'No MQTT connection to disconnect' };
        } catch (error) {
            console.error('❌ MQTT Disconnect error:', error);
            return { success: false, error: error.message };
        }
    });

    ipcMain.handle('mqtt-publish', async (event, { topic = mqttConfig.topic, message, retain = false }) => {
        try {
            if (!mqttClient || !mqttClient.connected) {
                return { success: false, error: 'MQTT not connected' };
            }

            mqttClient.publish(topic, JSON.stringify(message), { retain });
            console.log('📤 MQTT Published to', topic || mqttConfig.topic);
            return { success: true, topic: topic || mqttConfig.topic };
        } catch (error) {
            console.error('❌ MQTT Publish error:', error);
            return { success: false, error: error.message };
        }
    });

    ipcMain.handle('mqtt-subscribe', async (event, topic) => {
        try {
            if (!mqttClient || !mqttClient.connected) {
                return { success: false, error: 'MQTT not connected' };
            }

            mqttClient.subscribe(topic);
            console.log('📥 MQTT Subscribed to', topic);
            return { success: true, topic };
        } catch (error) {
            console.error('❌ MQTT Subscribe error:', error);
            return { success: false, error: error.message };
        }
    });

    // Test MQTT publishing
    ipcMain.handle('test-mqtt-publish', async (event, testData) => {
        try {
            if (!mqttClient || !mqttClient.connected) {
                return { success: false, error: 'MQTT not connected' };
            }

            const testMessage = {
                timestamp: new Date().toISOString(),
                chipId: testData?.chipId || 'TEST12345678',
                counter: testData?.counter || 1,
                sequenceNumber: testData?.sequenceNumber || 1,
                type: 'test_chip',
                gateway: {
                    clientId: mqttConfig.clientId,
                    port: 'COM4'
                },
                rawData: testData?.rawData || 'process_packet("TEST12345678")'
            };

            mqttClient.publish(mqttConfig.topic, JSON.stringify(testMessage));
            console.log('📤 MQTT Test message published:', testMessage);
            return { success: true, message: testMessage };
        } catch (error) {
            console.error('❌ MQTT Test publish error:', error);
            return { success: false, error: error.message };
        }
    });

    ipcMain.handle('get-mqtt-status', async (event) => {
        return {
            connected: mqttConnected,
            broker: mqttConfig.broker,
            clientId: mqttConfig.clientId,
            topic: mqttConfig.topic
        };
    });

    // Get MQTT configuration
    ipcMain.handle('get-mqtt-config', async (event) => {
        return {
            broker: mqttConfig.broker,
            username: mqttConfig.username,
            password: mqttConfig.password,
            clientId: mqttConfig.clientId,
            topic: mqttConfig.topic
        };
    });

    // Manual serial connection
    ipcMain.handle('connect-serial', async (event, port) => {
        try {
            if (serialPort && serialPort.isOpen) {
                return { success: true, message: 'Already connected' };
            }

            startSerial(port);

            // Wait a bit and check if connection was successful
            await new Promise(resolve => setTimeout(resolve, 1000));

            if (serialPort && serialPort.isOpen) {
                return { success: true, message: 'Serial port connected' };
            } else {
                return { success: false, error: 'Failed to connect to serial port' };
            }
        } catch (error) {
            console.error('❌ Error connecting serial:', error);
            return { success: false, error: error.message };
        }
    });

    // Manual serial disconnection
    ipcMain.handle('disconnect-serial', async (event) => {
        try {
            if (!serialPort || !serialPort.isOpen) {
                return { success: true, message: 'Already disconnected' };
            }

            await new Promise((resolve, reject) => {
                serialPort.close((err) => {
                    if (err) {
                        console.error('❌ Error closing serial port:', err);
                        reject(err);
                    } else {
                        console.log('✅ Serial port disconnected');
                        serialPort = null;
                        resolve();
                    }
                });
            });

            return { success: true, message: 'Serial port disconnected' };
        } catch (error) {
            console.error('❌ Error disconnecting serial:', error);
            return { success: false, error: error.message };
        }
    });

});

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
});


// initialize the MQTT client
// var client = mqtt.connect(options);

// // setup the callbacks
// client.on('connect', function () {
//     console.log('Connected');
// });

// client.on('error', function (error) {
//     console.log('mqtt error:', error);
// });

// client.on('message', function (topic, message) {
//     // called each time a message is received
//     console.log('Received message:', topic, message.toString());
// });

// // subscribe to topic all topics
// client.subscribe('#');



let chipIds = {};
let chipIdsSiqAray = [];
let numberSiq = 1;
let serialPort = null; // Store port reference for sending commands
let isGatewayRunning = false;
let mqttClient = null;
let mqttConnected = false;
let gatewayConfig = {
    energyPattern: 18,
    timingProfileOn: 5,
    timingProfilePeriod: 15,
    receivedChannel: 37,
    symbol: '1Mhz',
    outputPower: 20,
    rssiThreshold: 0
};


// const options_init = {
//     host: process.env.MQTT_HOST,
//     port: process.env.MQTT_PORT,
//     protocol: 'mqtts',
//     username: process.env.MQTT_USERNAME,
//     password: process.env.MQTT_PASSWORD,
//     clientId: process.env.MQTT_CLIENT_ID,
//     rejectUnauthorized: false,
// }

let mqttConfig = {
    broker: 'ws://broker.hivemq.com:8000/mqtt',
    username: process.env.MQTT_USERNAME,
    password: process.env.MQTT_PASSWORD, // HiveMQ public broker doesn't require authentication
    // clientId: 'wiliot-gateway-' + Math.random().toString(16).substr(2, 8),
    clientId: 852213717688,
    topic: 'wiliot/chips/gateway-852213717688', // Use fixed topic with your client ID
    rejectUnauthorized: false,
};

function isNextSequential(prevId, nextId) {
    const prev = parseInt(prevId, 16);
    const next = parseInt(nextId, 16);
    return next === prev + 1;
}

function startSerial(portPath = null) {
    const BAUD_RATE = 921600;

    // If a specific port is provided, use it directly
    if (portPath) {
        console.log('🔌 Connecting to specified port:', portPath);
        const port = new SerialPort({ path: portPath, baudRate: BAUD_RATE });
        setupSerialPort(port, portPath);
        return;
    }

    // Otherwise, auto-detect Silicon Labs device
    SerialPort.list().then(ports => {
        const portInfo = ports.find(p => p.manufacturer?.includes('Silicon'));
        if (!portInfo) {
            console.log('❌ No Silicon Labs serial device found.');
            return;
        }
        console.log('✅ Silicon Labs serial device found:', portInfo.path);

        const port = new SerialPort({ path: portInfo.path, baudRate: BAUD_RATE });
        setupSerialPort(port, portInfo.path);
    });
}

function setupSerialPort(port, portPath) {
    serialPort = port; // Store reference for sending commands
    console.log('✅ Serial port opened:', portPath);
    let buffer = Buffer.alloc(0);

    port.on('data', chunk => {
        buffer = Buffer.concat([buffer, chunk]);
        let newlineIndex;

        while ((newlineIndex = buffer.indexOf('\n')) !== -1) {
            const line = buffer.subarray(0, newlineIndex).toString('utf8').trim();
            buffer = buffer.subarray(newlineIndex + 1);

            if (mqttClient && mqttClient.connected) {
                console.log(line);
                const mqttMessage = {
                    timestamp: new Date().toISOString(),
                    gateway: {
                        clientId: mqttConfig.clientId,
                        port: portPath
                    },
                    rawData: line // Include original data line
                };
                mqttClient.publish(mqttConfig.topic, JSON.stringify(mqttMessage));
            }

            const match = line.match(/process_packet\("([A-Fa-f0-9]+)/);
            if (match) {
                const chipId = match[1].slice(0, 12);
                if (!chipIds[chipId]) {
                    chipIds[chipId] = { 'id': chipId, counter: 1, number: numberSiq++ }
                    console.log('📥 New chip ID:', chipIds[chipId]);
                    chipIdsSiqAray.push(chipId)
                    mainWindow.webContents.send('serial-data', chipIds[chipId]);

                    // Publish to MQTT if connected
                    if (mqttClient && mqttClient.connected) {
                        const mqttMessage = {
                            timestamp: new Date().toISOString(),
                            chipId: chipIds[chipId].id,
                            counter: chipIds[chipId].counter,
                            sequenceNumber: chipIds[chipId].number,
                            type: 'new_chip',
                            gateway: {
                                clientId: mqttConfig.clientId,
                                port: portPath
                            },
                            rawData: line // Include original data line
                        };
                        mqttClient.publish(mqttConfig.topic, JSON.stringify(mqttMessage));
                    }

                } else {
                    chipIds[chipId].counter = chipIds[chipId].counter + 1;
                    chipIds[chipId].isNextSequential = isNextSequential(chipIdsSiqAray[chipIdsSiqAray.length - 1], chipIdsSiqAray[chipIdsSiqAray.length - 2])
                    mainWindow.webContents.send('serial-data', chipIds[chipId]);

                    // Publish to MQTT if connected
                    if (mqttClient && mqttClient.connected) {
                        const mqttMessage = {
                            timestamp: new Date().toISOString(),
                            chipId: chipIds[chipId].id,
                            counter: chipIds[chipId].counter,
                            sequenceNumber: chipIds[chipId].number,
                            isSequential: chipIds[chipId].isNextSequential,
                            type: 'chip_update',
                            gateway: {
                                clientId: mqttConfig.clientId,
                                port: portPath
                            },
                            rawData: line // Include original data line
                        };

                        if (mqttClient.connected) {
                            mqttClient.publish(mqttConfig.topic, JSON.stringify(mqttMessage));
                        }
                    }
                }
            }
        }
    });

    port.on('error', err => {
        console.error('Serial Error:', err.message);
    });
}

function clearChipList() {
    chipIds = {};
    chipIdsSiqAray = [];
    numberSiq = 1;
    console.log('🗑️ chipIds object cleared.');
    console.log('🗑️ chipIds', chipIds);
    console.log('🗑️ chipIdsSiqAray', chipIdsSiqAray);
}

async function asaveChipList() {

    async function saveFile() {
        const content = "This is the file content!";
        const result = await window.electronAPI.saveFile(content);
        if (!result.canceled) {
            console.log('File saved to:', result.filePath);
        }
    }

    console.log('save file')
    dialog.showSaveDialog(win, {
        title: 'Save CSV File',
        defaultPath: path.join(app.getPath('desktop'), 'data.csv'),
        filters: [{ name: 'CSV Files', extensions: ['csv'] }],
    }).then(result => {
        if (!result.canceled && result.filePath) {
            fs.writeFile(result.filePath, csvString, (err) => {
                if (err) {
                    console.error('Error saving file:', err);
                } else {
                    console.log('CSV file saved to', result.filePath);
                }
            });
        }
    });
}