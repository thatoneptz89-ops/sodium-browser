'use strict';
// Reading cookies from other browsers, so a site you are already signed in to there (Google, for example) works here too.
//   - Chrome, Edge, Brave, Chromium (macOS, Linux): cookies are encrypted with a key kept in the system keychain
//     (macOS: you are asked to allow it once; Linux: the keyring, or Chrome's fixed fallback key). Not possible on Windows:
//     Chrome there protects cookies so that only Chrome itself can open them (use "from a file" below instead).
//   - Safari (macOS): a plain binary file; macOS requires "Full Disk Access" for apps that read it.
//   - Firefox (all systems): a plain SQLite file.
//   - A cookie file: Netscape cookies.txt, or the JSON exported by cookie extensions (Cookie-Editor, EditThisCookie).
// Nothing here talks to the network, and nothing is written outside the cookie store the caller passes in.
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { execFile } = require('child_process');

const GOOGLE_HOSTS = /(^|\.)(google\.[a-z.]{2,6}|youtube\.com|youtube-nocookie\.com|googleusercontent\.com|googleapis\.com|gstatic\.com|withgoogle\.com|ytimg\.com|blogger\.com|googlevideo\.com)$/i;
const matchesScope = (host, scope, domains) => {
  const h = String(host || '').replace(/^\./, '').toLowerCase();
  if (!h) return false;
  if (scope === 'all') return true;
  if (scope === 'custom') return (domains || []).some((d) => h === d || h.endsWith('.' + d));
  return GOOGLE_HOSTS.test(h);
};

// ---------- which browsers are installed ----------
const CHROMIUM = [
  { id: 'chrome', name: 'Google Chrome', mac: 'Google/Chrome', linux: 'google-chrome', win: 'Google/Chrome/User Data', keychain: ['Chrome Safe Storage', 'Chrome'] },
  { id: 'edge', name: 'Microsoft Edge', mac: 'Microsoft Edge', linux: 'microsoft-edge', win: 'Microsoft/Edge/User Data', keychain: ['Microsoft Edge Safe Storage', 'Microsoft Edge'] },
  { id: 'brave', name: 'Brave', mac: 'BraveSoftware/Brave-Browser', linux: 'BraveSoftware/Brave-Browser', win: 'BraveSoftware/Brave-Browser/User Data', keychain: ['Brave Safe Storage', 'Brave'] },
  { id: 'chromium', name: 'Chromium', mac: 'Chromium', linux: 'chromium', win: 'Chromium/User Data', keychain: ['Chromium Safe Storage', 'Chromium'] },
  { id: 'vivaldi', name: 'Vivaldi', mac: 'Vivaldi', linux: 'vivaldi', win: 'Vivaldi/User Data', keychain: ['Vivaldi Safe Storage', 'Vivaldi'] }
];
// env: { platform, home, appData (Windows %LOCALAPPDATA%), exists(path), readdir(path) } so tests can run anywhere
function detectBrowsers(env = {}) {
  const platform = env.platform || process.platform, home = env.home || os.homedir();
  const exists = env.exists || fs.existsSync, readdir = env.readdir || ((p) => fs.readdirSync(p));
  const out = [];
  const support = (root) => (platform === 'darwin' ? path.join(home, 'Library', 'Application Support', root) : platform === 'win32' ? path.join(env.appData || process.env.LOCALAPPDATA || path.join(home, 'AppData', 'Local'), root) : path.join(env.config || path.join(home, '.config'), root));
  for (const b of CHROMIUM) {
    const root = support(platform === 'darwin' ? b.mac : platform === 'win32' ? b.win : b.linux);
    if (!exists(root)) continue;
    const profiles = [];
    let names = []; try { names = readdir(root); } catch {}
    for (const n of names) {
      if (!(n === 'Default' || /^Profile \d+$/.test(n))) continue;
      for (const sub of ['Network/Cookies', 'Cookies']) { const f = path.join(root, n, sub); if (exists(f)) { profiles.push({ id: n, name: n === 'Default' ? 'Default profile' : n, file: f }); break; } }
    }
    if (profiles.length) out.push({ id: b.id, kind: 'chromium', name: b.name, profiles, keychain: b.keychain, supported: platform !== 'win32', why: platform === 'win32' ? 'Chrome-based browsers on Windows lock their cookies so only they can read them. Export them with a cookie extension and use "From a file".' : '' });
  }
  if (platform === 'darwin') {
    for (const f of [path.join(home, 'Library', 'Containers', 'com.apple.Safari', 'Data', 'Library', 'Cookies', 'Cookies.binarycookies'), path.join(home, 'Library', 'Cookies', 'Cookies.binarycookies')]) {
      if (exists(f)) { out.push({ id: 'safari', kind: 'safari', name: 'Safari', profiles: [{ id: 'main', name: 'Safari', file: f }], supported: true, why: '' }); break; }
    }
  }
  const ffRoot = platform === 'darwin' ? path.join(home, 'Library', 'Application Support', 'Firefox', 'Profiles') : platform === 'win32' ? path.join(env.roaming || process.env.APPDATA || path.join(home, 'AppData', 'Roaming'), 'Mozilla', 'Firefox', 'Profiles') : path.join(home, '.mozilla', 'firefox');
  if (exists(ffRoot)) {
    const profiles = [];
    let names = []; try { names = readdir(ffRoot); } catch {}
    for (const n of names) { const f = path.join(ffRoot, n, 'cookies.sqlite'); if (exists(f)) profiles.push({ id: n, name: n.replace(/^[a-z0-9]{8}\./i, ''), file: f }); }
    if (profiles.length) out.push({ id: 'firefox', kind: 'firefox', name: 'Firefox', profiles, supported: true, why: '' });
  }
  return out;
}

// ---------- reading a SQLite file (node:sqlite, or the sqlite3 program as a fallback) ----------
function copyDb(file, tmpDir) {            // the browser may be open and holding the file: work on a copy (with its journal)
  const dir = fs.mkdtempSync(path.join(tmpDir || os.tmpdir(), 'gx-cookies-'));
  const dest = path.join(dir, 'db.sqlite');
  fs.copyFileSync(file, dest);
  for (const ext of ['-wal', '-shm']) { try { fs.copyFileSync(file + ext, dest + ext); } catch {} }
  return { dest, cleanup: () => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch {} } };
}
function queryRows(file, sql) {
  return new Promise((resolve, reject) => {
    let sqlite = null;
    try { sqlite = require('node:sqlite'); } catch {}
    if (sqlite && sqlite.DatabaseSync) {
      try { const db = new sqlite.DatabaseSync(file, { readOnly: true }); try { resolve(db.prepare(sql).all()); } finally { db.close(); } return; } catch (e) { /* fall through to the program */ }
    }
    execFile('sqlite3', ['-json', '-readonly', file, sql], { maxBuffer: 256 * 1024 * 1024 }, (err, stdout) => {
      if (err) return reject(new Error('Could not read the cookie database (this needs the sqlite3 program or a newer Sodium): ' + err.message));
      try { resolve(stdout.trim() ? JSON.parse(stdout) : []); } catch (e) { reject(e); }
    });
  });
}

// ---------- Chromium family ----------
function deriveKey(password, platform) {
  return crypto.pbkdf2Sync(String(password), 'saltysalt', platform === 'darwin' ? 1003 : 1, 16, 'sha1');
}
// value: Buffer (the encrypted_value column). Returns the cookie text, or null when it cannot be opened.
function decryptChromiumValue(value, key, host) {
  if (!value || !value.length) return '';
  const prefix = value.subarray(0, 3).toString('latin1');
  if (prefix !== 'v10' && prefix !== 'v11') return null;       // v20 = Windows app-bound encryption
  try {
    const d = crypto.createDecipheriv('aes-128-cbc', key, Buffer.alloc(16, 0x20));
    let plain = Buffer.concat([d.update(value.subarray(3)), d.final()]);
    // newer Chrome puts SHA-256 of the cookie's host in front of the value
    const h = crypto.createHash('sha256').update(String(host)).digest();
    if (plain.length >= 32 && plain.subarray(0, 32).equals(h)) plain = plain.subarray(32);
    const text = plain.toString('utf8');
    // with a wrong key, decryption can occasionally pass its padding check and give nonsense: real cookie values are clean text
    if (/[\u0000-\u0008\u000a-\u001f\u007f\ufffd]/.test(text)) return null;
    return text;
  } catch { return null; }
}
const SAMESITE = { '-1': 'unspecified', 0: 'no_restriction', 1: 'lax', 2: 'strict' };
function keychainPassword(browser, platform, run = execFile) {     // macOS asks the user to allow this once
  return new Promise((resolve) => {
    if (platform === 'darwin') {
      run('security', ['find-generic-password', '-w', '-s', browser.keychain[0], '-a', browser.keychain[1]], (err, out) => resolve(err ? null : String(out).trim()));
    } else if (platform === 'linux') {
      const app = browser.id === 'chrome' ? 'chrome' : browser.id;
      run('secret-tool', ['lookup', 'application', app], (err, out) => resolve(err || !String(out).trim() ? 'peanuts' : String(out).trim()));   // 'peanuts' = Chrome's built-in key when no keyring is used
    } else resolve(null);
  });
}
async function readChromium(browser, profile, opts = {}) {
  const platform = opts.platform || process.platform;
  const password = await (opts.password !== undefined ? opts.password : keychainPassword(browser, platform));
  if (!password) throw new Error('The system keychain did not give Sodium the key. Allow access when macOS asks, then try again.');
  const key = deriveKey(password, platform);
  const copy = copyDb(profile.file, opts.tmpDir);
  try {
    const rows = await queryRows(copy.dest, "SELECT host_key, name, value, hex(encrypted_value) AS enc, path, CASE WHEN expires_utc = 0 THEN 0 ELSE expires_utc / 1000000 - 11644473600 END AS exp, is_secure, is_httponly, samesite FROM cookies");
    const out = []; let undecryptable = 0;
    for (const r of rows) {
      if (!opts.filter(r.host_key)) continue;
      let value = r.value;
      if ((!value || value === '') && r.enc) { value = decryptChromiumValue(Buffer.from(r.enc, 'hex'), key, r.host_key); if (value === null) { undecryptable++; continue; } }
      out.push({ host: r.host_key, name: r.name, value, path: r.path || '/', secure: !!r.is_secure, httpOnly: !!r.is_httponly, sameSite: SAMESITE[r.samesite] || 'unspecified', expires: Math.max(0, Number(r.exp) || 0) });   // converted inside SQL: the raw value (microseconds since 1601) is too big for a JavaScript number
    }
    return { cookies: out, undecryptable };
  } finally { copy.cleanup(); }
}

// ---------- Firefox ----------
async function readFirefox(profile, opts = {}) {
  const copy = copyDb(profile.file, opts.tmpDir);
  try {
    const rows = await queryRows(copy.dest, 'SELECT host, name, value, path, expiry, isSecure, isHttpOnly, sameSite FROM moz_cookies');
    const SS = { 0: 'no_restriction', 1: 'lax', 2: 'strict' };
    const out = [];
    for (const r of rows) {
      if (!opts.filter(r.host)) continue;
      const e = Number(r.expiry) || 0;
      out.push({ host: r.host, name: r.name, value: r.value, path: r.path || '/', secure: !!r.isSecure, httpOnly: !!r.isHttpOnly, sameSite: SS[r.sameSite] || 'unspecified', expires: e > 1e12 ? Math.floor(e / 1000) : e });
    }
    return { cookies: out, undecryptable: 0 };
  } finally { copy.cleanup(); }
}

// ---------- Safari: Cookies.binarycookies ----------
function parseBinaryCookies(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 8 || buf.toString('latin1', 0, 4) !== 'cook') throw new Error('This is not a Safari cookie file.');
  const pages = buf.readUInt32BE(4), sizes = [];
  let off = 8;
  for (let i = 0; i < pages; i++) { sizes.push(buf.readUInt32BE(off)); off += 4; }
  const out = [];
  for (const size of sizes) {
    const page = buf.subarray(off, off + size); off += size;
    if (page.length < 8 || page.readUInt32BE(0) !== 0x00000100) continue;
    const n = page.readUInt32LE(4);
    for (let i = 0; i < n; i++) {
      const o = page.readUInt32LE(8 + i * 4);
      if (o + 48 > page.length) continue;
      const flags = page.readUInt32LE(o + 8);
      const str = (rel) => { let s = o + rel, e = s; while (e < page.length && page[e] !== 0) e++; return page.toString('utf8', s, e); };
      const expiry = page.readDoubleLE(o + 40);
      out.push({ host: str(page.readUInt32LE(o + 16)), name: str(page.readUInt32LE(o + 20)), path: str(page.readUInt32LE(o + 24)) || '/', value: str(page.readUInt32LE(o + 28)), secure: !!(flags & 1), httpOnly: !!(flags & 4), sameSite: 'unspecified', expires: expiry > 0 ? Math.floor(expiry + 978307200) : 0 });
    }
  }
  return out;
}
async function readSafari(profile, opts = {}) {
  let buf;
  try { buf = fs.readFileSync(profile.file); }
  catch (e) { if (e.code === 'EPERM' || e.code === 'EACCES') throw Object.assign(new Error('macOS did not allow Sodium to read Safari\'s cookies. Give Sodium "Full Disk Access" in System Settings > Privacy & Security, restart it, and try again.'), { needFullDiskAccess: true }); throw e; }
  return { cookies: parseBinaryCookies(buf).filter((c) => opts.filter(c.host)), undecryptable: 0 };
}

// ---------- cookie files ----------
function parseCookieFile(text) {
  const t = String(text || '').trim();
  const out = [];
  if (t.startsWith('[') || t.startsWith('{')) {                  // JSON from Cookie-Editor / EditThisCookie / similar
    let arr; try { arr = JSON.parse(t); } catch { throw new Error('That file is not valid JSON.'); }
    if (!Array.isArray(arr)) arr = arr.cookies || [];
    const SS = { no_restriction: 'no_restriction', none: 'no_restriction', lax: 'lax', strict: 'strict', unspecified: 'unspecified' };
    for (const c of arr) {
      if (!c || !c.name || !(c.domain || c.host)) continue;
      const exp = c.expirationDate != null ? c.expirationDate : c.expires != null ? c.expires : 0;
      out.push({ host: String(c.domain || c.host), name: String(c.name), value: String(c.value == null ? '' : c.value), path: c.path || '/', secure: !!c.secure, httpOnly: !!c.httpOnly, sameSite: SS[String(c.sameSite || 'unspecified').toLowerCase()] || 'unspecified', expires: c.session ? 0 : Math.floor(Number(exp) || 0) });
    }
    return out;
  }
  for (let line of t.split(/\r?\n/)) {                           // Netscape format: domain, subdomains, path, secure, expires, name, value
    let httpOnly = false;
    if (line.startsWith('#HttpOnly_')) { httpOnly = true; line = line.slice(10); }
    else if (!line.trim() || line.startsWith('#')) continue;
    const f = line.split('\t');
    if (f.length < 7) continue;
    out.push({ host: f[0], name: f[5], value: f.slice(6).join('\t'), path: f[2] || '/', secure: f[3].toUpperCase() === 'TRUE', httpOnly, sameSite: 'unspecified', expires: Number(f[4]) || 0 });
  }
  return out;
}

// ---------- into Electron's cookie jar ----------
// returns the argument for session.cookies.set(), or null when the cookie is expired or cannot be valid
function toElectronCookie(c, now = Date.now() / 1000) {
  const host = String(c.host || '').trim();
  if (!host || !c.name) return null;
  if (c.expires && c.expires <= now) return null;
  const bare = host.replace(/^\./, '');
  const secure = !!c.secure || /^__(Host|Secure)-/.test(c.name);
  if (!/^[a-z0-9.\-_]+$/i.test(bare) && !/^\[[0-9a-f:]+\]$/i.test(bare)) return null;
  const d = { url: `${secure ? 'https' : 'http'}://${bare}${c.path && c.path.startsWith('/') ? c.path : '/'}`, name: c.name, value: String(c.value == null ? '' : c.value), path: c.path && c.path.startsWith('/') ? c.path : '/', secure, httpOnly: !!c.httpOnly };
  if (host.startsWith('.') && !c.name.startsWith('__Host-')) d.domain = host;          // a leading dot means "this site and its subdomains"
  if (c.expires) d.expirationDate = c.expires;
  d.sameSite = secure || c.sameSite !== 'no_restriction' ? (c.sameSite || 'unspecified') : 'unspecified';   // SameSite=None is only valid on secure cookies
  return d;
}
async function setAll(cookieJar, cookies) {
  let imported = 0, failed = 0;
  const domains = new Map();
  for (const c of cookies) {
    const d = toElectronCookie(c);
    if (!d) { failed++; continue; }
    try { await cookieJar.set(d); imported++; const k = String(c.host).replace(/^\./, ''); domains.set(k, (domains.get(k) || 0) + 1); } catch { failed++; }
  }
  return { imported, failed, domains: [...domains.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([h]) => h) };
}

// one entry point: browser (from detectBrowsers), profile id, scope ('google' | 'all' | 'custom'), domains
async function readFrom(browser, profileId, scope, domains, opts = {}) {
  const profile = browser.profiles.find((p) => p.id === profileId) || browser.profiles[0];
  const o = { ...opts, filter: (h) => matchesScope(h, scope, domains) };
  if (browser.kind === 'safari') return readSafari(profile, o);
  if (browser.kind === 'firefox') return readFirefox(profile, o);
  return readChromium(browser, profile, o);
}

module.exports = { GOOGLE_HOSTS, matchesScope, detectBrowsers, queryRows, deriveKey, decryptChromiumValue, parseBinaryCookies, parseCookieFile, toElectronCookie, setAll, readFrom, readChromium, readFirefox, readSafari, keychainPassword };
