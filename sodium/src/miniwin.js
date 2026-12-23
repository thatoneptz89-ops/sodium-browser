'use strict';
// Extra windows (Ctrl/Cmd+N): tabs, address bar, back / forward / reload and zoom. They share the main window's logins, ad
// blocker and VPN (same session). Sidebar, workspaces, extensions and session restore stay in the main window.
const { BrowserWindow, WebContentsView, Menu, clipboard, ipcMain } = require('electron');
const path = require('path');
const BAR = 76;                     // height of the tab strip + toolbar in renderer/window.html
const windows = new Map();          // toolbar webContents id -> window state
let deps;

const owns = (wc) => [...windows.values()].some((w) => w.tabs.some((v) => v.webContents === wc));

function create(url) {
  const win = new BrowserWindow({ width: 1100, height: 760, minWidth: 520, minHeight: 360, backgroundColor: '#080c16', title: 'Sodium',
    webPreferences: { preload: path.join(__dirname, 'window-preload.js'), contextIsolation: true, sandbox: true } });
  win.setMenuBarVisibility(false);
  const bar = win.webContents, id = bar.id;
  const w = { win, tabs: [], active: null };
  windows.set(id, w);

  const push = () => {
    if (win.isDestroyed() || !w.active) return;
    const wc = w.active.webContents;
    bar.send('mw:state', {
      url: deps.displayUrl(wc.getURL()), canBack: wc.navigationHistory.canGoBack(), canFwd: wc.navigationHistory.canGoForward(),
      tabs: w.tabs.map((v) => ({ id: v.webContents.id, title: deps.displayUrl(v.webContents.getURL()) ? v.webContents.getTitle() : 'New Tab', active: v === w.active }))
    });
  };
  const layout = () => {
    if (!w.active) return;
    const [width, height] = win.getContentSize();
    w.active.setBounds({ x: 0, y: BAR, width, height: Math.max(0, height - BAR) });
  };
  const focusBar = () => { bar.focus(); bar.send('mw:focus'); };
  const show = (view) => {
    w.tabs.forEach((v) => v.setVisible(v === view));
    w.active = view; layout(); push();
  };
  const close = (view = w.active) => {
    const i = w.tabs.indexOf(view);
    if (i < 0) return;
    if (w.tabs.length === 1) return win.close();
    w.tabs.splice(i, 1);
    win.contentView.removeChildView(view);
    view.webContents.close();
    if (w.active === view) show(w.tabs[Math.min(i, w.tabs.length - 1)]); else push();
  };
  const add = (target) => {
    const view = new WebContentsView({ webPreferences: { preload: deps.preload, sandbox: true, contextIsolation: true, partition: 'persist:main' } });
    const wc = view.webContents;
    w.tabs.push(view);
    win.contentView.addChildView(view);
    for (const ev of ['did-navigate', 'did-navigate-in-page', 'page-title-updated', 'did-stop-loading']) wc.on(ev, push);
    wc.on('before-input-event', keys);
    wc.on('zoom-changed', (_e, dir) => wc.setZoomLevel(wc.getZoomLevel() + (dir === 'in' ? 0.5 : -0.5)));
    wc.setWindowOpenHandler(({ url: u, disposition }) => {
      if (disposition === 'new-window') return { action: 'allow' };      // sign-in popups keep their link to the page
      if (/^https?:/i.test(u)) add(u);
      return { action: 'deny' };
    });
    wc.on('context-menu', (_e, p) => Menu.buildFromTemplate([
      ...(/^https?:/i.test(p.linkURL) ? [{ label: 'Open link in new tab', click: () => add(p.linkURL) }, { label: 'Copy link', click: () => clipboard.writeText(p.linkURL) }, { type: 'separator' }] : []),
      { role: 'cut', enabled: p.editFlags.canCut }, { role: 'copy', enabled: p.editFlags.canCopy }, { role: 'paste', enabled: p.editFlags.canPaste },
      { type: 'separator' }, { label: 'Reload', click: () => wc.reload() }
    ]).popup({ window: win }));
    wc.loadURL(target || deps.newTabUrl).catch(() => {});
    show(view);
    if (!target) focusBar();
  };
  // preventDefault also stops the app menu's shortcuts, which would otherwise act on the main window
  function keys(e, k) {
    if (k.type !== 'keyDown' || !w.active) return;
    const wc = w.active.webContents, mod = process.platform === 'darwin' ? k.meta : k.control, key = k.key.toLowerCase();
    const h = wc.navigationHistory;
    let run = null;
    if (mod && !k.alt) run = ({
      t: () => add(), w: () => close(), n: () => create(), l: focusBar, r: () => wc.reload(),
      '=': () => wc.setZoomLevel(wc.getZoomLevel() + 0.5), '+': () => wc.setZoomLevel(wc.getZoomLevel() + 0.5),
      '-': () => wc.setZoomLevel(wc.getZoomLevel() - 0.5), 0: () => wc.setZoomLevel(0),
      tab: () => show(w.tabs[(w.tabs.indexOf(w.active) + (k.shift ? w.tabs.length - 1 : 1)) % w.tabs.length])
    })[key];
    else if (key === 'f5') run = () => wc.reload();
    else if (k.alt && key === 'arrowleft') run = () => h.canGoBack() && h.goBack();
    else if (k.alt && key === 'arrowright') run = () => h.canGoForward() && h.goForward();
    if (run) { e.preventDefault(); run(); }
  }

  w.command = (name, arg) => {
    const wc = w.active && w.active.webContents;
    if (!wc) return;
    const view = w.tabs.find((v) => v.webContents.id === arg);
    const h = wc.navigationHistory;
    if (name === 'go' && String(arg).trim()) { wc.loadURL(deps.normalize(arg)).catch(() => {}); wc.focus(); }
    else if (name === 'back' && h.canGoBack()) h.goBack();
    else if (name === 'forward' && h.canGoForward()) h.goForward();
    else if (name === 'reload') wc.reload();
    else if (name === 'new') add();
    else if (name === 'show' && view) show(view);
    else if (name === 'close' && view) close(view);
  };
  bar.on('before-input-event', keys);
  win.on('resize', layout);
  win.on('closed', () => { for (const v of w.tabs) if (!v.webContents.isDestroyed()) v.webContents.close(); windows.delete(id); });
  bar.once('did-finish-load', () => add(url));
  win.loadFile(path.join(__dirname, '..', 'renderer', 'window.html'));
}

function init(d) {
  deps = d;
  ipcMain.on('mw:cmd', (e, name, arg) => windows.get(e.sender.id)?.command(name, arg));
}

module.exports = { init, create, owns };
