const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');
const fs = require('fs');

let mainWindow;

function createWindow() {
    mainWindow = new BrowserWindow({
        width: 1000,
        height: 700,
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
                        if (chipIdsSiqAray.length > 1) {
                            chipIds[chipId].counter = chipIds[chipId].counter + 1;
                            chipIds[chipId].isNextSequential = isNextSequential(chipIdsSiqAray[chipIdsSiqAray.length - 1], chipIdsSiqAray[chipIdsSiqAray.length - 2])
                        }
                        console.log(chipIds[chipId].isNextSequential)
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