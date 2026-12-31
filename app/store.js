// Everything is kept in this browser's IndexedDB. Nothing in this file talks to a network.
// With a passcode set, the whole record is encrypted (AES-GCM, key from PBKDF2-SHA-256).
const DB = 'takasense', BOX = 'book', ROUNDS = 600000;
let slot = 'main', key = null, salt = null, queue = Promise.resolve();
const channel = 'BroadcastChannel' in globalThis ? new BroadcastChannel('takasense') : null;

const open = () => new Promise((ok, no) => {
  const r = indexedDB.open(DB, 1);
  r.onupgradeneeded = () => r.result.createObjectStore(BOX);
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
});
async function run(mode, fn) {
  const db = await open();
  try {
    return await new Promise((ok, no) => {
      const t = db.transaction(BOX, mode), q = fn(t.objectStore(BOX));
      t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => no(t.error || q.error);
    });
  } finally { db.close(); }
}
const derive = async (pass, s) => crypto.subtle.deriveKey(
  { name: 'PBKDF2', hash: 'SHA-256', salt: s, iterations: ROUNDS },
  await crypto.subtle.importKey('raw', new TextEncoder().encode(pass.normalize('NFC')), 'PBKDF2', false, ['deriveKey']),
  { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);

export const canLock = () => !!globalThis.crypto?.subtle;
export const isLocked = () => !!key;
export const useSlot = s => { slot = s; };

export async function load() {
  const r = await run('readonly', b => b.get(slot));
  if (!r) return { state: null };
  if (!r.enc) return { state: r.plain };
  if (key && salt && String(salt) === String(r.salt)) return { state: await decode(r, key) };
  return { locked: true };
}
const decode = async (r, k) => JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: r.iv }, k, r.data)));
/** Returns the state, or null when the passcode is wrong. */
export async function unlock(pass) {
  const r = await run('readonly', b => b.get(slot));
  const k = await derive(pass, r.salt);
  try { const s = await decode(r, k); key = k; salt = r.salt; return s; } catch { return null; }
}
export function save(state) {
  const text = JSON.stringify(state);
  queue = queue.catch(() => {}).then(async () => {
    let row;
    if (key) {
      const iv = crypto.getRandomValues(new Uint8Array(12));
      row = { enc: true, salt, iv, data: await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(text)) };
    } else row = { plain: JSON.parse(text) };
    await run('readwrite', b => b.put(row, slot));
    channel?.postMessage(slot);
  });
  return queue;
}
export async function setPass(pass, state) {
  if (pass) { const s = crypto.getRandomValues(new Uint8Array(16)); key = await derive(pass, s); salt = s; } else { key = null; salt = null; }
  return save(state);
}
export async function wipe() { await queue.catch(() => {}); key = null; salt = null; await run('readwrite', b => b.delete(slot)); channel?.postMessage(slot); }
export const onOtherTab = fn => channel?.addEventListener('message', e => { if (e.data === slot) fn(); });
