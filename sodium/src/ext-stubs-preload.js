'use strict';
// Runs in extension pages and extension background workers (never in normal web pages).
// Adds the chrome.* APIs Electron does not have, so extensions that use them work instead of crashing with
// "Cannot read properties of undefined (reading 'query')": chrome.tabGroups, chrome.tabs.group/ungroup,
// chrome.downloads and chrome.sidePanel. The real work happens in the main process (src/main.js, 'gx:ext').
//
// IMPORTANT (fixed in 0.3.0): electron-chrome-extensions ends its own preload with Object.freeze(chrome), so nothing can be
// ADDED to `chrome` after it has run. This file is therefore registered twice (see setupExtensionApis in main.js):
//   1. before electron-chrome-extensions: `chrome` is still open, so the missing namespaces are added here
//      (and tabs.group/ungroup are put on the tabs object, which electron-chrome-extensions copies);
//   2. after it: chrome.tabs is now the final object, so chrome.tabs.query gets the groupId filter and sleeping tabs.
// Both runs do the same idempotent work; whatever is already there is left alone.
const { contextBridge, ipcRenderer } = require('electron');

function installGx(call) {
  const c = globalThis.chrome;
  if (!c || globalThis.location?.protocol !== 'chrome-extension:') return;   // not a website's own service worker
  const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
  const ev = () => ({ addListener() {}, removeListener() {}, hasListener() { return false; }, hasListeners() { return false; } });
  const clean = (err) => String((err && err.message) || err).replace(/^Error invoking remote method '[^']+': (Error: )?/, '');
  // add a property, whatever state `chrome` is in (frozen objects refuse, and that must never throw)
  const put = (obj, name, value) => {
    if (!obj || obj[name]) return false;
    try { obj[name] = value; } catch (e) { /* frozen or locked */ }
    if (obj[name]) return true;
    try { Object.defineProperty(obj, name, { value, enumerable: true, configurable: true, writable: true }); } catch (e) { /* frozen or locked */ }
    return !!obj[name];
  };
  // chrome APIs take a callback or return a promise: do both
  const settle = (promise, args) => {
    const cb = args.find((a) => typeof a === 'function');
    if (!cb) return promise.catch((err) => { throw new Error(clean(err)); });
    promise.then((v) => { try { cb(v); } catch (e) {} }, (err) => {
      try { Object.defineProperty(c.runtime, 'lastError', { value: { message: clean(err) }, configurable: true }); } catch (e) {}
      try { cb(); } catch (e) {}
      try { Object.defineProperty(c.runtime, 'lastError', { value: undefined, configurable: true }); } catch (e) {}
    });
    return undefined;
  };
  const fn = (value) => function (...args) { return settle(Promise.resolve(value), args); };
  const obj = (v) => (v && typeof v === 'object' ? clone(v) : {});

  // chrome.sidePanel: Sodium has no side panel for extensions, so these do nothing
  put(c, 'sidePanel', { setOptions: fn(), getOptions: fn({}), setPanelBehavior: fn(), getPanelBehavior: fn({ openPanelOnActionClick: false }), open: fn(), onOpened: ev(), onClosed: ev() });

  // chrome.idle: enough for extensions not to crash (always "active"; lock-when-idle timers never fire)
  put(c, 'idle', { queryState: fn('active'), setDetectionInterval() {}, getAutoLockDelay: fn(0), onStateChanged: ev() });

  // chrome.tabGroups: backed by Sodium's own tab groups
  put(c, 'tabGroups', {
    TAB_GROUP_ID_NONE: -1,
    query: (...a) => settle(call('groups.query', obj(a[0])), a),
    get: (...a) => settle(call('groups.get', a[0]), a),
    update: (...a) => settle(call('groups.update', { id: a[0], props: obj(a[1]) }), a),
    move: (...a) => settle(call('groups.get', a[0]), a),
    onCreated: ev(), onUpdated: ev(), onMoved: ev(), onRemoved: ev()
  });

  // chrome.downloads: saves through Sodium's own downloads (so you still choose where it goes)
  const toDataUrl = (blob) => new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = () => rej(fr.error); fr.readAsDataURL(blob); });
  put(c, 'downloads', {
    download: (...a) => {
      const o = obj(a[0]);
      const go = (url) => call('downloads.download', { url, filename: o.filename });
      const p = typeof o.url === 'string' && o.url.startsWith('blob:') ? fetch(o.url).then((r) => r.blob()).then(toDataUrl).then(go) : go(o.url);
      return settle(p, a);
    },
    search: (...a) => settle(Promise.resolve([]), a),
    pause: fn(), resume: fn(), cancel: fn(), erase: fn([]), showDefaultFolder() {}, show() {}, open() {},
    onCreated: ev(), onChanged: ev(), onErased: ev(), onDeterminingFilename: ev()
  });

  // chrome.declarativeNetRequest: block/allow rules, run by Sodium's own rule engine (the ad blocker's). Redirect and header rules are not supported.
  put(c, 'declarativeNetRequest', {
    MAX_NUMBER_OF_DYNAMIC_RULES: 30000, MAX_NUMBER_OF_UNSAFE_DYNAMIC_RULES: 5000, MAX_NUMBER_OF_SESSION_RULES: 5000, GUARANTEED_MINIMUM_STATIC_RULES: 30000,
    MAX_NUMBER_OF_STATIC_RULESETS: 100, MAX_NUMBER_OF_ENABLED_STATIC_RULESETS: 50, MAX_NUMBER_OF_REGEX_RULES: 1000,
    RuleActionType: { BLOCK: 'block', REDIRECT: 'redirect', ALLOW: 'allow', UPGRADE_SCHEME: 'upgradeScheme', MODIFY_HEADERS: 'modifyHeaders', ALLOW_ALL_REQUESTS: 'allowAllRequests' },
    ResourceType: { MAIN_FRAME: 'main_frame', SUB_FRAME: 'sub_frame', STYLESHEET: 'stylesheet', SCRIPT: 'script', IMAGE: 'image', FONT: 'font', OBJECT: 'object', XMLHTTPREQUEST: 'xmlhttprequest', PING: 'ping', CSP_REPORT: 'csp_report', MEDIA: 'media', WEBSOCKET: 'websocket', OTHER: 'other' },
    DomainType: { FIRST_PARTY: 'firstParty', THIRD_PARTY: 'thirdParty' },
    getDynamicRules: (...a) => settle(call('dnr.getDynamicRules', {}), a),
    updateDynamicRules: (...a) => settle(call('dnr.updateDynamicRules', obj(a[0])), a),
    getEnabledRulesets: (...a) => settle(call('dnr.getEnabledRulesets', {}), a),
    updateEnabledRulesets: (...a) => settle(call('dnr.updateEnabledRulesets', obj(a[0])), a),
    getAvailableStaticRuleCount: (...a) => settle(call('dnr.getAvailableStaticRuleCount', {}), a),
    getMatchedRules: (...a) => settle(call('dnr.getMatchedRules', {}), a),
    getSessionRules: fn([]), updateSessionRules: fn(), getDisabledRuleIds: fn([]), updateStaticRules: fn(),
    isRegexSupported: (...a) => settle(Promise.resolve({ isSupported: true }), a),
    testMatchOutcome: fn({ matchedRules: [] }), setExtensionActionOptions: fn(),
    onRuleMatchedDebug: ev()
  });

  // chrome.tabs: electron-chrome-extensions builds the final object from whatever is here, so group/ungroup go in before it runs.
  // (Before it runs chrome.tabs may not exist yet: create a plain object for it to copy.)
  if (!c.tabs) put(c, 'tabs', {});
  const tabs = c.tabs;
  if (tabs) {
    put(tabs, 'group', (...a) => settle(call('tabs.group', obj(a[0])), a));
    put(tabs, 'captureVisibleTab', (...a) => settle(call('tabs.capture', obj(a.find((x) => x && typeof x === 'object'))), a));
    put(tabs, 'ungroup', (...a) => settle(call('tabs.ungroup', clone([].concat(a[0]))), a));
    // chrome.tabs.query: add the groupId filter, and include "sleeping" tabs (tabs Sodium has unloaded to save memory).
    // Only the final chrome.tabs.query is wrapped (the second run), never the placeholder that does not have one yet.
    if (typeof tabs.query === 'function' && !tabs.query.__gx) {
      const orig = tabs.query.bind(tabs);
      const query = (...a) => {
        const info = obj(a[0]);
        const base = Object.assign({}, info);
        delete base.groupId;
        const live = new Promise((resolve, reject) => {
          try { const r = orig(base, (res) => resolve(res || [])); if (r && typeof r.then === 'function') r.then(resolve, reject); } catch (e) { reject(e); }
        });
        const all = Promise.all([live, call('tabs.sleeping', info).catch(() => [])]).then(([now, asleep]) => {
          const list = (now || []).filter((t) => info.groupId === undefined || (t.groupId === undefined ? -1 : t.groupId) === info.groupId);
          return list.concat(asleep || []);
        });
        return settle(all, a);
      };
      query.__gx = true;
      try { tabs.query = query; } catch (e) {}
    }
  }

  // chrome.windows: electron-chrome-extensions hands back a cached window whose `tabs` list is stale or empty (and
  // windows.create returns the same cached window). Extensions that import tabs do windows.create(...).tabs[0].id and
  // crashed with "Cannot read properties of undefined (reading 'id')". The list is rebuilt from chrome.tabs.query.
  // Only done in the second run, when chrome.tabs.query is the final one.
  const wins = c.windows;
  if (wins && !wins.__gx && c.tabs && c.tabs.query && c.tabs.query.__gx) {
    const withTabs = async (w) => {
      if (!w || typeof w.id !== 'number' || w.id < 0) return w;
      let list = [];
      try { list = await c.tabs.query({ windowId: w.id }); } catch (e) {}
      return list && list.length ? Object.assign({}, w, { tabs: list }) : w;
    };
    // [method, index of the getInfo argument, always include tabs]
    for (const [name, infoAt, always] of [['create', -1, true], ['get', 1, false], ['getCurrent', 0, false], ['getLastFocused', 0, false], ['getAll', 0, false]]) {
      const orig = wins[name];
      if (typeof orig !== 'function') continue;
      const wrapped = (...a) => {
        const args = a.filter((x) => typeof x !== 'function');
        const populate = always || !!(infoAt >= 0 && args[infoAt] && args[infoAt].populate);
        const p = Promise.resolve(orig.apply(wins, args)).then((r) => (!populate || !r ? r : Array.isArray(r) ? Promise.all(r.map(withTabs)) : withTabs(r)));
        return settle(p, a);
      };
      try { wins[name] = wrapped; } catch (e) {}
    }
    try { wins.__gx = true; } catch (e) {}
  }
}

if (process.type === 'service-worker' || (typeof location !== 'undefined' && location.protocol === 'chrome-extension:')) {
  const call = (op, payload) => ipcRenderer.invoke('gx:ext', op, payload);
  const isolated = typeof process !== 'undefined' && process.contextIsolated !== false;   // service workers have no isolated world
  try {
    if (isolated && contextBridge && typeof contextBridge.executeInMainWorld === 'function') contextBridge.executeInMainWorld({ args: [call], func: installGx });
    else installGx(call);
  } catch (e) {
    try { installGx(call); } catch (e2) { /* older Electron: nothing is added */ }
  }
}
