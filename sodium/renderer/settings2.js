'use strict';
// Settings page, part 2 (0.4.0): category navigation and search, and the sections added in 0.4.0.
// The older sections keep their own handlers in settings.js.
(() => {
  const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
  const gx = window.gx, mac = /Mac/i.test(navigator.platform);
  let S = {};
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // ---------- categories and search ----------
  const btns = $$('.sx-nav-btn'), cats = btns.map((b) => b.dataset.cat);
  let cur = 'appearance';
  function show(cat) {
    cur = cats.includes(cat) ? cat : 'appearance';
    $('#sx-search').value = ''; $('#sx-count').textContent = '';
    for (const s of $$('section[data-cat]')) { s.hidden = s.dataset.cat !== cur; for (const r of s.children) r.hidden = false; }
    btns.forEach((b) => b.classList.toggle('on', b.dataset.cat === cur));
    $('#sx-heading').textContent = btns.find((b) => b.dataset.cat === cur).textContent;
    $('#sx-none').hidden = true;
  }
  function route() {
    const h = decodeURIComponent(location.hash.slice(1));
    if (cats.includes(h)) { show(h); return; }
    const sec = h && document.getElementById(h);
    if (sec && sec.dataset.cat) { show(sec.dataset.cat); if (sec.scrollIntoView) sec.scrollIntoView(); } else show(cur);
  }
  btns.forEach((b) => { b.onclick = () => { show(b.dataset.cat); try { history.replaceState(null, '', '#' + b.dataset.cat); } catch { /* file pages may refuse: the page still switches */ } window.scrollTo(0, 0); }; });
  $('#sx-search').addEventListener('input', () => {
    const q = $('#sx-search').value.trim().toLowerCase();
    if (!q) { show(cur); return; }
    const terms = q.split(/\s+/);
    let shown = 0;
    $('#sx-heading').textContent = 'Search results';
    btns.forEach((b) => b.classList.remove('on'));
    for (const s of $$('section[data-cat]')) {
      const title = s.querySelector('h2').textContent.toLowerCase();
      const titleHit = terms.every((t) => title.includes(t));
      let any = false;
      for (const r of s.children) {
        if (r.tagName === 'H2') continue;
        const txt = (r.textContent + ' ' + [...r.querySelectorAll('input,select,button')].map((x) => x.placeholder || x.title || '').join(' ')).toLowerCase();
        const hit = titleHit || (r.classList.contains('row') && terms.every((t) => txt.includes(t)));
        r.hidden = !hit; if (hit) any = true;
      }
      s.hidden = !(titleHit || any); if (!s.hidden) shown++;
    }
    $('#sx-count').textContent = shown ? `${shown} section${shown === 1 ? '' : 's'}` : '';
    $('#sx-none').hidden = shown > 0;
  });
  window.addEventListener('hashchange', route);

  // ---------- keeping the new controls in step with the settings ----------
  const set = (patch) => gx.setSettings(patch);
  const bindToggle = (sel, key) => { $(sel).onchange = (e) => set({ [key]: e.target.checked }); };
  const NETS = [[50, '50 KB/s'], [100, '100 KB/s'], [250, '250 KB/s'], [500, '500 KB/s'], [1000, '1 MB/s'], [2000, '2 MB/s'], [5000, '5 MB/s'], [100000, 'Unlimited']];
  for (const sel of $$('.nets')) sel.innerHTML = NETS.map(([v, l]) => `<option value="${v}">${l}</option>`).join('');
  const pick = (sel, v) => { const el = $(sel); if (![...el.options].some((o) => +o.value === +v)) el.insertAdjacentHTML('beforeend', `<option value="${v}">${v}</option>`); el.value = String(v); };
  function applyNew() {
    $('#googleHint').checked = S.googleHint !== false;
    $('#adCosmetic').checked = S.adCosmetic !== false; $('#httpsOnly').checked = !!S.httpsOnly; $('#gestures').checked = S.gestures !== false;
    for (const id of ['easylist', 'easyprivacy', 'peterlowe', 'ubo']) $('#adl-' + id).checked = !!(S.adLists || {})[id];
    pick('#ramLimit', S.ramLimitMB || 0); pick('#netBg', S.netBgKB || 250); pick('#netIdleFront', S.netIdleFrontKB || 120); pick('#netIdleBack', S.netIdleBackKB || 40);
    $('#hotAction').value = S.hotTabAction || 'warn';
    $('#aiProvider').value = S.aiProvider || 'gemini';
    aiRefresh();
  }
  bindToggle('#googleHint', 'googleHint'); bindToggle('#adCosmetic', 'adCosmetic'); bindToggle('#httpsOnly', 'httpsOnly'); bindToggle('#gestures', 'gestures');
  for (const id of ['easylist', 'easyprivacy', 'peterlowe', 'ubo']) $('#adl-' + id).onchange = async (e) => { await set({ adLists: { [id]: e.target.checked } }); setTimeout(adsRefresh, 1500); };
  $('#ramLimit').onchange = (e) => set({ ramLimitMB: +e.target.value });
  $('#hotAction').onchange = (e) => set({ hotTabAction: e.target.value });
  $('#netBg').onchange = (e) => set({ netBgKB: +e.target.value });
  $('#netIdleFront').onchange = (e) => set({ netIdleFrontKB: +e.target.value });
  $('#netIdleBack').onchange = (e) => set({ netIdleBackKB: +e.target.value });
  if (mac) $('#gestures').closest('section').hidden = true, $('#gestures').closest('section').dataset.cat = 'none';

  // ---------- ad blocker ----------
  async function adsRefresh() {
    const st = await gx.adsStatus(); if (!st) return;
    $('#ads-status').textContent = st.loading ? 'Updating the lists…' : `${st.rules.toLocaleString()} filter rules active${st.skipped ? ` (${st.skipped.toLocaleString()} unsupported rules skipped)` : ''}. The lists refresh by themselves every three days.`;
    $('#ads-allow').innerHTML = st.allow.length ? st.allow.map((h) => `<span class="chip">${esc(h)}<button data-h="${esc(h)}" title="Block ads on this site again">×</button></span>`).join('') : '<span class="sub">None</span>';
    if (st.ext && st.ext.length) $('#ads-ext').textContent = st.ext.map((x) => `${x.rules.toLocaleString()} rules from extension ${x.id.slice(0, 8)}…`).join('. ') + '. Redirect and header rules are not supported.';
  }
  $('#ads-allow').addEventListener('click', async (e) => { const b = e.target.closest('button[data-h]'); if (b) { await gx.adsAllowRemove(b.dataset.h); adsRefresh(); } });
  $('#ads-update').onclick = async () => { const b = $('#ads-update'); b.disabled = true; b.textContent = 'Updating…'; try { await gx.adsUpdate(); } finally { b.disabled = false; b.textContent = 'Update now'; adsRefresh(); } };

  // ---------- site permissions ----------
  async function permRefresh() {
    const sites = (await gx.permList()) || {}, keys = Object.keys(sites).sort();
    const CATS = [['camera', 'Camera'], ['microphone', 'Microphone'], ['notifications', 'Notifications'], ['clipboard', 'Clipboard']];
    $('#perm-list').innerHTML = keys.length ? keys.map((o) => `<div class="row perm"><div class="host">${esc(o.replace(/^https?:\/\//, ''))}</div><div class="permsels">${CATS.map(([c, l]) => `<label>${l}<select data-o="${esc(o)}" data-c="${c}" class="sel"><option value="">Ask</option><option value="allow"${sites[o][c] === 'allow' ? ' selected' : ''}>Allow</option><option value="block"${sites[o][c] === 'block' ? ' selected' : ''}>Block</option></select></label>`).join('')}<button class="btn" data-reset="${esc(o)}">Forget</button></div></div>`).join('') : '<div class="row"><div class="sub">No site has been given or refused a permission yet.</div></div>';
  }
  $('#perm-list').addEventListener('change', async (e) => { const s = e.target.closest('select[data-o]'); if (s) { await gx.permSet(s.dataset.o, s.dataset.c, s.value || null); permRefresh(); } });
  $('#perm-list').addEventListener('click', async (e) => { const b = e.target.closest('button[data-reset]'); if (b) { await gx.permReset(b.dataset.reset); permRefresh(); } });
  $('#perm-reset').onclick = async () => { await gx.permReset('*'); permRefresh(); };

  // ---------- VPN ----------
  async function vpnRefresh() {
    const v = await gx.vpnGet(); if (!v) return;
    $('#vpnOn').checked = v.enabled;
    $('#vpnServer').innerHTML = v.servers.map((x) => `<option value="${esc(x.id)}"${x.id === v.server ? ' selected' : ''}>${esc(x.name)}</option>`).join('');
    $('#vpnBypass').checked = v.bypassLocal;
    $('#vpn-list').innerHTML = v.servers.filter((x) => !x.builtin).map((x) => `<div class="row"><div><div>${esc(x.name)}</div><div class="sub">${esc(x.url)}${x.user ? ' · user ' + esc(x.user) : ''}</div></div><button class="btn" data-rm="${esc(x.id)}">Remove</button></div>`).join('');
  }
  $('#vpnOn').onchange = async (e) => { await gx.vpnSet(e.target.checked, $('#vpnServer').value); setTimeout(vpnRefresh, 300); };
  $('#vpnServer').onchange = async (e) => { await gx.vpnSet($('#vpnOn').checked, e.target.value); };
  $('#vpnBypass').onchange = (e) => gx.vpnBypass(e.target.checked);
  $('#vpn-check').onclick = () => gx.vpnCheck();
  $('#vpn-list').addEventListener('click', async (e) => { const b = e.target.closest('button[data-rm]'); if (b) { await gx.vpnRemove(b.dataset.rm); vpnRefresh(); } });
  $('#vpn-add').onclick = async () => {
    const r = await gx.vpnAdd({ name: $('#vpn-name').value, url: $('#vpn-url').value, user: $('#vpn-user').value, pass: $('#vpn-pass').value });
    $('#vpn-msg').textContent = r.ok ? 'Server added. Choose it above and turn the VPN on.' : r.error || 'Could not add the server.';
    if (r.ok) { for (const id of ['#vpn-name', '#vpn-url', '#vpn-user', '#vpn-pass']) $(id).value = ''; vpnRefresh(); }
  };

  // ---------- performance panel ----------
  async function perfRefresh() {
    const m = await gx.getMemory(); if (!m) return;
    const loaded = m.rows.filter((r) => r.kind === 'tab' && r.loaded).length, apps = m.rows.filter((r) => r.kind === 'app' && r.loaded).length;
    const hot = m.rows.filter((r) => r.kind === 'tab' && r.loaded && !r.active && r.cpu >= 40);
    $('#perf-live').textContent = `Sodium is using ${m.total.toLocaleString()} MB (${m.pages.toLocaleString()} MB in pages). ${loaded} tab${loaded === 1 ? '' : 's'} and ${apps} sidebar app${apps === 1 ? '' : 's'} loaded.` + (hot.length ? ` Busy in the background: ${hot.map((r) => r.name).slice(0, 3).join(', ')}.` : '');
  }
  $('#perf-refresh').onclick = perfRefresh;
  $('#perf-free').onclick = () => { gx.unloadAll(); setTimeout(perfRefresh, 800); };

  // ---------- AI provider ----------
  let aiSt = null;
  async function aiRefresh() {
    aiSt = await gx.aiStatus(); if (!aiSt) return;
    const p = $('#aiProvider').value, d = aiSt.defaults[p] || {}, gem = p === 'gemini', ol = p === 'ollama';
    $('#ai-keyrow').hidden = $('#ai-keyinput').hidden = ol; $('#ai-gemrow').hidden = !gem; $('#ai-modelrow').hidden = gem; $('#ai-baserow').hidden = gem;
    $('#ai-keylabel').textContent = `${gem ? 'Gemini' : d.label} API key`;
    $('#ai-key').placeholder = gem ? 'AIza...' : p === 'anthropic' ? 'sk-ant-...' : 'sk-...';
    $('#ai-getkey').hidden = gem ? false : !d.keyUrl;
    $('#ai-status').textContent = aiSt.keys[p] ? 'A key is saved.' : aiSt.canStore ? 'No key saved yet.' : 'Secure storage is not available on this computer, so a key cannot be saved.';
    $('#ai-keyhelp').textContent = gem ? "If Google's key page says \"The request is suspicious\", right-click its tab > Open in default browser, create the key there and paste it here." : p === 'openai' ? 'Also works with OpenRouter, LM Studio and other servers that speak the OpenAI protocol: set the server address below.' : '';
    $('#aiModelText').value = (S.aiModels && S.aiModels[p]) || d.model || '';
    $('#aiBase').value = (S.aiBases && S.aiBases[p]) || '';
    $('#aiBase').placeholder = d.base || '';
  }
  $('#aiProvider').onchange = async (e) => { await set({ aiProvider: e.target.value }); S.aiProvider = e.target.value; aiRefresh(); };
  $('#aiModelText').onchange = (e) => { const p = $('#aiProvider').value; S.aiModels = { ...(S.aiModels || {}), [p]: e.target.value.trim() }; set({ aiModels: { [p]: e.target.value.trim() } }); };
  $('#aiBase').onchange = (e) => { const p = $('#aiProvider').value; S.aiBases = { ...(S.aiBases || {}), [p]: e.target.value.trim() }; set({ aiBases: { [p]: e.target.value.trim() } }); };
  $('#ai-save').onclick = async () => {
    const p = $('#aiProvider').value, r = await gx.setApiKey($('#ai-key').value, p);
    if (r.ok) $('#ai-key').value = '';
    await aiRefresh();
    $('#ai-status').textContent = !r.ok ? (r.error || 'Could not save the key.') : r.note || 'Key saved.';
  };
  $('#ai-clear').onclick = async () => { await gx.clearApiKey($('#aiProvider').value); aiRefresh(); };
  $('#ai-getkey').onclick = () => { const p = $('#aiProvider').value; if (p === 'gemini') gx.getKeyPage(); else if (aiSt && aiSt.defaults[p] && aiSt.defaults[p].keyUrl) gx.openExternal(aiSt.defaults[p].keyUrl); };

  // ---------- keyboard shortcuts ----------
  const accelFromEvent = (e) => {
    if (['Control', 'Shift', 'Alt', 'Meta', 'AltGraph'].includes(e.key)) return null;
    const mods = [];
    if (mac ? e.metaKey : e.ctrlKey) mods.push('CmdOrCtrl');
    if (mac && e.ctrlKey) mods.push('Ctrl');
    if (e.altKey) mods.push('Alt');
    if (e.shiftKey) mods.push('Shift');
    const named = { ArrowLeft: 'Left', ArrowRight: 'Right', ArrowUp: 'Up', ArrowDown: 'Down', ' ': 'Space', Enter: 'Return', '+': 'Plus' };
    let key = named[e.key] || (e.key.length === 1 ? e.key.toUpperCase() : e.key);
    if (/^Key[A-Z]$/.test(e.code)) key = e.code.slice(3); else if (/^Digit\d$/.test(e.code)) key = e.code.slice(5);   // not the character Option/Alt produces
    return [...mods, key].join('+');
  };
  const pretty = (a) => (a ? a.replace('CmdOrCtrl', mac ? 'Cmd' : 'Ctrl').replace(/\+/g, ' + ') : 'None');
  let scMsg = null;
  async function scRefresh() {
    const list = await gx.shortcutsGet(), groups = {};
    for (const a of list) (groups[a.group] = groups[a.group] || []).push(a);
    $('#sc-list').innerHTML = '<div class="row"><div class="msg" id="sc-msg"></div></div>' + Object.entries(groups).map(([g, items]) => `<div class="sc-group">${esc(g)}</div>` + items.map((a) => `<div class="row sc"><span>${esc(a.label)}</span><span><button class="btn sc-key" data-id="${esc(a.id)}">${esc(pretty(a.cur))}</button>${a.cur !== a.def ? `<button class="btn" data-reset="${esc(a.id)}" title="Back to ${esc(pretty(a.def))}">↺</button>` : ''}</span></div>`).join('')).join('');
    scMsg = $('#sc-msg');
  }
  $('#sc-list').addEventListener('click', async (e) => {
    const r = e.target.closest('button[data-reset]');
    if (r) { await gx.shortcutsReset(r.dataset.reset); scRefresh(); return; }
    const b = e.target.closest('.sc-key'); if (!b) return;
    const old = b.textContent; b.textContent = 'Press the new keys…'; b.classList.add('capture');
    const done = () => { window.removeEventListener('keydown', onKey, true); b.classList.remove('capture'); };
    const onKey = async (ev) => {
      ev.preventDefault(); ev.stopPropagation();
      if (ev.key === 'Escape' && !ev.ctrlKey && !ev.metaKey && !ev.altKey && !ev.shiftKey) { done(); b.textContent = old; return; }
      const accel = ev.key === 'Backspace' && !ev.ctrlKey && !ev.metaKey && !ev.altKey ? '' : accelFromEvent(ev);
      if (accel === null) return;                                            // only a modifier so far
      done();
      const res = await gx.shortcutsSet(b.dataset.id, accel);
      await scRefresh();
      if (!res.ok && scMsg) scMsg.textContent = res.error;
    };
    window.addEventListener('keydown', onKey, true);
  });
  $('#sc-reset-all').onclick = async () => { await gx.shortcutsReset('*'); scRefresh(); };

  // ---------- backup and sync ----------
  const bkMsg = (t, ok) => { $('#bk-msg').textContent = t; $('#bk-msg').style.color = ok === false ? '#f87171' : ''; };
  $('#bk-export').onclick = async () => {
    const r = await gx.backupExport($('#bk-pass').value, $('#bk-history').checked);
    if (r.canceled) return bkMsg('Cancelled.');
    bkMsg(r.ok ? `Saved ${Math.round(r.bytes / 1024)} KB to ${r.path}. Keep your passphrase: without it the file cannot be opened.` : r.error, r.ok);
  };
  $('#bk-import').onclick = async () => {
    const r = await gx.backupImport($('#bk-pass').value);
    if (r.canceled) return bkMsg('Cancelled.');
    if (!r.ok) return bkMsg(r.error, false);
    const s = r.summary;
    bkMsg(`Restored: ${s.settings} settings, ${s.bookmarks} new bookmarks, ${s.groups} groups, ${s.history} history entries, ${s.logins} logins. Restart Sodium to apply everything. `, true);
    const b = document.createElement('button'); b.className = 'btn'; b.textContent = 'Restart now'; b.onclick = () => gx.relaunch(); $('#bk-msg').appendChild(b);
  };
  async function syncRefresh() {
    const s = await gx.syncStatus(); if (!s) return;
    $('#sync-status').textContent = s.on ? `On. Folder: ${s.dir}${s.last ? '. Last saved ' + new Date(s.last).toLocaleString() : ''}. Saved every 10 minutes when something changed, and when you quit.` : 'Off. Pick a folder that your computers share (Dropbox, iCloud Drive, OneDrive, a USB drive). Sodium keeps one encrypted file in it up to date and offers to import newer data from another computer.';
  }
  $('#sync-enable').onclick = async () => { const r = await gx.syncEnable($('#sync-pass').value); if (!r.canceled) { $('#sync-status').textContent = r.ok ? 'Turned on.' : r.error; if (r.ok) $('#sync-pass').value = ''; setTimeout(syncRefresh, 1200); } };
  $('#sync-disable').onclick = async () => { await gx.syncDisable(); syncRefresh(); };
  $('#sync-now').onclick = async () => { const r = await gx.syncNow(); $('#sync-status').textContent = r && r.ok ? 'Saved.' : (r && r.error) || 'Turn sync on first.'; setTimeout(syncRefresh, 1500); };

  // ---------- troubleshooting ----------
  $('#open-logs').onclick = () => gx.openLogs();
  $('#copy-diag').onclick = async () => { const t = await gx.diagnostics(); try { await navigator.clipboard.writeText(t); $('#diag-text').textContent = 'Copied. Paste it into your bug report.'; } catch { $('#diag-text').textContent = t; } };

  // ---------- cookies from another browser ----------
  let ckBrowsers = [];
  const ckSel = () => ckBrowsers.find((b) => b.id === $('#ck-browser').value);
  function ckProfiles() {
    const b = ckSel();
    $('#ck-profile').innerHTML = b ? b.profiles.map((p) => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('') : '';
    $('#ck-profile').closest('.row').hidden = !b || b.profiles.length < 2;
    if (b && !b.supported) $('#ck-msg').textContent = b.why;
  }
  async function ckRefresh() {
    ckBrowsers = (await gx.cookiesDetect()) || [];
    const link = await gx.cookiesLinkGet();
    $('#ck-browser').innerHTML = ckBrowsers.length ? ckBrowsers.map((b) => `<option value="${esc(b.id)}">${esc(b.name)}${b.supported ? '' : ' (not available here)'}</option>`).join('') : '<option value="">No other browser found</option>';
    if (link && ckBrowsers.some((b) => b.id === link.browser)) $('#ck-browser').value = link.browser;
    ckProfiles();
    if (link) { $('#ck-profile').value = link.profile; $('#ck-scope').value = link.scope; $('#ck-domains').value = link.domains || ''; $('#ck-all').checked = !!link.allSessions; }
    $('#ck-link').checked = !!link;
    $('#ck-domrow').hidden = $('#ck-scope').value !== 'custom';
  }
  const ckOpts = () => ({ browser: $('#ck-browser').value, profile: $('#ck-profile').value, scope: $('#ck-scope').value, domains: $('#ck-domains').value, allSessions: $('#ck-all').checked });
  const ckShow = (r) => {
    const m = $('#ck-msg'); m.style.color = '';
    if (r.canceled) { m.textContent = 'Cancelled.'; return; }
    if (!r.ok) { m.textContent = r.error || 'Could not import the cookies.'; m.style.color = '#f87171'; return; }
    m.textContent = `Imported ${r.imported} cookie${r.imported === 1 ? '' : 's'} from ${r.browser}${r.domains && r.domains.length ? ' (' + r.domains.join(', ') + ')' : ''}.` + (r.failed ? ` ${r.failed} expired or invalid ones were skipped.` : '') + (r.undecryptable ? ` ${r.undecryptable} could not be opened.` : '') + ' Reload the site to use them.';
  };
  $('#ck-browser').onchange = () => { ckProfiles(); if ($('#ck-link').checked) ckSaveLink(); };
  $('#ck-scope').onchange = () => { $('#ck-domrow').hidden = $('#ck-scope').value !== 'custom'; if ($('#ck-link').checked) ckSaveLink(); };
  const ckSaveLink = () => gx.cookiesLinkSet($('#ck-link').checked && $('#ck-browser').value ? ckOpts() : null);
  for (const id of ['#ck-profile', '#ck-domains', '#ck-all']) $(id).onchange = () => { if ($('#ck-link').checked) ckSaveLink(); };
  $('#ck-link').onchange = ckSaveLink;
  $('#ck-import').onclick = async () => { if (!$('#ck-browser').value) { $('#ck-msg').textContent = 'No other browser was found on this computer.'; return; } const b = $('#ck-import'); b.disabled = true; try { const r = await gx.cookiesImport(ckOpts()); ckShow(r); if (r.ok && $('#ck-link').checked) ckSaveLink(); } finally { b.disabled = false; } };
  $('#ck-file').onclick = async () => ckShow(await gx.cookiesFile($('#ck-all').checked));

  // ---------- start ----------
  gx.getSettings().then((s) => { S = s || {}; applyNew(); });
  gx.onSettings((s) => { S = s || S; applyNew(); });
  adsRefresh(); permRefresh(); ckRefresh(); vpnRefresh(); perfRefresh(); scRefresh(); syncRefresh();
  setInterval(() => { if (!document.hidden) { perfRefresh(); } }, 5000);
  route();
})();
