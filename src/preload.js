const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  openFiles: () => ipcRenderer.invoke('dialog:openFiles'),
  addJobs: (filesDetails) => ipcRenderer.send('app:addJobs', filesDetails),
  cancelJob: (jobId) => ipcRenderer.send('app:cancelJob', jobId),
  onJobUpdate: (callback) => ipcRenderer.on('job:update', (_event, job) => callback(job)),
  openFolder: (filePath) => ipcRenderer.invoke('app:openFolder', filePath)
});
