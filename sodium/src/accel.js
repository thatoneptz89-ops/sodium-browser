'use strict';
// Checks keyboard shortcuts typed in Settings (Electron accelerator strings such as "CmdOrCtrl+Shift+K").
const MODS = new Set(['CmdOrCtrl', 'CommandOrControl', 'Cmd', 'Command', 'Ctrl', 'Control', 'Alt', 'Option', 'AltGr', 'Shift', 'Super', 'Meta']);
const NAMED = new Set(['Plus', 'Space', 'Tab', 'Capslock', 'Numlock', 'Scrolllock', 'Backspace', 'Delete', 'Insert', 'Return', 'Enter', 'Up', 'Down', 'Left', 'Right', 'Home', 'End', 'PageUp', 'PageDown', 'Escape', 'Esc', 'numadd', 'numsub', 'nummult', 'numdiv', 'numdec', 'num0', 'num1', 'num2', 'num3', 'num4', 'num5', 'num6', 'num7', 'num8', 'num9']);
function isValidAccelerator(a) {
  if (typeof a !== 'string' || !a || a.length > 40) return false;
  const parts = a.split('+');
  const key = parts.pop();
  if (key === '' && parts[parts.length - 1] === '') return false;
  if (!parts.every((m) => MODS.has(m)) || new Set(parts).size !== parts.length) return false;
  const okKey = /^[A-Z0-9]$/.test(key) || /^F([1-9]|1[0-9]|2[0-4])$/.test(key) || NAMED.has(key) || /^[`\-=\[\]\\;',./]$/.test(key);
  if (!okKey) return false;
  // a bare letter or digit would hijack typing: it needs at least one modifier (function keys and navigation keys may stand alone)
  if (!parts.length && /^[A-Z0-9`\-=\[\]\\;',./]$/.test(key)) return false;
  return true;
}
const norm = (a) => String(a).split('+').map((p) => ({ CommandOrControl: 'CmdOrCtrl', Command: 'Cmd', Control: 'Ctrl', Option: 'Alt', Esc: 'Escape', Enter: 'Return' }[p] || p)).sort().join('+');
module.exports = { isValidAccelerator, norm };
