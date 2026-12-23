'use strict';
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('gxb', { close: () => ipcRenderer.send('extbar:close') });
