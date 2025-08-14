# Code Refactoring - Gateway Controller

## Overview
The main.js file has been refactored to separate concerns and improve maintainability by moving all business logic functions into a dedicated controller class.

## Changes Made

### Files Created:
1. **`controllers/gatewayController.js`** - New controller class containing all business logic
2. **`main_backup.js`** - Backup of original main.js file

### Files Modified:
1. **`main.js`** - Simplified to only handle Electron app lifecycle and IPC routing

## Architecture

### Before Refactoring:
- All functions mixed in main.js (~785 lines)
- Serial port, MQTT, gateway, and file operations all in one file
- Hard to maintain and test

### After Refactoring:
- **main.js** (~100 lines) - Only app lifecycle and IPC handlers
- **GatewayController** (~400+ lines) - All business logic organized in methods

## GatewayController Class Structure

### Properties:
- `chipIds` - Object to store chip data
- `chipIdsSiqAray` - Array for sequence tracking
- `serialPort` - Serial port connection reference
- `mqttClient` - MQTT client connection
- `gatewayConfig` - Gateway configuration settings
- `mqttConfig` - MQTT connection settings

### Method Categories:

#### Serial Port Methods:
- `startSerial(portPath)` - Initialize serial connection
- `setupSerialPort(port, portPath)` - Configure serial port handlers
- `connectSerial(port)` - Manual serial connection
- `disconnectSerial()` - Disconnect serial port
- `sendSerialCommand(command)` - Send command to serial port
- `testSerialCommand(command)` - Test serial command
- `processChipData(line, portPath)` - Process incoming chip data

#### Gateway Configuration Methods:
- `configureGateway(config)` - Configure gateway settings
- `gatewayControl(action)` - Start/stop gateway
- `resetGateway()` - Reset gateway
- `setEnergyPattern(energyPattern)` - Set energy pattern
- `getGatewayStatus()` - Get current gateway status

#### MQTT Methods:
- `mqttConnect(config)` - Connect to MQTT broker
- `mqttDisconnect()` - Disconnect from MQTT
- `mqttPublish(options)` - Publish MQTT message
- `mqttSubscribe(topic)` - Subscribe to MQTT topic
- `testMqttPublish(testData)` - Test MQTT publishing
- `publishSettingsMqtt(settings)` - Publish settings via MQTT
- `getMqttStatus()` - Get MQTT connection status
- `getMqttConfig()` - Get MQTT configuration

#### File Operations:
- `saveFile(data)` - Save chip data to CSV file
- `clearChipList()` - Clear chip data

#### Utility Methods:
- `setMainWindow(window)` - Set reference to main window
- `isNextSequential(prevId, nextId)` - Check sequential chip IDs
- `publishChipToMqtt(chipData, type, rawData, portPath)` - Publish chip data
- `publishGatewayConfigToMqtt(config, commands)` - Publish config
- `publishGatewayControlToMqtt(action, command)` - Publish control actions
- `publishEnergyPatternToMqtt(energyPattern, command)` - Publish energy pattern

## Benefits of Refactoring

1. **Separation of Concerns**: Business logic separated from Electron app management
2. **Maintainability**: Easier to locate and modify specific functionality
3. **Testability**: Controller can be unit tested independently
4. **Scalability**: Easy to add new features or modify existing ones
5. **Code Organization**: Related methods grouped together logically
6. **Error Handling**: Centralized error handling in controller methods

## Usage

The refactored code maintains the same external API - all IPC handlers work exactly the same way. The only difference is that main.js now delegates all business logic to the GatewayController instance.

```javascript
// Example: main.js delegates to controller
ipcMain.handle('configure-gateway', async (event, config) => {
    return await gatewayController.configureGateway(config);
});
```

## Testing

To test the refactoring:
1. Run `npm start` to ensure the app still works
2. Verify all functions work as before:
   - Serial port connection/disconnection
   - Gateway configuration and control
   - MQTT publishing and subscribing
   - File saving operations
   - Chip data processing

## Rollback

If issues occur, restore the original file:
```bash
move main.js main_refactored.js
move main_backup.js main.js
```
