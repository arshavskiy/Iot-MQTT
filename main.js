const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');

let mainWindow;

function createWindow() {
    mainWindow = new BrowserWindow({
        width: 800,
        height: 600,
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
        clearChipList();
        mainWindow.webContents.send('clear-all');
    });

});

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
});


const { SerialPort } = require('serialport');

let chipIds = {};
let chipIdsSiqAray = [];
let numberSiq = 1;

function isNextSequential(prevId, nextId) {
    const prev = parseInt(prevId, 16);
    const next = parseInt(nextId, 16);
    return next === prev + 1;
}

function startSerial() {
    const BAUD_RATE = 921600;

    SerialPort.list().then(ports => {
        const portInfo = ports.find(p => p.manufacturer?.includes('Silicon'));
        if (!portInfo) {
            console.log('❌ No Silicon Labs serial device found.');
            return;
        }

        const port = new SerialPort({ path: portInfo.path, baudRate: BAUD_RATE });
        let buffer = Buffer.alloc(0);

        port.on('data', chunk => {
            buffer = Buffer.concat([buffer, chunk]);
            let newlineIndex;

            while ((newlineIndex = buffer.indexOf('\n')) !== -1) {
                const line = buffer.subarray(0, newlineIndex).toString('utf8').trim();
                buffer = buffer.subarray(newlineIndex + 1);

                const match = line.match(/process_packet\("([A-Fa-f0-9]+)/);
                if (match) {
                    const chipId = match[1].slice(0, 12);
                    if (!chipIds[chipId]) {
                        chipIds[chipId] = { 'id': chipId, counter: 1, number: numberSiq++ }
                        console.log('📥 New chip ID:', chipIds[chipId]);
                        chipIdsSiqAray.push(chipId)
                        mainWindow.webContents.send('serial-data', chipIds[chipId]);
                    } else {
                        chipIds[chipId].counter = chipIds[chipId].counter + 1;
                        if (chipIdsSiqAray.length > 1) {
                            chipIds[chipId].isNextSequential = isNextSequential(chipIdsSiqAray[0], chipIdsSiqAray[1])
                        }
                        // console.table(chipIds)
                        console.log('📥 counter 1:', chipIds[chipId]);
                        console.log(Object.keys(chipIds))
                        mainWindow.webContents.send('serial-data', chipIds[chipId]);


                    }
                }
            }
        });

        port.on('error', err => {
            console.error('Serial Error:', err.message);
        });
    });
}

function clearChipList() {
    chipIds = [];
    console.log('🗑️ chipIds array cleared.');
}