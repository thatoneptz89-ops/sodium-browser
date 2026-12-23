(() => {
  const $ = (s) => document.querySelector(s);
  const addr = $('#addr');
  let url = '';
  for (const name of ['back', 'forward', 'reload', 'new']) $('#' + name).onclick = () => window.mw.cmd(name);
  addr.onfocus = () => addr.select();
  addr.onkeydown = (e) => {
    if (e.key === 'Enter') { window.mw.cmd('go', addr.value); addr.blur(); }
    else if (e.key === 'Escape') { addr.value = url; addr.blur(); }
  };
  window.mw.onFocus(() => { addr.focus(); addr.select(); });
  window.mw.onState((s) => {
    if (s.url !== url || document.activeElement !== addr) addr.value = url = s.url;
    $('#back').disabled = !s.canBack; $('#forward').disabled = !s.canFwd;
    $('#tabs').replaceChildren(...s.tabs.map((t) => {
      const el = document.createElement('div'), name = document.createElement('span'), x = document.createElement('button');
      el.className = 'tab' + (t.active ? ' on' : ''); name.textContent = t.title; x.textContent = '×'; x.title = 'Close tab';
      el.onclick = () => window.mw.cmd('show', t.id);
      x.onclick = (e) => { e.stopPropagation(); window.mw.cmd('close', t.id); };
      el.append(name, x);
      return el;
    }));
  });
})();
