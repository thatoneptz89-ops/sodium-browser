'use strict';
// Encrypted backup files (.gxbackup). Everything is gzip-compressed, then encrypted with AES-256-GCM using a key made from
// the passphrase with scrypt. Wrong passphrase or any change to the file makes decryption fail (GCM authenticates the data).
const crypto = require('crypto');
const zlib = require('zlib');
const MAGIC = Buffer.from('GXB1');
const SCRYPT = { N: 1 << 15, r: 8, p: 1, maxmem: 128 * 1024 * 1024 };

function encryptBundle(obj, passphrase) {
  if (!passphrase || String(passphrase).length < 6) throw new Error('Use a passphrase of at least 6 characters.');
  const salt = crypto.randomBytes(16), iv = crypto.randomBytes(12);
  const key = crypto.scryptSync(String(passphrase), salt, 32, SCRYPT);
  const c = crypto.createCipheriv('aes-256-gcm', key, iv);
  const body = Buffer.concat([c.update(zlib.gzipSync(Buffer.from(JSON.stringify(obj)))), c.final()]);
  return Buffer.concat([MAGIC, salt, iv, c.getAuthTag(), body]);
}
function decryptBundle(buf, passphrase) {
  if (!Buffer.isBuffer(buf) || buf.length < 4 + 16 + 12 + 16 + 1 || !buf.subarray(0, 4).equals(MAGIC)) throw new Error('This is not a Sodium backup file.');
  const salt = buf.subarray(4, 20), iv = buf.subarray(20, 32), tag = buf.subarray(32, 48), body = buf.subarray(48);
  try {
    const key = crypto.scryptSync(String(passphrase || ''), salt, 32, SCRYPT);
    const d = crypto.createDecipheriv('aes-256-gcm', key, iv);
    d.setAuthTag(tag);
    return JSON.parse(zlib.gunzipSync(Buffer.concat([d.update(body), d.final()])).toString('utf8'));
  } catch { throw new Error('Wrong passphrase, or the file is damaged.'); }
}
// merge helpers used when importing
const mergeBy = (mine, theirs, keyFn) => { const seen = new Set(mine.map(keyFn)); return [...mine, ...theirs.filter((x) => !seen.has(keyFn(x)))]; };
module.exports = { encryptBundle, decryptBundle, mergeBy };
