(() => {
  const $ = (s) => document.querySelector(s);
  let S = {};
  function apply() {
    document.documentElement.style.setProperty('--accent', S.accent || '#3b82f6');
    $('#accent').value = S.accent || '#3b82f6';
    $('#bar').checked = !!S.showBookmarksBar;
    $('#adblock').checked = !!S.adBlock;
    $('#panelMode').value = S.panelMode || 'overlay';
    $('#tabLayout').value = S.tabLayout === 'vertical' ? 'vertical' : 'horizontal';
    $('#suggest').checked = S.searchSuggest !== false;
    $('#unload').value = String(S.unloadMinutes ?? 5);
    $('#termagent').value = ['pi', 'opencode', 'shell'].includes(S.terminalAgent) ? S.terminalAgent : 'opencode';
    $('#dnsMode').value = S.dnsMode || 'off';
    $('#dnsProvider').value = S.dnsProvider || 'cloudflare';
    $('#dnsCustomRow').hidden = (S.dnsProvider || 'cloudflare') !== 'custom';
    if (document.activeElement !== $('#dnsCustom')) $('#dnsCustom').value = S.dnsCustom || '';
    $('#freeze').checked = !!S.freezeTabs;
    $('#adaptiveBw').checked = S.adaptiveBandwidth !== false;
    $('#googleCompat').checked = S.googleCompat !== false;
    $('#shareWs').checked = S.shareWorkspaceLogins !== false;
    $('#appsFollow').checked = !!S.appsFollowWorkspace;
    $('#savepw').checked = S.savePasswords !== false;
    $('#fillpw').checked = S.autofillPasswords !== false;
    $('#fillprof').checked = S.autofillProfile !== false;
    $('#savehist').checked = S.saveHistory !== false;
    $('#spell').checked = S.spellcheck !== false;
    $('#lowmem').checked = !!S.lowMemory;
    $('#aiModel').value = S.aiModel === 'gemini-3.5-flash-lite' ? 'gemini-3.5-flash-lite' : 'gemini-3.8-flash';
    document.querySelectorAll('[data-app]').forEach((el) => { el.checked = !!(S.sidebarApps || {})[el.dataset.app]; });
  }
  $('#accent').addEventListener('input', (e) => window.gx.setSettings({ accent: e.target.value }));
  $('#tabLayout').onchange = (e) => window.gx.setSettings({ tabLayout: e.target.value });
  $('#panelMode').onchange = (e) => window.gx.setSettings({ panelMode: e.target.value });
  $('#savepw').onchange = (e) => window.gx.setSettings({ savePasswords: e.target.checked });
  $('#fillpw').onchange = (e) => window.gx.setSettings({ autofillPasswords: e.target.checked });
  $('#fillprof').onchange = (e) => window.gx.setSettings({ autofillProfile: e.target.checked });
  $('#savehist').onchange = (e) => window.gx.setSettings({ saveHistory: e.target.checked });
  $('#open-ext').onclick = () => window.gx.openPage('extensions');
  $('#open-prof').onclick = () => window.gx.openPage('profiles');
  async function defRefresh() {
    const st = await window.gx.defaultStatus();
    if (!st) return;
    $('#def-btn').textContent = st.platform === 'win32' ? 'Open Windows default apps' : 'Make Sodium my default browser';
    $('#def-status').textContent = !st.packaged ? 'Available in the installed app, not when started with npm start.'
      : st.platform === 'win32' ? 'Windows lets you choose the default yourself. Click the button, then pick Sodium under Web browser.'
      : st.isDefault ? 'Sodium is your default browser.' : 'Sodium is not your default browser. macOS will ask you to confirm.';
  }
  $('#def-btn').onclick = async () => { const r = await window.gx.defaultSet(); if (r && r.error) $('#def-status').textContent = r.error; else await defRefresh(); };
  defRefresh();
  $('#open-auth').onclick = () => window.gx.openPage('authenticator');
  $('#open-pw').onclick = () => window.gx.openPage('passwords');
  $('#open-hist').onclick = () => window.gx.openPage('history');
  $('#googleCompat').onchange = (e) => window.gx.setSettings({ googleCompat: e.target.checked });
  $('#shareWs').onchange = (e) => window.gx.setSettings({ shareWorkspaceLogins: e.target.checked });
  $('#appsFollow').onchange = (e) => window.gx.setSettings({ appsFollowWorkspace: e.target.checked });
  $('#adaptiveBw').onchange = (e) => window.gx.setSettings({ adaptiveBandwidth: e.target.checked });
  $('#freeze').onchange = (e) => window.gx.setSettings({ freezeTabs: e.target.checked });
  $('#spell').onchange = (e) => window.gx.setSettings({ spellcheck: e.target.checked });
  $('#termagent').onchange = (e) => window.gx.setSettings({ terminalAgent: e.target.value });
  $('#dnsMode').onchange = (e) => window.gx.setSettings({ dnsMode: e.target.value });
  $('#dnsProvider').onchange = (e) => window.gx.setSettings({ dnsProvider: e.target.value });
  $('#dnsCustom').onchange = (e) => window.gx.setSettings({ dnsCustom: e.target.value });
  $('#dns-test').onclick = async () => {
    const st = $('#dns-status'), b = $('#dns-test');
    b.disabled = true; st.textContent = 'Looking up claude.ai…';
    try {
      const r = await window.gx.dnsTest('claude.ai');
      st.textContent = !r ? 'Could not run the test.' : r.ok ? `claude.ai resolved to ${r.ips.join(', ')} in ${r.ms} ms.` : `claude.ai could not be resolved (${r.error || 'no address'}). Try another provider, or a VPN.`;
    } catch { st.textContent = 'Could not run the test.'; }
    b.disabled = false;
  };
  $('#unload').onchange = (e) => window.gx.setSettings({ unloadMinutes: +e.target.value });
  $('#lowmem').onchange = (e) => window.gx.setSettings({ lowMemory: e.target.checked });
  $('#suggest').onchange = (e) => window.gx.setSettings({ searchSuggest: e.target.checked });
  $('#aiModel').onchange = (e) => window.gx.setSettings({ aiModel: e.target.value });
  // ---------- updates ----------
  let updPoll = null;
  function showUpdate(r) {
    const st = $('#upd-status'), btn = $('#upd-check');
    if (!r) return;
    $('#ver').textContent = 'v' + r.current;
    const u = r.state && r.state.state;
    let busy = false, msg;
    if (!r.packaged) msg = 'Updates only work in the installed app, not when it is run with npm start.';
    else if (u === 'checking') { msg = 'Checking GitHub…'; busy = true; }
    else if (u === 'none') msg = r.state.note === 'no-release' ? 'GitHub has no published release to update to. A release only counts when it is published (not a draft or pre-release), and a private repository cannot be read.' : `You are on the latest version (v${r.current}).`;
    else if (u === 'available') { msg = `Version ${r.state.version} found. Starting the update…`; busy = true; }
    else if (u === 'manual') msg = `Version ${r.state.version} is on GitHub. The download page was opened.`;
    else if (u === 'downloading') { msg = `Downloading version ${r.state.version}… ${r.state.percent || 0}%`; busy = true; }
    else if (u === 'installing' || u === 'ready') { msg = `Installing version ${r.state.version}. Sodium will relaunch in a moment.`; busy = true; }
    else if (u === 'error') {
      const why = r.state.reason;
      msg = why === 'offline' ? 'Could not reach GitHub. Check your internet connection and try again.'
        : why === 'rate-limit' ? 'GitHub is limiting requests right now. Try again in a few minutes.'
        : why === 'http' ? `GitHub answered with an error (${r.state.detail || 'unknown'}).`
        : why === 'download' ? `The update could not be downloaded${r.state.detail ? ': ' + r.state.detail : ''}.`
        : why === 'config' ? (r.state.detail || 'No GitHub repository is set up for updates.')
        : 'Could not check for updates.' + (r.state.detail ? ' ' + r.state.detail : '');
    }
    else return;
    st.textContent = msg;
    btn.disabled = busy;
    clearInterval(updPoll);
    if (busy) updPoll = setInterval(async () => { const n = await window.gx.getUpdate(); if (n && n.state) showUpdate(n); else { clearInterval(updPoll); btn.disabled = false; } }, 500);
  }
  $('#upd-check').onclick = async () => {
    $('#upd-check').disabled = true;
    $('#upd-status').textContent = 'Checking GitHub…';
    try { showUpdate(await window.gx.checkUpdate()); }
    catch { $('#upd-status').textContent = 'Could not check for updates. Try again in a moment.'; $('#upd-check').disabled = false; }
  };
  window.gx.getUpdate().then((r) => { if (r) { $('#ver').textContent = 'v' + r.current; if (r.state && ['downloading', 'installing', 'ready'].includes(r.state.state)) showUpdate(r); } });
  $('#adblock').onchange = (e) => window.gx.setSettings({ adBlock: e.target.checked });
  $('#bar').onchange = (e) => window.gx.setSettings({ showBookmarksBar: e.target.checked });
  document.querySelectorAll('[data-app]').forEach((el) => {
    el.onchange = () => window.gx.setSettings({ sidebarApps: { [el.dataset.app]: el.checked } });
  });
  $('#clear').onclick = async () => { await window.gx.clearData(); $('#msg').textContent = 'Browsing data cleared.'; };
  window.gx.onSettings((s) => { S = s; apply(); });
  window.gx.getSettings().then((s) => { S = s || {}; apply(); });
})();
