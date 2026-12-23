'use strict';
// Proxy ("VPN") helpers. Opera's browser VPN is a proxy for the browser's traffic, and so is this one: every tab and sidebar app
// goes through the chosen proxy server. (Sodium cannot provide servers itself; you add your own, or use a local tool such as Tor.)
const SCHEMES = { 'socks5': 'socks5', 'socks5h': 'socks5', 'socks4': 'socks4', 'http': 'http', 'https': 'https' };
const PRESETS = [
  { id: 'preset-tor', name: 'Tor (local, 127.0.0.1:9050)', url: 'socks5://127.0.0.1:9050', builtin: true },
  { id: 'preset-warp', name: 'Cloudflare WARP proxy mode (local, 127.0.0.1:40000)', url: 'socks5://127.0.0.1:40000', builtin: true }
];
// "socks5://user:pass@host:1080" -> { ok, rules: "socks5://host:1080", scheme, host, port, user, pass } (credentials are kept apart: Chromium asks for them separately)
function parseProxy(input) {
  let s = String(input || '').trim();
  if (!s) return { ok: false, error: 'Enter a proxy address like socks5://host:1080' };
  if (!/^[a-z0-9]+:\/\//i.test(s)) s = 'http://' + s;
  let u;
  try { u = new URL(s); } catch { return { ok: false, error: 'That is not a valid proxy address.' }; }
  const scheme = SCHEMES[u.protocol.replace(':', '').toLowerCase()];
  if (!scheme) return { ok: false, error: 'Use socks5://, socks4://, http:// or https://' };
  if (!u.hostname || !/^[a-z0-9.\-_\[\]:]+$/i.test(u.hostname)) return { ok: false, error: 'That host name is not valid.' };
  const port = Number(u.port || (scheme === 'http' ? 80 : scheme === 'https' ? 443 : 1080));
  if (!(port >= 1 && port <= 65535)) return { ok: false, error: 'The port must be between 1 and 65535.' };
  const hostPart = u.hostname.includes(':') && !u.hostname.startsWith('[') ? `[${u.hostname}]` : u.hostname;
  return { ok: true, scheme, host: u.hostname, port, rules: `${scheme}://${hostPart}:${port}`, user: decodeURIComponent(u.username || ''), pass: decodeURIComponent(u.password || '') };
}
// what session.setProxy() needs; local addresses never go through the proxy
function proxyConfig(url) {
  const p = parseProxy(url);
  if (!p.ok) return null;
  return { mode: 'fixed_servers', proxyRules: p.rules, proxyBypassRules: '<local>,localhost,127.0.0.1,[::1]' };
}
module.exports = { PRESETS, parseProxy, proxyConfig };
