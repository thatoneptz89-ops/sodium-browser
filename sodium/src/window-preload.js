'use strict';
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('mw', {
  cmd: (name, arg) => ipcRenderer.send('mw:cmd', name, arg),
  onState: (cb) => ipcRenderer.on('mw:state', (_e, s) => cb(s)),
  onFocus: (cb) => ipcRenderer.on('mw:focus', cb)
});
