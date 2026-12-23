'use strict';
// A small ad / tracker filter engine.
//  - reads Adblock Plus style lists (EasyList, EasyPrivacy, Peter Lowe's list, uBlock's own lists): the network rules and the
//    "hide this element" rules; rules this engine cannot honour (scriptlets, redirects, CSP rules...) are skipped, never half-applied
//  - reads chrome.declarativeNetRequest rules (block / allow), so extensions such as uBlock Origin Lite can work
//  - a request is blocked when a block rule matches and no exception (@@) rule does
// Matching is by index (host or word) so that a list with 100,000 rules still answers in a fraction of a millisecond.

const TYPE_OF = { mainFrame: 'document', subFrame: 'subdocument', stylesheet: 'stylesheet', script: 'script', image: 'image', font: 'font', object: 'object', xhr: 'xmlhttprequest', ping: 'ping', cspReport: 'other', media: 'media', webSocket: 'websocket', other: 'other' };
const TYPE_ALIAS = { xhr: 'xmlhttprequest', 'xml-http-request': 'xmlhttprequest', frame: 'subdocument', css: 'stylesheet', beacon: 'ping', 'object-subrequest': 'object' };
const KNOWN_TYPES = new Set(['script', 'image', 'stylesheet', 'xmlhttprequest', 'subdocument', 'media', 'font', 'websocket', 'ping', 'object', 'other', 'document']);
const DNR_TYPE = { main_frame: 'document', sub_frame: 'subdocument', stylesheet: 'stylesheet', script: 'script', image: 'image', font: 'font', object: 'object', xmlhttprequest: 'xmlhttprequest', ping: 'ping', csp_report: 'other', media: 'media', websocket: 'websocket', webtransport: 'other', webbundle: 'other', other: 'other' };
const SKIP_OPTIONS = /^(csp|redirect|redirect-rule|removeparam|queryprune|replace|permissions|header|badfilter|popup|inline-script|inline-font|generichide|elemhide|specifichide|genericblock|empty|mp4|rewrite|cname|denyallow|uritransform|urltransform|to|from|method|all)\b/i;
const TWO_PART_TLDS = new Set(['co.uk', 'org.uk', 'ac.uk', 'gov.uk', 'com.au', 'net.au', 'org.au', 'co.jp', 'co.nz', 'com.br', 'com.cn', 'co.in', 'co.za', 'com.mx', 'com.tr', 'com.sg', 'com.hk']);

// "ads.example.co.uk" -> "example.co.uk" (a good-enough site for the first/third-party check)
function siteOf(host) {
  const p = String(host || '').toLowerCase().split('.');
  if (p.length <= 2 || /^\d+(\.\d+){3}$/.test(host)) return host;
  const last2 = p.slice(-2).join('.');
  return TWO_PART_TLDS.has(last2) ? p.slice(-3).join('.') : last2;
}
const hostOfUrl = (u) => { try { return new URL(u).hostname.toLowerCase(); } catch { return ''; } };
const esc = (s) => s.replace(/[.+?${}()|[\]\\]/g, '\\$&');

// ABP pattern -> RegExp
function patternToRegex(pat, matchCase) {
  let p = pat, src = '';
  if (p.startsWith('||')) { src = '^(?:[a-z][a-z0-9+.-]*:)?\\/\\/(?:[^/?#]*\\.)?'; p = p.slice(2); }
  else if (p.startsWith('|')) { src = '^'; p = p.slice(1); }
  let end = '';
  if (p.endsWith('|')) { end = '$'; p = p.slice(0, -1); }
  for (const ch of p) {
    if (ch === '*') src += '.*';
    else if (ch === '^') src += '(?:[^\\w\\d_.%-]|$)';
    else src += esc(ch);
  }
  return new RegExp(src + end, matchCase ? '' : 'i');
}
const wordsOf = (s) => s.toLowerCase().match(/[a-z0-9]{3,}/g) || [];

class Engine {
  constructor(name = 'rules') {
    this.name = name;
    this.byHost = new Map();     // "||host" rules: host -> [rule]
    this.byWord = new Map();     // other rules: word -> [rule]
    this.generic = [];           // rules with no word to index on (kept few)
    this.count = 0;
    this.skipped = 0;
    this.cosGeneric = new Set();
    this.cosHost = new Map();    // host -> Set(selector)
    this.cosExcept = new Map();  // host -> Set(selector)
  }

  // ---- adding rules ----
  addRule(r) {
    // r: { pat, regex?, host?, exception, important, types:Set|null, notTypes:Set|null, third: true|false|null, domains:{inc:[],exc:[]}, matchCase, p }
    this.count++;
    if (r.host) { const a = this.byHost.get(r.host); if (a) a.push(r); else this.byHost.set(r.host, [r]); return; }
    const w = r.regex ? [] : wordsOf(r.pat.replace(/^\|+|\|$/g, ''));
    // index by the longest word, which keeps every bucket small
    const best = w.sort((a, b) => b.length - a.length)[0];
    if (best) { const a = this.byWord.get(best); if (a) a.push(r); else this.byWord.set(best, [r]); }
    else this.generic.push(r);
  }

  addList(text) {
    for (const line of String(text).split(/\r?\n/)) this.addLine(line);
  }
  addLine(raw) {
    const line = raw.trim();
    if (!line || line[0] === '!' || line[0] === '[') return;
    if (line.includes('##') || line.includes('#@#')) return this.addCosmetic(line);
    if (/#[?$%]#|#@[?$%]#/.test(line)) { this.skipped++; return; }
    this.addNetwork(line);
  }

  addCosmetic(line) {
    const exc = line.includes('#@#');
    const i = line.indexOf(exc ? '#@#' : '##');
    const domains = line.slice(0, i), sel = line.slice(i + (exc ? 3 : 2)).trim();       // '#@#' is 3 characters, '##' is 2
    if (!sel || /:(-abp-|has-text|xpath|matches-css|upward|remove|style|-js)\b|\+js\(/i.test(sel) || sel.length > 400) { this.skipped++; return; }
    if (!domains) { if (exc) return; this.cosGeneric.add(sel); return; }
    for (const d of domains.split(',')) {
      const neg = d.startsWith('~'), dom = d.replace(/^~/, '').toLowerCase();
      if (!dom || neg) continue;
      const map = exc ? this.cosExcept : this.cosHost;
      let s = map.get(dom); if (!s) map.set(dom, (s = new Set()));
      s.add(sel);
    }
  }

  addNetwork(line) {
    let exception = false, s = line;
    if (s.startsWith('@@')) { exception = true; s = s.slice(2); }
    let opts = '';
    // options start at the last "$" that is followed by something option-like (a "$" can occur inside a regex)
    const d = s.lastIndexOf('$');
    if (d > 0 && /^[a-z0-9_~=,|.\-*:/ '();]+$/i.test(s.slice(d + 1)) && !(s.startsWith('/') && s.endsWith('/'))) { opts = s.slice(d + 1); s = s.slice(0, d); }
    if (!s) { this.skipped++; return; }
    const r = { exception, important: false, types: null, notTypes: null, third: null, domains: null, matchCase: false, p: 0 };
    if (opts) {
      for (const o of opts.split(',')) {
        const t = o.trim().toLowerCase(), neg = t.startsWith('~'), name = neg ? t.slice(1) : t;
        if (name === 'third-party' || name === '3p') r.third = !neg;
        else if (name === 'first-party' || name === '1p') r.third = neg;
        else if (name === 'important') r.important = true;
        else if (name === 'match-case') r.matchCase = true;
        else if (name.startsWith('domain=')) {
          const inc = [], exc = [];
          for (const x of name.slice(7).split('|')) { if (!x) continue; if (x[0] === '~') exc.push(x.slice(1)); else inc.push(x); }
          r.domains = { inc, exc };
        } else if (SKIP_OPTIONS.test(name)) { this.skipped++; return; }
        else {
          const ty = TYPE_ALIAS[name] || name;
          if (!KNOWN_TYPES.has(ty)) { this.skipped++; return; }
          if (neg) (r.notTypes || (r.notTypes = new Set())).add(ty); else (r.types || (r.types = new Set())).add(ty);
        }
      }
    }
    r.p = r.important ? 3 : exception ? 2 : 1;
    if (s.length > 1 && s.startsWith('/') && s.endsWith('/')) {          // a regular expression rule
      try { r.regex = new RegExp(s.slice(1, -1), r.matchCase ? '' : 'i'); r.pat = s; } catch { this.skipped++; return; }
      this.addRule(r); return;
    }
    r.pat = s;
    const m = /^\|\|([a-z0-9.-]+)(?:[\^/:?*]|$)/i.exec(s);
    if (m) r.host = m[1].toLowerCase();
    r.re = null;                                                          // compiled when first needed
    this.addRule(r);
  }

  // chrome.declarativeNetRequest rule -> the same structure. Returns false for what this engine does not support
  addDnr(rule) {
    if (!rule || !rule.action || !rule.condition) return false;
    const type = rule.action.type;
    if (type !== 'block' && type !== 'allow' && type !== 'allowAllRequests') { this.skipped++; return false; }
    const c = rule.condition;
    const r = { exception: type !== 'block', important: false, types: null, notTypes: null, third: null, domains: null, matchCase: !!c.isUrlFilterCaseSensitive, p: (rule.priority || 1) * 2 + (type === 'block' ? 0 : 1) };
    if (c.resourceTypes) r.types = new Set(c.resourceTypes.map((x) => DNR_TYPE[x]).filter(Boolean));
    else if (type === 'allowAllRequests') r.types = new Set(['document', 'subdocument']);
    if (c.excludedResourceTypes) r.notTypes = new Set(c.excludedResourceTypes.map((x) => DNR_TYPE[x]).filter(Boolean));
    if (!r.types && !r.notTypes && type === 'block') r.notTypes = new Set(['document']);      // DNR blocks everything except the main page unless told otherwise
    if (c.domainType === 'thirdParty') r.third = true; else if (c.domainType === 'firstParty') r.third = false;
    const inc = c.initiatorDomains || c.domains, exc = c.excludedInitiatorDomains || c.excludedDomains;
    if (inc || exc) r.domains = { inc: (inc || []).map((x) => x.toLowerCase()), exc: (exc || []).map((x) => x.toLowerCase()) };
    if (c.regexFilter) { try { r.regex = new RegExp(c.regexFilter, r.matchCase ? '' : 'i'); r.pat = c.regexFilter; } catch { this.skipped++; return false; } this.addRule(r); return true; }
    if (c.requestDomains || c.excludedRequestDomains) r.reqDomains = { inc: (c.requestDomains || []).map((x) => x.toLowerCase()), exc: (c.excludedRequestDomains || []).map((x) => x.toLowerCase()) };
    if (c.urlFilter) {
      r.pat = c.urlFilter;
      const m = /^\|\|([a-z0-9.-]+)(?:[\^/:?*]|$)/i.exec(c.urlFilter);
      if (m) r.host = m[1].toLowerCase();
    } else if (r.reqDomains && r.reqDomains.inc.length) { r.pat = '*'; r.regex = /./; }
    else { r.pat = '*'; r.regex = /./; }
    this.addRule(r);
    return true;
  }

  // ---- matching ----
  _test(r, url, ctx) {
    if (r.types && !r.types.has(ctx.type)) return false;
    if (r.notTypes && r.notTypes.has(ctx.type)) return false;
    if (r.third !== null && r.third !== ctx.third) return false;
    if (r.domains) {
      const ph = ctx.pageHost;
      const under = (d) => ph === d || ph.endsWith('.' + d);
      if (r.domains.exc.some(under)) return false;
      if (r.domains.inc.length && !r.domains.inc.some(under)) return false;
    }
    if (r.reqDomains) {
      const h = ctx.host, under = (d) => h === d || h.endsWith('.' + d);
      if (r.reqDomains.exc.some(under)) return false;
      if (r.reqDomains.inc.length && !r.reqDomains.inc.some(under)) return false;
    }
    if (r.regex) return r.regex.test(url);
    if (!r.re) r.re = patternToRegex(r.pat, r.matchCase);
    return r.re.test(url);
  }

  // Returns { action: 'block' | 'allow', rule } or null
  match(url, opts = {}) {
    const host = hostOfUrl(url);
    if (!host) return null;
    const pageHost = (opts.pageHost || '').toLowerCase();
    const ctx = { host, pageHost, type: TYPE_OF[opts.type] || opts.type || 'other', third: pageHost ? siteOf(host) !== siteOf(pageHost) : false };
    let best = null;
    const consider = (r) => { if ((!best || r.p > best.p) && this._test(r, url, ctx)) best = r; };
    // rules anchored on a host: try the host and every parent domain
    const parts = host.split('.');
    for (let i = 0; i < parts.length - 1; i++) { const a = this.byHost.get(parts.slice(i).join('.')); if (a) for (const r of a) consider(r); }
    const seen = new Set();
    for (const w of wordsOf(url)) {
      if (seen.has(w)) continue; seen.add(w);
      const a = this.byWord.get(w);
      if (a) for (const r of a) consider(r);
    }
    for (const r of this.generic) consider(r);
    if (!best) return null;
    return { action: best.exception ? 'allow' : 'block', rule: best };
  }

  // "hide these elements" CSS for a page on this host
  cosmeticCss(host, limit = 1500) {
    host = String(host || '').toLowerCase();
    const parts = host.split('.'), sel = [], skip = new Set();
    for (let i = 0; i < parts.length - 1; i++) { const e = this.cosExcept.get(parts.slice(i).join('.')); if (e) for (const s of e) skip.add(s); }
    for (const s of this.cosGeneric) { if (sel.length >= limit) break; if (!skip.has(s)) sel.push(s); }
    for (let i = 0; i < parts.length - 1; i++) { const h = this.cosHost.get(parts.slice(i).join('.')); if (h) for (const s of h) if (!skip.has(s)) sel.push(s); }
    if (!sel.length) return '';
    let css = '';
    for (let i = 0; i < sel.length; i += 100) css += sel.slice(i, i + 100).join(',\n') + '{display:none!important}\n';
    return css;
  }
}

// Loads a big list in small slices so the app stays responsive while 100,000 lines are read.
function addListAsync(engine, text, sliceLines = 4000) {
  const lines = String(text).split(/\r?\n/);
  return new Promise((resolve) => {
    let i = 0;
    const step = () => {
      const end = Math.min(i + sliceLines, lines.length);
      for (; i < end; i++) engine.addLine(lines[i]);
      if (i < lines.length) setImmediate(step); else resolve(engine);
    };
    step();
  });
}

module.exports = { Engine, addListAsync, siteOf, patternToRegex };
