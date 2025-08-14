<template>
  <main>
    <div class="container">
      <div style="display: flex; flex-direction: column; gap: 4px; width: calc(100% - 10px);">
        <!-- Table Header -->
        <div style="display: flex; justify-content: space-around; font-weight: 600; padding: 2px; font-size: 10px;">
          <div>ID</div>
          <div>Packages</div>
          <div>Sequence</div>
          <div>Slot</div>
        </div>

        <!-- Chips Table -->
        <section class="table">
          <div v-for="c in chipsList" :key="c.id">
            <div class="row">
              <div>{{ c.id }}</div>
              <div>{{ c.counter }}</div>
              <div>{{ c.number }}</div>
              <div>
                <input type="text" v-model="c.sequence" placeholder="Seq"
                  style="width: 50px; font-size: 9px;" />
              </div>
            </div>
          </div>
        </section>

        <!-- Messages at bottom -->
        <div class="message">
          <div v-if="messages.length === 0" style="text-align: center; color: #a19f9d; font-style: italic;">
            System ready - waiting for messages...
          </div>
          <div v-for="(msg, index) in messages" :key="index" class="message-item">
            <span class="message-timestamp">{{ msg.timestamp }}</span>
            <code>{{ msg.text }}</code>
          </div>
        </div>
      </div>

      <!-- Control Panel -->
      <section class="controls">
        <!-- Data Section -->
        <div class="config-section">
          <h3>Data</h3>
          <div class="config-row">
            <span class="config-label">Target Count:</span>
            <input type="number" v-model="targetCount" class="config-input" min="1" max="100" placeholder="10">
          </div>
          <div class="config-row">
            <span class="config-label">Current:</span>
            <span style="font-weight: 600; color: #0078d4;">{{ chipsList.length }}/{{ targetCount || 0 }}</span>
          </div>
          <div style="display: flex; flex-wrap: wrap; gap: 2px;">
            <button @click="save">💾 Save</button>
            <button @click="clear" class="clear-btn">🗑️ Clear</button>
            <button @click="clearMessages" class="clear-btn">🗑️ Msgs</button>
            <span>
              <span class="blink" style="width: 12px; height: 12px;"
                :class="['status-indicator', lengthReached ? 'status-running' : 'status-disconnected']"></span>
            </span>
          </div>
        </div>

        <!-- Serial Connection -->
        <div class="config-section connect-section">
          <div class="config-row">
            <span class="config-label">COM Port:</span>
            <input type="text" v-model="serialPort" class="config-input" placeholder="COM4"
              :disabled="gatewayStatus.portConnected">
            <span>
              <span class="blink" style="width: 12px; height: 12px;"
                :class="['status-indicator', gatewayStatus.portConnected ? 'status-running' : 'status-disconnected']"></span>
            </span>
          </div>
          <div style="display: flex; gap: 2px;">
            <button @click="connectSerial" :disabled="gatewayStatus.portConnected">
              {{ gatewayStatus.portConnected ? '✅' : '🔗' }}
            </button>
            <button @click="disconnectSerial" :disabled="!gatewayStatus.portConnected" class="clear-btn">
              🔌
            </button>
          </div>
        </div>

        <!-- Gateway Status -->
        <div class="config-section">
          <h3>Gateway Status</h3>
          <div class="config-row">
            <span class="config-label">Status:</span>
            <span>
              <span style="font-size: 8px;"
                :class="['status-indicator', gatewayStatus.running ? 'status-running' : gatewayStatus.portConnected ? 'status-stopped' : 'status-disconnected']"></span>
              {{ gatewayStatus.running ? 'Running' : gatewayStatus.portConnected ? 'Stopped' : 'Disconnected' }}
            </span>
          </div>
        </div>

        <!-- Gateway Controls -->
        <div class="config-section">
          <h3>Controls</h3>
          <div style="display: flex; flex-wrap: wrap; gap: 2px;">
            <button @click="configureGateway">🔧</button>
            <button @click="toggleGateway" :class="gatewayStatus.running ? 'clear-btn' : ''">
              {{ gatewayStatus.running ? '⏹️' : '▶️' }}
            </button>
            <button @click="resetGateway" class="clear-btn">🔄</button>
          </div>
        </div>

        <!-- Gateway Configuration -->
        <div class="config-section">
          <h3>Configuration</h3>
          <div class="config-row">
            <span class="config-label">Energy Pattern:</span>
            <input type="number" v-model="config.energyPattern" class="config-input" min="1" max="51">
          </div>
          <div class="config-row">
            <span class="config-label">Timing ON:</span>
            <input type="number" v-model="config.timingProfileOn" class="config-input" min="1" max="100">
          </div>
          <div class="config-row">
            <span class="config-label">Timing Period:</span>
            <input type="number" v-model="config.timingProfilePeriod" class="config-input" min="1" max="100">
          </div>
          <div class="config-row">
            <span class="config-label">RX Channel:</span>
            <input type="number" v-model="config.receivedChannel" class="config-input" min="0" max="39">
          </div>
          <div class="config-row">
            <span class="config-label">Symbol:</span>
            <select v-model="config.symbol" class="config-select">
              <option>1Mhz</option>
              <option>2Mhz</option>
              <option>2Mhz NRF</option>
            </select>
          </div>
          <div class="config-row">
            <span class="config-label">Output Power:</span>
            <input type="number" v-model="config.outputPower" class="config-input" min="-21" max="22">
          </div>
          <div class="config-row">
            <span class="config-label">RSSI Threshold:</span>
            <input type="number" v-model="config.rssiThreshold" class="config-input" min="-100" max="0">
          </div>
        </div>

        <!-- MQTT Connection -->
        <div class="config-section">
          <h3>MQTT Connection</h3>
          <div class="mqtt-status" :class="mqttStatus.connected ? 'mqtt-connected' : 'mqtt-disconnected'">
            {{ mqttStatus.connected ? '🟢 Connected to ' + mqttStatus.broker : '🔴 Disconnected' }}
          </div>
          <div style="display: flex; gap: 2px;">
            <button @click="toggleMqttConnection" :class="mqttStatus.connected ? 'clear-btn' : ''">
              {{ mqttStatus.connected ? '🔌' : '🔗' }}
            </button>
            <button v-if="mqttStatus.connected" @click="testMqttPublish">
              📤
            </button>
          </div>
        </div>
      </section>
    </div>
  </main>
</template>

<script>
import { ref, reactive, watch, onMounted, nextTick } from 'vue'

// Mock Electron API for development
const mockElectronAPI = {
  saveFile: async (data) => ({ canceled: false, filePath: 'mock-file.csv' }),
  clearChipList: () => console.log('Mock: Clear chip list'),
  showMessage: async (options) => ({ response: 0 }),
  configureGateway: async (config) => ({ success: true }),
  gatewayControl: async (action) => ({ success: true }),
  resetGateway: async () => ({ success: true }),
  getGatewayStatus: async () => ({ running: false, portConnected: false }),
  connectSerial: async (port) => ({ success: true }),
  disconnectSerial: async () => ({ success: true }),
  mqttConnect: async (config) => ({ success: true, broker: config.broker }),
  mqttDisconnect: async () => ({ success: true }),
  getMqttStatus: async () => ({ connected: false, broker: '', clientId: '' }),
  testMqttPublish: async (data) => ({ success: true, message: data }),
  getMqttConfig: async () => ({
    broker: 'ws://broker.hivemq.com:8000/mqtt',
    username: '',
    password: '',
    clientId: '852213717688',
    topic: 'wiliot/chips'
  }),
  onMqttStatus: (callback) => console.log('Mock: MQTT status listener'),
  onMqttMessage: (callback) => console.log('Mock: MQTT message listener'),
  onSerialData: (callback) => console.log('Mock: Serial data listener')
}

// Use mock API in browser, real API in Electron
const electronAPI = typeof window !== 'undefined' && window.electronAPI ? window.electronAPI : mockElectronAPI

export default {
  name: 'GatewayApp',
  setup() {
    // Reactive data
    const title = ref('📡 Local Gateway APP')
    const messages = ref([])
    const sequence = ref('')
    const chipsList = ref([])
    const commandText = ref('')
    const serialPort = ref('COM4')
    const lengthReached = ref(false)
    const targetCount = ref(6)
    
    const config = reactive({
      energyPattern: 51,
      timingProfileOn: 5,
      timingProfilePeriod: 15,
      receivedChannel: 37,
      symbol: '1Mhz',
      outputPower: 22,
      rssiThreshold: 0
    })
    
    const gatewayStatus = reactive({
      running: false,
      portConnected: false,
      config: {}
    })
    
    const mqttConfig = reactive({
      broker: 'ws://broker.hivemq.com:8000/mqtt',
      username: '',
      password: '',
      clientId: '',
      topic: 'wiliot/chips'
    })
    
    const mqttStatus = reactive({
      connected: false,
      broker: '',
      clientId: ''
    })

    // Methods
    const addMessage = (text) => {
      const timestamp = new Date().toLocaleTimeString()
      messages.value.push({ text, timestamp })

      if (messages.value.length > 10) {
        messages.value.shift()
      }

      nextTick(() => {
        const messageContainer = document.querySelector('.message')
        if (messageContainer) {
          messageContainer.scrollTop = messageContainer.scrollHeight
        }
      })
    }

    const clearMessages = () => {
      messages.value = []
    }

    const playNotificationSound = () => {
      try {
        const audioContext = new (window.AudioContext || window.webkitAudioContext)()
        const oscillator = audioContext.createOscillator()
        const gainNode = audioContext.createGain()

        oscillator.connect(gainNode)
        gainNode.connect(audioContext.destination)

        oscillator.frequency.setValueAtTime(800, audioContext.currentTime)
        oscillator.frequency.setValueAtTime(1200, audioContext.currentTime + 0.1)
        oscillator.frequency.setValueAtTime(800, audioContext.currentTime + 0.2)

        gainNode.gain.setValueAtTime(1.0, audioContext.currentTime)
        gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.4)

        oscillator.start(audioContext.currentTime)
        oscillator.stop(audioContext.currentTime + 0.4)
      } catch (error) {
        console.log('Audio notification not available:', error)
      }
    }

    const checkTargetReached = () => {
      const currentCount = chipsList.value.length
      const target = parseInt(targetCount.value) || 0

      if (target > 0 && currentCount >= target && !lengthReached.value) {
        lengthReached.value = true
        playNotificationSound()
        addMessage(`🎯 Target reached! Found ${currentCount} chips`)
      } else if (currentCount < target && lengthReached.value) {
        lengthReached.value = false
      }
    }

    const save = async () => {
      const chipIdsToPrint = chipsList.value.map(c => ({
        id: c.id,
        counter: c.counter,
        number: c.number,
        sequence: c.sequence || 0
      }))

      try {
        const result = await electronAPI.saveFile(chipIdsToPrint)
        if (!result.canceled) {
          console.log('File saved to:', result.filePath)
          addMessage(`File saved: ${result.filePath}`)
          await showDialog('File saved successfully', `The chip list has been saved to ${result.filePath}`)
        }
      } catch (error) {
        console.error('Error saving file:', error)
        addMessage('Error saving file')
      }
    }

    const clear = () => {
      chipsList.value = []
      lengthReached.value = false
      electronAPI.clearChipList()
      addMessage('Chip list cleared')
    }

    const showDialog = async (title, detail) => {
      try {
        const result = await electronAPI.showMessage({
          type: 'info',
          title: title,
          message: detail,
          buttons: ['OK']
        })
        console.log('Dialog result:', result)
      } catch (error) {
        console.error('Error showing dialog:', error)
      }
    }

    const configureGateway = async () => {
      try {
        const plainConfig = { ...config }
        const result = await electronAPI.configureGateway(plainConfig)
        if (result.success) {
          addMessage('Gateway configured successfully')
          updateGatewayStatus()
        } else {
          addMessage(`Configuration failed: ${result.error}`)
        }
      } catch (error) {
        console.error('Error configuring gateway:', error)
        addMessage('Configuration failed')
      }
    }

    const toggleGateway = async () => {
      const action = gatewayStatus.running ? 'stop' : 'start'
      try {
        const result = await electronAPI.gatewayControl(action)
        if (result.success) {
          addMessage(`Gateway ${action}ed successfully`)
          updateGatewayStatus()
        } else {
          addMessage(`Failed to ${action} gateway: ${result.error}`)
        }
      } catch (error) {
        console.error(`Error ${action}ing gateway:`, error)
        addMessage(`Failed to ${action} gateway`)
      }
    }

    const resetGateway = async () => {
      try {
        const result = await electronAPI.resetGateway()
        if (result.success) {
          addMessage('Gateway reset successfully')
          chipsList.value = []
          updateGatewayStatus()
        } else {
          addMessage(`Reset failed: ${result.error}`)
        }
      } catch (error) {
        console.error('Error resetting gateway:', error)
        addMessage('Reset failed')
      }
    }

    const updateGatewayStatus = async () => {
      try {
        const status = await electronAPI.getGatewayStatus()
        console.log('Gateway Status:', status)
        gatewayStatus.running = true
        gatewayStatus.portConnected = status.portConnected
      } catch (error) {
        console.error('Error getting gateway status:', error)
      }
    }

    const connectSerial = async () => {
      try {
        addMessage(`Connecting to serial port ${serialPort.value}...`)
        const result = await electronAPI.connectSerial(serialPort.value)

        if (result.success) {
          addMessage(`Connected to ${serialPort.value} successfully`)
          updateGatewayStatus()
        } else {
          addMessage(`Serial connection failed: ${result.error}`)
        }
      } catch (error) {
        console.error('Error connecting serial:', error)
        addMessage('Failed to connect to serial port')
      }
    }

    const disconnectSerial = async () => {
      try {
        addMessage('Disconnecting from serial port...')
        const result = await electronAPI.disconnectSerial()

        if (result.success) {
          addMessage('Serial port disconnected successfully')
          updateGatewayStatus()
        } else {
          addMessage(`Serial disconnection failed: ${result.error}`)
        }
      } catch (error) {
        console.error('Error disconnecting serial:', error)
        addMessage('Failed to disconnect from serial port')
      }
    }

    const toggleMqttConnection = async () => {
      try {
        if (mqttStatus.connected) {
          const result = await electronAPI.mqttDisconnect()
          if (result.success) {
            addMessage('MQTT disconnected')
          } else {
            addMessage(`MQTT disconnect failed: ${result.error}`)
          }
        } else {
          const config = { ...mqttConfig }
          const result = await electronAPI.mqttConnect(config)
          if (result.success) {
            addMessage(`MQTT connected to ${result.broker}`)
          } else {
            addMessage(`MQTT connection failed: ${result.error}`)
          }
        }
        updateMqttStatus()
      } catch (error) {
        console.error('Error toggling MQTT connection:', error)
        addMessage('MQTT connection error')
      }
    }

    const updateMqttStatus = async () => {
      try {
        const status = await electronAPI.getMqttStatus()
        Object.assign(mqttStatus, status)
      } catch (error) {
        console.error('Error getting MQTT status:', error)
        addMessage('Error getting MQTT status')
      }
    }

    const testMqttPublish = async () => {
      try {
        const testData = {
          chipId: 'TEST' + Math.random().toString(16).substr(2, 8).toUpperCase(),
          counter: Math.floor(Math.random() * 10) + 1,
          sequenceNumber: Math.floor(Math.random() * 100) + 1,
          rawData: 'Manual test from UI'
        }

        const result = await electronAPI.testMqttPublish(testData)
        if (result.success) {
          addMessage(`Test message published: ${testData.chipId}`)
          console.log('Test MQTT message sent:', result.message)
        } else {
          addMessage(`Test publish failed: ${result.error}`)
        }
      } catch (error) {
        console.error('Error testing MQTT publish:', error)
        addMessage('MQTT test error')
      }
    }

    const updateMqttConfig = async () => {
      try {
        const config = await electronAPI.getMqttConfig()
        Object.assign(mqttConfig, config)
        console.log('MQTT Config updated:', mqttConfig)
      } catch (error) {
        console.error('Error getting MQTT config:', error)
      }
    }

    // Watchers
    watch(chipsList, checkTargetReached, { deep: true })
    watch(targetCount, checkTargetReached)

    // Lifecycle
    onMounted(async () => {
      // Initialize
      updateGatewayStatus()
      updateMqttStatus()
      updateMqttConfig()
      configureGateway()

      // Update status every 5 seconds
      setInterval(() => {
        updateGatewayStatus()
        updateMqttStatus()
      }, 5000)

      // Setup Electron API listeners
      if (electronAPI.onMqttStatus) {
        electronAPI.onMqttStatus((status) => {
          Object.assign(mqttStatus, status)
          if (status.error) {
            addMessage(`MQTT Error: ${status.error}`)
          }
        })
      }

      if (electronAPI.onMqttMessage) {
        electronAPI.onMqttMessage((data) => {
          console.log('MQTT Message received:', data)
          addMessage(`MQTT: ${data.topic}`)
        })
      }

      if (electronAPI.onSerialData) {
        electronAPI.onSerialData((chip) => {
          const foundChipIndex = chipsList.value.findIndex(c => c.id === chip.id)
          if (foundChipIndex === -1) {
            chipsList.value.push(chip)
          } else {
            chipsList.value[foundChipIndex].counter = chip.counter
          }
        })
      }
    })

    return {
      title,
      messages,
      sequence,
      chipsList,
      commandText,
      serialPort,
      lengthReached,
      targetCount,
      config,
      gatewayStatus,
      mqttConfig,
      mqttStatus,
      addMessage,
      clearMessages,
      playNotificationSound,
      checkTargetReached,
      save,
      clear,
      showDialog,
      configureGateway,
      toggleGateway,
      resetGateway,
      updateGatewayStatus,
      connectSerial,
      disconnectSerial,
      toggleMqttConnection,
      updateMqttStatus,
      testMqttPublish,
      updateMqttConfig
    }
  }
}
</script>

<style scoped>
/* Component-specific styles will be imported from global CSS */
</style>
