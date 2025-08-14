// controllers/gatewayController.js
const { SerialPort } = require('serialport');
const mqtt = require('mqtt');
const { dialog } = require('electron');
const fs = require('fs');
const path = require('path');

class GatewayController {
    constructor() {
        this.chipIds = {};
        this.chipIdsSiqAray = [];
        this.numberSiq = 1;
        this.serialPort = null;
        this.isGatewayRunning = false;
        this.mqttClient = null;
        this.mqttConnected = false;
        this.mainWindow = null;

        this.gatewayConfig = {
            energyPattern: 18,
            timingProfileOn: 5,
            timingProfilePeriod: 15,
            receivedChannel: 37,
            symbol: '1Mhz',
            outputPower: 20,
            rssiThreshold: 0
        };

        this.mqttConfig = {
            broker: 'ws://broker.hivemq.com:8000/mqtt',
            username: process.env.MQTT_USERNAME,
            password: process.env.MQTT_PASSWORD,
            clientId: 852213717688,
            topic: 'wiliot/chips/gateway-852213717688',
            rejectUnauthorized: false,
        };
    }

    setMainWindow(window) {
        this.mainWindow = window;
    }

    // Serial Port Functions
    async startSerial(portPath = null) {
        const BAUD_RATE = 921600;

        if (portPath) {
            console.log('🔌 Connecting to specified port:', portPath);
            const port = new SerialPort({ path: portPath, baudRate: BAUD_RATE });
            this.setupSerialPort(port, portPath);
            return;
        }

        try {
            const ports = await SerialPort.list();
            const portInfo = ports.find(p => p.manufacturer?.includes('Silicon'));
            if (!portInfo) {
                console.log('❌ No Silicon Labs serial device found.');
                return;
            }
            console.log('✅ Silicon Labs serial device found:', portInfo.path);

            const port = new SerialPort({ path: portInfo.path, baudRate: BAUD_RATE });
            this.setupSerialPort(port, portInfo.path);
        } catch (error) {
            console.error('❌ Error starting serial:', error);
        }
    }

    setupSerialPort(port, portPath) {
        this.serialPort = port;
        console.log('✅ Serial port opened:', portPath);
        let buffer = Buffer.alloc(0);

        port.on('data', chunk => {
            buffer = Buffer.concat([buffer, chunk]);
            let newlineIndex;

            while ((newlineIndex = buffer.indexOf('\n')) !== -1) {
                const line = buffer.subarray(0, newlineIndex).toString('utf8').trim();
                buffer = buffer.subarray(newlineIndex + 1);

                if (this.mqttClient && this.mqttClient.connected) {
                    console.log(line);
                    const mqttMessage = {
                        timestamp: new Date().toISOString(),
                        gateway: {
                            clientId: this.mqttConfig.clientId,
                            port: portPath
                        },
                        rawData: line
                    };
                    this.mqttClient.publish(this.mqttConfig.topic, JSON.stringify(mqttMessage));
                }

                this.processChipData(line, portPath);
            }
        });

        port.on('error', err => {
            console.error('Serial Error:', err.message);
        });
    }

    processChipData(line, portPath) {
        const match = line.match(/process_packet\("([A-Fa-f0-9]+)/);
        if (match) {
            const chipId = match[1].slice(0, 12);
            if (!this.chipIds[chipId]) {
                this.chipIds[chipId] = { 'id': chipId, counter: 1, number: this.numberSiq++ };
                console.log('📥 New chip ID:', this.chipIds[chipId]);
                this.chipIdsSiqAray.push(chipId);
                this.mainWindow?.webContents.send('serial-data', this.chipIds[chipId]);

                this.publishChipToMqtt(this.chipIds[chipId], 'new_chip', line, portPath);
            } else {
                this.chipIds[chipId].counter = this.chipIds[chipId].counter + 1;
                this.chipIds[chipId].isNextSequential = this.isNextSequential(
                    this.chipIdsSiqAray[this.chipIdsSiqAray.length - 1],
                    this.chipIdsSiqAray[this.chipIdsSiqAray.length - 2]
                );
                this.mainWindow?.webContents.send('serial-data', this.chipIds[chipId]);

                this.publishChipToMqtt(this.chipIds[chipId], 'chip_update', line, portPath);
            }
        }
    }

    publishChipToMqtt(chipData, type, rawData, portPath) {
        if (this.mqttClient && this.mqttClient.connected) {
            const mqttMessage = {
                timestamp: new Date().toISOString(),
                chipId: chipData.id,
                counter: chipData.counter,
                sequenceNumber: chipData.number,
                type: type,
                gateway: {
                    clientId: this.mqttConfig.clientId,
                    port: portPath
                },
                rawData: rawData
            };

            if (type === 'chip_update') {
                mqttMessage.isSequential = chipData.isNextSequential;
            }

            this.mqttClient.publish(this.mqttConfig.topic, JSON.stringify(mqttMessage));
        }
    }

    isNextSequential(prevId, nextId) {
        const prev = parseInt(prevId, 16);
        const next = parseInt(nextId, 16);
        return next === prev + 1;
    }

    async connectSerial(port) {
        try {
            if (this.serialPort && this.serialPort.isOpen) {
                return { success: true, message: 'Already connected' };
            }

            this.startSerial(port);
            await new Promise(resolve => setTimeout(resolve, 1000));

            if (this.serialPort && this.serialPort.isOpen) {
                return { success: true, message: 'Serial port connected' };
            } else {
                return { success: false, error: 'Failed to connect to serial port' };
            }
        } catch (error) {
            console.error('❌ Error connecting serial:', error);
            return { success: false, error: error.message };
        }
    }

    async disconnectSerial() {
        try {
            if (!this.serialPort || !this.serialPort.isOpen) {
                return { success: true, message: 'Already disconnected' };
            }

            await new Promise((resolve, reject) => {
                this.serialPort.close((err) => {
                    if (err) {
                        console.error('❌ Error closing serial port:', err);
                        reject(err);
                    } else {
                        console.log('✅ Serial port disconnected');
                        this.serialPort = null;
                        resolve();
                    }
                });
            });

            return { success: true, message: 'Serial port disconnected' };
        } catch (error) {
            console.error('❌ Error disconnecting serial:', error);
            return { success: false, error: error.message };
        }
    }

    async sendSerialCommand(command) {
        if (!this.serialPort || !this.serialPort.isOpen) {
            return { success: false, error: 'Serial port not available' };
        }

        try {
            await new Promise((resolve, reject) => {
                this.serialPort.write(command + '\n', (err) => {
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
    }

    async testSerialCommand(command) {
        if (!this.serialPort || !this.serialPort.isOpen) {
            return { success: false, error: 'Serial port not available' };
        }

        try {
            console.log('🧪 Testing serial command:', command);
            await new Promise((resolve, reject) => {
                this.serialPort.write(command + '\n', (err) => {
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
    }

    // Gateway Configuration Functions
    async configureGateway(config) {
        if (!this.serialPort || !this.serialPort.isOpen) {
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

            console.log('📤 Sending configuration commands to COM4:');
            for (const cmd of commands) {
                console.log('   >', cmd);
                await new Promise((resolve, reject) => {
                    this.serialPort.write(cmd + '\n', (err) => {
                        if (err) {
                            console.error('   ❌ Failed to send:', cmd, err);
                            reject(err);
                        } else {
                            console.log('   ✅ Sent successfully:', cmd);
                            resolve();
                        }
                    });
                });
                await new Promise(resolve => setTimeout(resolve, 100));
            }

            this.gatewayConfig = { ...config };
            console.log('📋 Gateway configured via COM4:', this.gatewayConfig);

            this.publishGatewayConfigToMqtt(config, commands);
            return { success: true, config: this.gatewayConfig };
        } catch (error) {
            console.error('❌ Error configuring gateway:', error);
            return { success: false, error: error.message };
        }
    }

    publishGatewayConfigToMqtt(config, commands) {
        if (this.mqttClient && this.mqttClient.connected) {
            const configMessage = {
                timestamp: new Date().toISOString(),
                type: 'gateway_configuration',
                gateway: {
                    clientId: this.mqttConfig.clientId,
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

            this.mqttClient.publish(this.mqttConfig.topic + '/config', JSON.stringify(configMessage));
            console.log('📤 MQTT Published gateway config to:', this.mqttConfig.topic + '/config');
        }
    }

    async gatewayControl(action) {
        if (!this.serialPort || !this.serialPort.isOpen) {
            return { success: false, error: 'Serial port not available' };
        }

        try {
            const command = action === 'start' ? '!run' : '!stop';
            await new Promise((resolve, reject) => {
                this.serialPort.write(command + '\n', (err) => {
                    if (err) reject(err);
                    else resolve();
                });
            });

            this.isGatewayRunning = action === 'start';
            console.log(`🎮 Gateway ${action}ed via COM4`);

            this.publishGatewayControlToMqtt(action, command);
            return { success: true, action: action, running: this.isGatewayRunning };
        } catch (error) {
            console.error('❌ Error controlling gateway:', error);
            return { success: false, error: error.message };
        }
    }

    publishGatewayControlToMqtt(action, command) {
        if (this.mqttClient && this.mqttClient.connected) {
            const controlMessage = {
                timestamp: new Date().toISOString(),
                type: 'gateway_control',
                gateway: {
                    clientId: this.mqttConfig.clientId,
                    port: 'COM4'
                },
                action: action,
                running: this.isGatewayRunning,
                command: command
            };

            this.mqttClient.publish(this.mqttConfig.topic + '/control', JSON.stringify(controlMessage));
            console.log(`📤 MQTT Published gateway control (${action}) to:`, this.mqttConfig.topic + '/control');
        }
    }

    async resetGateway() {
        if (!this.serialPort || !this.serialPort.isOpen) {
            return { success: false, error: 'Serial port not available' };
        }

        try {
            await new Promise((resolve, reject) => {
                this.serialPort.write('!reset\n', (err) => {
                    if (err) reject(err);
                    else resolve();
                });
            });

            this.isGatewayRunning = false;
            console.log('🔄 Gateway reset');
            return { success: true };
        } catch (error) {
            console.error('❌ Error resetting gateway:', error);
            return { success: false, error: error.message };
        }
    }

    async setEnergyPattern(energyPattern) {
        if (!this.serialPort || !this.serialPort.isOpen) {
            return { success: false, error: 'Serial port not available' };
        }

        try {
            const command = `!set_energizing_pattern ${energyPattern}`;

            await new Promise((resolve, reject) => {
                this.serialPort.write(command + '\n', (err) => {
                    if (err) reject(err);
                    else resolve();
                });
            });

            this.gatewayConfig.energyPattern = energyPattern;
            console.log('📋 Energy Pattern changed to:', energyPattern);
            console.log('📤 Command sent to COM4:', command);

            this.publishEnergyPatternToMqtt(energyPattern, command);
            return { success: true, energyPattern: energyPattern, command: command };
        } catch (error) {
            console.error('❌ Error setting energy pattern:', error);
            return { success: false, error: error.message };
        }
    }

    publishEnergyPatternToMqtt(energyPattern, command) {
        if (this.mqttClient && this.mqttClient.connected) {
            const patternMessage = {
                timestamp: new Date().toISOString(),
                type: 'energy_pattern_change',
                gateway: {
                    clientId: this.mqttConfig.clientId,
                    port: 'COM4'
                },
                energyPattern: energyPattern,
                command: command
            };

            this.mqttClient.publish(this.mqttConfig.topic + '/energy-pattern', JSON.stringify(patternMessage));
            console.log('📤 MQTT Published energy pattern change to:', this.mqttConfig.topic + '/energy-pattern');
        }
    }

    getGatewayStatus() {
        return {
            running: this.isGatewayRunning,
            config: this.gatewayConfig,
            portConnected: this.serialPort && this.serialPort.isOpen
        };
    }

    // MQTT Functions
    async mqttConnect(config) {
        try {
            if (this.mqttClient && this.mqttClient.connected) {
                this.mqttClient.end();
            }

            this.mqttConfig = { ...this.mqttConfig, ...config };

            const options = {
                clientId: this.mqttConfig.clientId,
                clean: true,
                connectTimeout: 10000,
                reconnectPeriod: 2000,
            };

            if (this.mqttConfig.username) {
                options.username = this.mqttConfig.username;
                options.password = this.mqttConfig.password;
            }

            console.log('Connecting to MQTT broker:', this.mqttConfig.broker, 'with options:', options);
            this.mqttClient = mqtt.connect(this.mqttConfig.broker, options);

            return new Promise((resolve) => {
                this.mqttClient.on('connect', () => {
                    this.mqttConnected = true;
                    console.log('📡 MQTT Connected to', this.mqttConfig.broker);

                    this.mqttClient.subscribe(this.mqttConfig.topic);
                    console.log('📥 Auto-subscribed to topic:', this.mqttConfig.topic);

                    this.mainWindow?.webContents.send('mqtt-status', { connected: true, broker: this.mqttConfig.broker });
                    resolve({ success: true, broker: this.mqttConfig.broker });
                });

                this.mqttClient.on('error', (err) => {
                    this.mqttConnected = false;
                    console.error('❌ MQTT Connection error:', err);
                    this.mainWindow?.webContents.send('mqtt-status', { connected: false, error: err });
                    resolve({ success: false, error: err });
                });

                this.mqttClient.on('close', () => {
                    this.mqttConnected = false;
                    console.log('📡 MQTT Disconnected');
                    this.mainWindow?.webContents.send('mqtt-status', { connected: false });
                });

                this.mqttClient.on('message', (topic, message) => {
                    console.log('📥 MQTT Message received:', message.toString());

                    try {
                        const parsedMessage = JSON.parse(message.toString());
                        console.log('   Parsed Data:', parsedMessage);
                    } catch (e) {
                        console.log('   Raw Data:', message.toString());
                    }

                    this.mainWindow?.webContents.send('mqtt-message', { topic, message: message.toString() });
                });
            });
        } catch (error) {
            console.error('❌ MQTT Connection error:', error);
            return { success: false, error: error.message };
        }
    }

    async mqttDisconnect() {
        try {
            if (this.mqttClient) {
                this.mqttClient.end();
                this.mqttClient = null;
                this.mqttConnected = false;
                console.log('📡 MQTT Disconnected');
                return { success: true };
            }
            return { success: false, error: 'No MQTT connection to disconnect' };
        } catch (error) {
            console.error('❌ MQTT Disconnect error:', error);
            return { success: false, error: error.message };
        }
    }

    async mqttPublish({ topic = this.mqttConfig.topic, message, retain = false }) {
        try {
            if (!this.mqttClient || !this.mqttClient.connected) {
                return { success: false, error: 'MQTT not connected' };
            }

            this.mqttClient.publish(topic, JSON.stringify(message), { retain });
            console.log('📤 MQTT Published to', topic || this.mqttConfig.topic);
            return { success: true, topic: topic || this.mqttConfig.topic };
        } catch (error) {
            console.error('❌ MQTT Publish error:', error);
            return { success: false, error: error.message };
        }
    }

    async mqttSubscribe(topic) {
        try {
            if (!this.mqttClient || !this.mqttClient.connected) {
                return { success: false, error: 'MQTT not connected' };
            }

            this.mqttClient.subscribe(topic);
            console.log('📥 MQTT Subscribed to', topic);
            return { success: true, topic };
        } catch (error) {
            console.error('❌ MQTT Subscribe error:', error);
            return { success: false, error: error.message };
        }
    }

    async testMqttPublish(testData) {
        try {
            if (!this.mqttClient || !this.mqttClient.connected) {
                return { success: false, error: 'MQTT not connected' };
            }

            const testMessage = {
                timestamp: new Date().toISOString(),
                chipId: testData?.chipId || 'TEST12345678',
                counter: testData?.counter || 1,
                sequenceNumber: testData?.sequenceNumber || 1,
                type: 'test_chip',
                gateway: {
                    clientId: this.mqttConfig.clientId,
                    port: 'COM4'
                },
                rawData: testData?.rawData || 'process_packet("TEST12345678")'
            };

            this.mqttClient.publish(this.mqttConfig.topic, JSON.stringify(testMessage));
            console.log('📤 MQTT Test message published:', testMessage);
            return { success: true, message: testMessage };
        } catch (error) {
            console.error('❌ MQTT Test publish error:', error);
            return { success: false, error: error.message };
        }
    }

    async publishSettingsMqtt(settings) {
        try {
            if (!this.mqttClient || !this.mqttClient.connected) {
                return { success: false, error: 'MQTT not connected' };
            }

            const settingsMessage = {
                timestamp: new Date().toISOString(),
                type: 'mqtt_only_settings',
                gateway: {
                    clientId: this.mqttConfig.clientId,
                    source: 'ui_direct'
                },
                settings: settings
            };

            this.mqttClient.publish(this.mqttConfig.topic + '/settings', JSON.stringify(settingsMessage));
            console.log('📤 MQTT Published settings to:', this.mqttConfig.topic + '/settings');
            console.log('📋 Settings:', settings);

            return { success: true, settings: settings };
        } catch (error) {
            console.error('❌ Error publishing settings to MQTT:', error);
            return { success: false, error: error.message };
        }
    }

    getMqttStatus() {
        return {
            connected: this.mqttConnected,
            broker: this.mqttConfig.broker,
            clientId: this.mqttConfig.clientId,
            topic: this.mqttConfig.topic
        };
    }

    getMqttConfig() {
        return {
            broker: this.mqttConfig.broker,
            username: this.mqttConfig.username,
            password: this.mqttConfig.password,
            clientId: this.mqttConfig.clientId,
            topic: this.mqttConfig.topic
        };
    }

    // File Operations
    async saveFile(data) {
        try {
            const { filePath, canceled } = await dialog.showSaveDialog({
                title: 'Save Chip List',
                defaultPath: 'chipsList.csv',
                filters: [
                    { name: 'CSV Files', extensions: ['csv'] },
                    { name: 'All Files', extensions: ['*'] }
                ]
            });

            if (canceled || !filePath) return { canceled: true };

            const csvHeader = 'ID,Counter,Sequence Number,User Sequence\n';
            const csvRows = data.map(chip =>
                `${chip.id},${chip.counter},${chip.number},${chip.sequence || 0}`
            ).join('\n');
            const csvContent = csvHeader + csvRows;

            fs.writeFileSync(filePath, csvContent, 'utf-8');
            return { canceled: false, filePath };
        } catch (error) {
            console.error('❌ Error saving file:', error);
            throw error;
        }
    }

    clearChipList() {
        this.chipIds = {};
        this.chipIdsSiqAray = [];
        this.numberSiq = 1;
        console.log('🗑️ chipIds object cleared.');
        console.log('🗑️ chipIds', this.chipIds);
        console.log('🗑️ chipIdsSiqAray', this.chipIdsSiqAray);
    }
}

module.exports = GatewayController;
