const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const { listPorts, openPort, closePort, sendData, onData, onStatus } = require('./src/serial');

let mainWindow;

// === IPC Handlers ===
ipcMain.handle('serial:list', async () => await listPorts());

ipcMain.handle('serial:open', async (_event, comPath, options) => {
  try {
    onData((data) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('serial:data', data);
      }
    });
    onStatus((status) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('serial:status', status);
      }
    });
    return await openPort(comPath, options);
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('serial:close', async () => await closePort());

ipcMain.handle('serial:send', async (_event, data) => {
  try {
    return await sendData(data);
  } catch (err) {
    return { success: false, error: err.message };
  }
});

// === Window ===
function createWindow() {
  mainWindow = new BrowserWindow({
    width: 960,
    height: 700,
    minWidth: 800,
    minHeight: 550,
    resizable: true,
    title: '程控电阻卡调试助手',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });
  mainWindow.loadFile('renderer/index.html');
}

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  app.quit();
});
