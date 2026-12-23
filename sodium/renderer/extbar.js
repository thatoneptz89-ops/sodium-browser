(() => {
  try { document.getElementById('t').textContent = decodeURIComponent(location.hash.slice(1)) || 'Extension'; } catch { document.getElementById('t').textContent = 'Extension'; }
  document.getElementById('x').onclick = () => window.gxb.close();
})();
