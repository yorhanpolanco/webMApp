const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const path = require('path');
const JobQueue = require('./JobQueue.js');
const fs = require('fs');

let mainWindow;
let jobQueue;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 800,
    height: 850,
    minWidth: 550,
    minHeight: 700,
    resizable: true,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
    },
    titleBarStyle: 'hidden',
    titleBarOverlay: {
      color: '#ffffff',
      symbolColor: '#1a1a1a',
      height: 32
    }
  });

  mainWindow.loadFile(path.join(__dirname, 'index.html'));

  // Initialize JobQueue and pass the update callback
  jobQueue = new JobQueue((job) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('job:update', job);
    }
  });
}

app.whenReady().then(() => {
  createWindow();

  app.on('activate', function () {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', function () {
  if (process.platform !== 'darwin') app.quit();
});

// IPC handlers
ipcMain.handle('dialog:openFiles', async () => {
  const { canceled, filePaths } = await dialog.showOpenDialog({
    title: 'Seleccionar Videos MP4',
    properties: ['openFile', 'multiSelections'],
    filters: [{ name: 'Videos MP4', extensions: ['mp4'] }]
  });
  
  if (canceled || filePaths.length === 0) return [];
  
  const filesDetails = [];
  for (const filePath of filePaths) {
    try {
      const stats = fs.statSync(filePath);
      
      // Test write permissions in directory
      const dir = path.dirname(filePath);
      const testFile = path.join(dir, `.test-write-${Date.now()}`);
      fs.writeFileSync(testFile, 'test');
      fs.unlinkSync(testFile);

      filesDetails.push({
        path: filePath,
        name: path.basename(filePath),
        size: stats.size,
        ext: path.extname(filePath).toUpperCase()
      });
    } catch (error) {
      console.error('Error procesando archivo:', filePath, error.message);
    }
  }
  
  return filesDetails;
});

ipcMain.on('app:addJobs', (event, filesDetails) => {
  for (const file of filesDetails) {
    jobQueue.addJob(file);
  }
});

ipcMain.on('app:cancelJob', (event, jobId) => {
  jobQueue.cancelJob(jobId);
});

ipcMain.handle('app:openFolder', async (event, folderPath) => {
  await shell.showItemInFolder(folderPath);
});
