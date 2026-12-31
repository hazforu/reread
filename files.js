import { BlobReader, BlobWriter, TextWriter, ZipReader, configure } from '@zip.js/zip.js/index-native.cjs';

configure({ useWebWorkers: false });

let dbPromise;
const db = () => dbPromise || (dbPromise = new Promise((ok, no) => {
  const r = indexedDB.open('chatvault', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('kv');
  r.onsuccess = () => {
    const conn = r.result;
    conn.onclose = () => { dbPromise = null; };
    conn.onversionchange = () => { conn.close(); dbPromise = null; };
    ok(conn);
  };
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
const isRemote = uri => /^https?:\/\//i.test(uri || '');
const remoteUrl = uri => uri.trim().replace(/^http:\/\//i, 'https://');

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
      if (isRemote(uri)) return remoteUrl(uri);
      const h = media.get(tail(uri));
      return h ? URL.createObjectURL(await h.getFile()) : null;
    },
  };
}

function putUnique(map, path, value) {
  if (!Object.prototype.hasOwnProperty.call(map, path)) {
    map[path] = value;
    return path;
  }
  let i = 1;
  while (Object.prototype.hasOwnProperty.call(map, `__dup_${i}/${path}`)) i++;
  const key = `__dup_${i}/${path}`;
  map[key] = value;
  return key;
}

export async function openFileList(list) {
  const json = {}, media = new Map();
  for (const f of Array.from(list || [])) {
    const p = (f.webkitRelativePath || f.name).replace(/\\/g, '/');
    if (f.name.toLowerCase().endsWith('.json')) putUnique(json, p, f);
    else media.set(tail(p), f);
  }
  return {
    files: json,
    file: n => ({ async: async () => json[n].text() }),
    url: async uri => {
      if (!uri) return null;
      if (isRemote(uri)) return remoteUrl(uri);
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
  avif: 'image/avif',
  heic: 'image/heic',
  mp4: 'video/mp4',
  mov: 'video/quicktime',
  webm: 'video/webm',
  '3gp': 'video/3gpp',
  m4a: 'audio/mp4',
  aac: 'audio/aac',
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  ogg: 'audio/ogg',
  opus: 'audio/ogg',
  flac: 'audio/flac',
};

function mimeFor(path, isAudio) {
  const p = path || '';
  const dot = p.lastIndexOf('.');
  const ext = dot >= 0 ? p.slice(dot + 1).toLowerCase() : '';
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
      if (p.toLowerCase().endsWith('.json')) putUnique(json, p, entry);
      else media.set(tail(p), entry);
    }
  }
  return {
    files: json,
    file: n => ({ async: async () => json[n].getData(new TextWriter()) }),
    url: async uri => {
      if (!uri) return null;
      if (isRemote(uri)) return remoteUrl(uri);
      const entry = media.get(tail(uri));
      if (!entry) return null;
      const isAudio = /(?:^|\/)(?:audio|audio_files|voice)\//i.test(uri);
      const blob = await entry.getData(new BlobWriter(mimeFor(entry.filename, isAudio)));
      return URL.createObjectURL(blob);
    },
  };
}

export function mergeFolders(a, b) {
  if (!a) return b;
  if (!b) return a;
  const files = {};
  const map = new Map();
  for (const k of Object.keys(a.files)) {
    const dest = putUnique(files, k, a.files[k]);
    map.set(dest, { src: a, key: k });
  }
  for (const k of Object.keys(b.files)) {
    const dest = putUnique(files, k, b.files[k]);
    map.set(dest, { src: b, key: k });
  }
  return {
    files,
    file: n => {
      const ref = map.get(n);
      return ref ? ref.src.file(ref.key) : a.file(n);
    },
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

const isPrefKey = k => PREF_KEYS.has(k) || PREF_PREFIXES.some(p => k.startsWith(p));
const isBlobKey = k => BLOB_PREFIXES.some(p => k.startsWith(p));

export function wsPrefix(id) {
  return id && id !== 'default' ? `ws:${id}:` : '';
}

export function wsKey(key, id) {
  return wsPrefix(id) + key;
}

export function getActiveWs() {
  try { return localStorage.getItem('activeWorkspace') || 'default'; }
  catch { return 'default'; }
}

export function setActiveWs(id) {
  try {
    if (id) localStorage.setItem('activeWorkspace', id);
    else localStorage.removeItem('activeWorkspace');
  } catch { }
}

function hasLegacyPrefs() {
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && isPrefKey(k)) return true;
    }
  } catch { }
  return false;
}

export function getWorkspaces() {
  try {
    const raw = localStorage.getItem('workspaces');
    if (raw) {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    }
    if (hasLegacyPrefs()) {
      return [{ id: 'default', name: 'Main Account', updatedAt: Date.now(), summary: '' }];
    }
    return [];
  } catch {
    return [];
  }
}

export function saveWorkspaces(list) {
  try { localStorage.setItem('workspaces', JSON.stringify(list)); }
  catch { }
}

export function sourceSummary(sources) {
  if (!Array.isArray(sources) || !sources.length) return 'Re-select files to open';
  let dirs = 0;
  let zips = 0;
  for (const src of sources) {
    if (src.kind === 'dir') dirs++;
    else if (src.kind === 'zips' && Array.isArray(src.handles)) zips += src.handles.length;
  }
  if (dirs && zips) return `${dirs} ${dirs === 1 ? 'folder' : 'folders'} · ${zips} ${zips === 1 ? 'ZIP' : 'ZIPs'}`;
  if (dirs) return dirs === 1 ? (sources[0].name || 'Folder') : `${dirs} folders`;
  if (zips) return zips === 1 ? '1 ZIP' : `${zips} ZIPs`;
  return '';
}

function normalizeLegacyHandle(h) {
  if (!h) return null;
  if (h.kind === 'zips' && Array.isArray(h.handles)) return { kind: 'zips', name: h.name || 'ZIP', handles: h.handles };
  if (typeof h.requestPermission === 'function') return { kind: 'dir', name: h.name || 'Folder', handle: h };
  return null;
}

export async function loadWsSources(id) {
  try {
    const saved = await load(`wsHandles:${id}`);
    if (Array.isArray(saved) && saved.length) return saved;
    if (id === 'default') {
      const legacy = normalizeLegacyHandle(await load('folder'));
      return legacy ? [legacy] : [];
    }
  } catch { }
  return [];
}

export async function saveWsSources(id, sources) {
  try {
    const list = Array.isArray(sources) ? sources.filter(Boolean) : [];
    await save(`wsHandles:${id}`, list.length ? list : null);
    if (id === 'default') await save('folder', null).catch(() => { });
  } catch { }
}

async function sameHandle(a, b) {
  if (!a || !b) return false;
  if (a === b) return true;
  if (typeof a.isSameEntry === 'function') {
    try { return await a.isSameEntry(b); }
    catch { return false; }
  }
  return false;
}

export async function appendWsSource(existing, incoming) {
  const base = Array.isArray(existing) ? existing.slice() : [];
  if (!incoming) return base;
  if (incoming.kind === 'dir') {
    for (const s of base) {
      if (s.kind === 'dir' && await sameHandle(s.handle, incoming.handle)) return base;
    }
    base.push(incoming);
    return base;
  }
  if (incoming.kind === 'zips' && Array.isArray(incoming.handles)) {
    const oldHandles = base.filter(s => s.kind === 'zips').flatMap(s => s.handles || []);
    const fresh = [];
    for (const h of incoming.handles) {
      let dup = false;
      for (const o of oldHandles) {
        if (await sameHandle(o, h)) { dup = true; break; }
      }
      if (!dup) fresh.push(h);
    }
    if (fresh.length) {
      base.push({
        kind: 'zips',
        name: fresh.length === 1 ? fresh[0].name : `${fresh.length} ZIPs`,
        handles: fresh,
      });
    }
  }
  return base;
}

export async function openWsSources(sources) {
  let merged = null;
  for (const src of sources) {
    if (src.kind === 'zips' && Array.isArray(src.handles)) {
      const files = [];
      for (const handle of src.handles) {
        const perm = await handle.requestPermission({ mode: 'read' });
        if (perm !== 'granted') {
          const err = new Error('File permission was denied.');
          err.name = 'PermissionDenied';
          throw err;
        }
        files.push(await handle.getFile());
      }
      merged = mergeFolders(merged, await openZips(files));
    } else if (src.kind === 'dir' && src.handle) {
      const perm = await src.handle.requestPermission({ mode: 'read' });
      if (perm !== 'granted') {
        const err = new Error('Folder permission was denied.');
        err.name = 'PermissionDenied';
        throw err;
      }
      merged = mergeFolders(merged, await openFolder(src.handle));
    }
  }
  return merged;
}

export async function deleteWorkspaceData(id) {
  const prefix = wsPrefix(id);
  const toRemove = [];
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (!k) continue;
    if (prefix) {
      if (k.startsWith(prefix)) toRemove.push(k);
    } else if (isPrefKey(k)) {
      toRemove.push(k);
    }
  }
  for (const k of toRemove) localStorage.removeItem(k);
  try {
    const keys = await listKeys();
    for (const k of keys) {
      if (typeof k !== 'string') continue;
      if (prefix) {
        if (k.startsWith(prefix)) await save(k, null);
      } else if (isBlobKey(k)) {
        await save(k, null);
      }
    }
    await save(`wsHandles:${id}`, null);
    if (id === 'default') await save('folder', null);
  } catch { }
}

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

export async function exportSettings(wsId) {
  const prefix = wsPrefix(wsId);
  const prefs = {};
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (!k) continue;
    if (prefix) {
      if (k.startsWith(prefix)) {
        const base = k.slice(prefix.length);
        if (isPrefKey(base)) prefs[base] = localStorage.getItem(k);
      }
    } else if (isPrefKey(k)) {
      prefs[k] = localStorage.getItem(k);
    }
  }
  const images = {};
  try {
    const keys = await listKeys();
    for (const k of keys) {
      if (typeof k !== 'string') continue;
      if (prefix) {
        if (k.startsWith(prefix)) {
          const base = k.slice(prefix.length);
          if (isBlobKey(base)) {
            const blob = await load(k);
            if (blob instanceof Blob) images[base] = await blobToDataUrl(blob);
          }
        }
      } else if (isBlobKey(k)) {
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
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  return Object.keys(prefs).length + Object.keys(images).length;
}

export async function importSettings(file, wsId) {
  const prefix = wsPrefix(wsId);
  const data = JSON.parse(await file.text());
  if (!data || data.app !== 'reread') throw new Error('Not a valid Reread backup file.');
  let count = 0;
  for (const [k, v] of Object.entries(data.prefs || {})) {
    if (isPrefKey(k) && typeof v === 'string') {
      localStorage.setItem(prefix + k, v);
      count++;
    }
  }
  for (const [k, v] of Object.entries(data.images || {})) {
    if (isBlobKey(k) && typeof v === 'string' && v.startsWith('data:image/')) {
      await save(prefix + k, await dataUrlToBlob(v));
      count++;
    }
  }
  return count;
}
