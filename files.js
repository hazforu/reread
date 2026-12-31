import { BlobReader, BlobWriter, TextWriter, ZipReader, configure } from '@zip.js/zip.js/index-native.cjs';

configure({ useWebWorkers: false });

let dbPromise;
const db = () => dbPromise || (dbPromise = new Promise((ok, no) => {
  const r = indexedDB.open('chatvault', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('kv');
  r.onsuccess = () => ok(r.result);
  r.onerror = () => { dbPromise = null; no(r.error); };
}));
async function run(mode, fn) {
  const store = (await db()).transaction('kv', mode).objectStore('kv');
  return new Promise((ok, no) => { const r = fn(store); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
}
export const load = key => run('readonly', s => s.get(key));
export const save = (key, value) => run('readwrite', s => (value == null ? s.delete(key) : s.put(value, key)));

async function listKeys() {
  return run('readonly', s => s.getAllKeys());
}

const tail = p => p.replace(/\\/g, '/').split('/').filter(Boolean).slice(-3).join('/');

export async function openFolder(root) {
  const json = {}, media = new Map();
  async function walk(dir, path) {
    for await (const [name, h] of dir.entries()) {
      const p = `${path}/${name}`;
      if (h.kind === 'directory') await walk(h, p);
      else if (name.toLowerCase().endsWith('.json')) json[p] = h;
      else media.set(tail(p), h);
    }
  }
  await walk(root, root.name);
  return {
    files: json,
    file: n => ({ async: async () => (await json[n].getFile()).text() }),
    url: async uri => {
      if (!uri) return null;
      const h = media.get(tail(uri));
      return h ? URL.createObjectURL(await h.getFile()) : null;
    },
  };
}

export async function openFileList(list) {
  const json = {}, media = new Map();
  for (const f of Array.from(list || [])) {
    const p = (f.webkitRelativePath || f.name).replace(/\\/g, '/');
    if (f.name.toLowerCase().endsWith('.json')) json[p] = f;
    else media.set(tail(p), f);
  }
  return {
    files: json,
    file: n => ({ async: async () => json[n].text() }),
    url: async uri => {
      if (!uri) return null;
      const f = media.get(tail(uri));
      return f ? URL.createObjectURL(f) : null;
    },
  };
}

const MIME_MAP = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  heic: 'image/heic',
  mp4: 'video/mp4',
  mov: 'video/quicktime',
  webm: 'video/webm',
  m4a: 'audio/mp4',
  aac: 'audio/aac',
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  ogg: 'audio/ogg',
};

function mimeFor(path, isAudio) {
  const ext = (path || '').split('.').pop()?.toLowerCase();
  if (ext === 'mp4' && isAudio) return 'audio/mp4';
  return MIME_MAP[ext] || '';
}

export async function openZips(list) {
  const json = {}, media = new Map();
  for (const f of Array.from(list || [])) {
    const reader = new ZipReader(new BlobReader(f));
    const entries = await reader.getEntries();
    for (const entry of entries) {
      if (entry.directory) continue;
      const p = entry.filename.replace(/\\/g, '/');
      if (p.toLowerCase().endsWith('.json')) json[p] = entry;
      else media.set(tail(p), entry);
    }
  }
  return {
    files: json,
    file: n => ({ async: async () => json[n].getData(new TextWriter()) }),
    url: async uri => {
      if (!uri) return null;
      const entry = media.get(tail(uri));
      if (!entry) return null;
      const isAudio = /\/audio\//i.test(uri);
      const blob = await entry.getData(new BlobWriter(mimeFor(entry.filename, isAudio)));
      return URL.createObjectURL(blob);
    },
  };
}

export function mergeFolders(a, b) {
  if (!a) return b;
  if (!b) return a;
  return {
    files: { ...a.files, ...b.files },
    file: n => (b.files[n] ? b.file(n) : a.file(n)),
    url: async uri => (await b.url(uri)) || (await a.url(uri)),
  };
}

export async function hashPin(pin) {
  if (globalThis.crypto?.subtle) {
    const data = new TextEncoder().encode('reread:' + pin);
    const buf = await globalThis.crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(buf), b => b.toString(16).padStart(2, '0')).join('');
  }
  let h = 2166136261;
  const s = 'reread:' + pin;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0).toString(16);
}

const PREF_PREFIXES = ['nick:', 'user:', 'theme:', 'saved:', 'pin:'];
const PREF_KEYS = new Set(['me', 'hiddenChats', 'merges']);
const BLOB_PREFIXES = ['avatar:', 'wall:'];

function blobToDataUrl(blob) {
  return new Promise((ok, no) => {
    const reader = new FileReader();
    reader.onload = () => ok(reader.result);
    reader.onerror = () => no(reader.error);
    reader.readAsDataURL(blob);
  });
}

async function dataUrlToBlob(url) {
  return (await fetch(url)).blob();
}

export async function exportSettings() {
  const prefs = {};
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (!k) continue;
    if (PREF_KEYS.has(k) || PREF_PREFIXES.some(p => k.startsWith(p))) {
      prefs[k] = localStorage.getItem(k);
    }
  }
  const images = {};
  try {
    const keys = await listKeys();
    for (const k of keys) {
      if (typeof k === 'string' && BLOB_PREFIXES.some(p => k.startsWith(p))) {
        const blob = await load(k);
        if (blob instanceof Blob) images[k] = await blobToDataUrl(blob);
      }
    }
  } catch {}
  const payload = { app: 'reread', version: 1, exportedAt: Date.now(), prefs, images };
  const blob = new Blob([JSON.stringify(payload)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `reread-backup-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  return Object.keys(prefs).length + Object.keys(images).length;
}

export async function importSettings(file) {
  const data = JSON.parse(await file.text());
  if (!data || data.app !== 'reread') throw new Error('Not a valid Reread backup file.');
  let count = 0;
  for (const [k, v] of Object.entries(data.prefs || {})) {
    if ((PREF_KEYS.has(k) || PREF_PREFIXES.some(p => k.startsWith(p))) && typeof v === 'string') {
      localStorage.setItem(k, v);
      count++;
    }
  }
  for (const [k, v] of Object.entries(data.images || {})) {
    if (BLOB_PREFIXES.some(p => k.startsWith(p)) && typeof v === 'string' && v.startsWith('data:image/')) {
      await save(k, await dataUrlToBlob(v));
      count++;
    }
  }
  return count;
}
