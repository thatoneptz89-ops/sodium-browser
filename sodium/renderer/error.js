'use strict';
// The page Sodium shows when a page cannot be opened. Query: u (address), c (error number), d (error text),
// k (net | cert | https-only | crash), up (the http address that was upgraded), dns (secure DNS mode), vpn ("1" while the VPN is on)
(() => {
  const q = new URLSearchParams(location.search);
  const url = q.get('u') || '', code = Number(q.get('c')) || 0, desc = q.get('d') || '', kind = q.get('k') || 'net', up = q.get('up') || '', dns = q.get('dns') || 'off', vpn = q.get('vpn') === '1';
  const gx = window.gx, $ = (id) => document.getElementById(id);
  let host = url; try { host = new URL(url).hostname || url; } catch {}
  const ICON = {
    net: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3.2 3.6 3.2 14.4 0 18M12 3c-3.2 3.6-3.2 14.4 0 18M4 4l16 16"/>',
    cert: '<path d="M12 3l8 3v6c0 4.5-3.2 8.2-8 9-4.8-.8-8-4.5-8-9V6z"/><path d="M12 8v5M12 16h.01"/>',
    crash: '<rect x="3" y="4" width="18" height="14" rx="2"/><path d="M9 9l6 6M15 9l-6 6M8 21h8"/>'
  };
  const btn = (label, cls, fn) => { const b = document.createElement('button'); b.textContent = label; if (cls) b.className = cls; b.onclick = fn; return b; };
  const tips = [];
  let title, lead;
  document.title = host || "Can't open this page";
  $('url').textContent = url;
  $('code').textContent = desc ? `${desc} (${code})` : '';
  document.body.className = kind;
  $('ico').innerHTML = ICON[kind === 'cert' || kind === 'https-only' ? 'cert' : kind === 'crash' ? 'crash' : 'net'];
  const row = $('row');
  const reload = () => gx.errRetry(url);
  if (kind === 'cert') {
    title = "Your connection isn't private";
    lead = `Sodium could not verify that ${host} is really ${host}. Attackers might be trying to steal what you send to it (passwords, messages, card numbers).`;
    row.append(btn('Back to safety', 'main', () => gx.errBack()), btn('Try again', '', reload));
    $('adv').hidden = false;
    $('advtext').textContent = `Only continue if you know why this warning appears, for example a device on your own network. This choice lasts until you close Sodium.`;
    $('advrow').append(btn(`Continue to ${host} (not safe)`, 'danger', () => gx.errProceed(url)));
  } else if (kind === 'https-only') {
    title = "This site doesn't support a secure connection";
    lead = `HTTPS-only mode is on, and ${host} did not answer on https. Anything you send over plain http could be read by others on the network.`;
    row.append(btn('Back to safety', 'main', () => gx.errBack()), btn('Try again', '', reload), btn('Turn off HTTPS-only mode', '', () => gx.errSettings('privacy')));
    $('adv').hidden = false;
    $('advtext').textContent = 'You can open the plain http version of this one site. Sodium will remember the choice until it closes.';
    $('advrow').append(btn(`Continue to ${host} over http`, 'danger', () => gx.errHttp(up)));
  } else if (kind === 'crash') {
    title = 'This page crashed';
    lead = 'The page ran out of memory or stopped working. Your other tabs are fine.';
    row.append(btn('Reload the page', 'main', reload), btn('Back', '', () => gx.errBack()));
  } else {
    const dnsFail = [-105, -137, -109, -102, -118, -7, -801].includes(code);
    title = code === -106 ? "You're not connected to the internet" : code === -105 ? `We couldn't find ${host}` : code === -130 || code === -111 ? "The VPN proxy isn't answering" : `${host} can't be reached`;
    lead = code === -105 ? 'The address could not be found. Check it for typing mistakes.' : code === -106 ? 'Check your network cable, Wi-Fi or mobile data.' : code === -102 ? `${host} refused to connect.` : code === -118 || code === -7 ? `${host} took too long to respond.` : code === -130 || code === -111 ? 'The VPN is on, but its proxy server is not working. Turn the VPN off, or pick another server.' : 'The page could not be loaded.';
    if (code === -106) tips.push('Check that Wi-Fi or the network cable is connected');
    else if (vpn) tips.push('The VPN is on: if the proxy is down, pages fail instead of going around it');
    else if (dnsFail) tips.push('If only some sites fail, your network may be blocking them: secure DNS can get around blocks made through DNS');
    tips.push('Check the address for typing mistakes');
    row.append(btn('Reload', 'main', reload));
    if (dnsFail && dns === 'off' && !vpn) row.append(btn('Turn on secure DNS and retry', '', () => gx.errDns(url)));
    if (vpn) row.append(btn('VPN settings', '', () => gx.errSettings('vpn')));
    row.append(btn('Back', '', () => gx.errBack()));
  }
  $('title').textContent = title; $('lead').textContent = lead;
  for (const t of tips) { const li = document.createElement('li'); li.textContent = t; $('tips').appendChild(li); }
})();
