import { BlobReader, BlobWriter, TextReader, TextWriter, ZipReader, ZipWriter, configure } from '@zip.js/zip.js/index-native.cjs';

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

const isChatFile = p => p.toLowerCase().endsWith('.json') || /(?:^|\/)message_\d+\.html?$/i.test(p);

export async function openFolder(root) {
  const json = {}, media = new Map();
  async function walk(dir, path) {
    for await (const [name, h] of dir.entries()) {
      const p = `${path}/${name}`;
      if (h.kind === 'directory') await walk(h, p);
      else if (isChatFile(p)) json[p] = h;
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
    blob: async uri => {
      if (!uri || isRemote(uri)) return null;
      const h = media.get(tail(uri));
      return h ? h.getFile() : null;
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
    if (isChatFile(p)) putUnique(json, p, f);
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
    blob: async uri => {
      if (!uri || isRemote(uri)) return null;
      return media.get(tail(uri)) || null;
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
      if (isChatFile(p)) putUnique(json, p, entry);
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
    blob: async uri => {
      if (!uri || isRemote(uri)) return null;
      const entry = media.get(tail(uri));
      if (!entry) return null;
      const isAudio = /(?:^|\/)(?:audio|audio_files|voice)\//i.test(uri);
      return entry.getData(new BlobWriter(mimeFor(entry.filename, isAudio)));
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
    blob: async uri => (b.blob ? await b.blob(uri) : null) || (a.blob ? await a.blob(uri) : null),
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

function safeName(raw, fallback) {
  const s = (raw || '').replace(/[^\w.-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 48);
  return s || fallback;
}

function extFromMime(type, fallback = 'png') {
  const map = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'image/avif': 'avif', 'image/heic': 'heic' };
  return map[(type || '').toLowerCase()] || fallback;
}

function remapThreadKey(baseKey, idMap) {
  const sep = baseKey.indexOf(':');
  if (sep < 0) return baseKey;
  const field = baseKey.slice(0, sep + 1);
  const rest = baseKey.slice(sep + 1);
  const pIdx = rest.indexOf('::');
  const oldTid = pIdx >= 0 ? rest.slice(0, pIdx) : rest;
  const suffix = pIdx >= 0 ? rest.slice(pIdx) : '';
  const newTid = idMap.get(oldTid);
  return newTid ? `${field}${newTid}${suffix}` : null;
}

export async function restoreVaultBackup(folder, wsId, merge = false) {
  const names = Object.keys(folder?.files || {});
  const backupName = names.find(n => /(?:^|\/)reread-backup\.json$/i.test(n));
  if (!backupName) return 0;
  let data;
  try {
    data = JSON.parse(await folder.file(backupName).async('string'));
  } catch {
    return 0;
  }
  if (!data || data.app !== 'reread-vault') return 0;
  const prefix = wsPrefix(wsId);
  let count = 0;
  for (const [k, v] of Object.entries(data.prefs || {})) {
    if (!isPrefKey(k) || k === 'hiddenChats' || k === 'merges' || typeof v !== 'string') continue;
    const dest = prefix + k;
    if (merge && localStorage.getItem(dest) !== null) continue;
    localStorage.setItem(dest, v);
    count++;
  }
  for (const [k, assetPath] of Object.entries(data.assets || {})) {
    if (!isBlobKey(k) || typeof assetPath !== 'string') continue;
    const dest = prefix + k;
    try {
      if (merge && await load(dest)) continue;
      const blob = folder.blob ? await folder.blob(assetPath) : null;
      if (blob instanceof Blob) {
        await save(dest, blob);
        count++;
      }
    } catch { }
  }
  return count;
}

export async function exportCleanZip({ threads, folder, me, wsId, buildPayload, onProgress }) {
  const filename = `reread-clean-${new Date().toISOString().slice(0, 10)}.zip`;
  let fileWriter = null;
  let blobWriter = null;
  if (typeof window !== 'undefined' && window.showSaveFilePicker) {
    try {
      const handle = await window.showSaveFilePicker({
        suggestedName: filename,
        types: [{ description: 'ZIP archive', accept: { 'application/zip': ['.zip'] } }],
      });
      fileWriter = await handle.createWritable();
    } catch (e) {
      if (e.name === 'AbortError') return { cancelled: true };
      fileWriter = null;
    }
  }
  if (!fileWriter) blobWriter = new BlobWriter('application/zip');
  const writer = new ZipWriter(fileWriter || blobWriter, { zip64: true });
  const idMap = new Map();
  const usedSlugs = new Set();
  const uriTasks = [];
  for (let i = 0; i < threads.length; i++) {
    const t = threads[i];
    const rawSlug = t.id.replace(/\\/g, '/').split('/').filter(Boolean).pop() || `chat_${i + 1}`;
    const base = safeName(rawSlug, `chat_${i + 1}`);
    let slug = base;
    let n = 2;
    while (usedSlugs.has(slug)) slug = `${base}_${n++}`;
    usedSlugs.add(slug);
    idMap.set(t.id, `messages/inbox/${slug}`);
    const seen = new Set();
    const queue = (list, subdir) => {
      for (const u of list) {
        if (!u || isRemote(u) || seen.has(u)) continue;
        seen.add(u);
        uriTasks.push({ tid: t.id, uri: u, subdir });
      }
    };
    for (const m of t.messages) {
      queue(m.photos, 'photos');
      queue(m.videos, 'videos');
      queue(m.audio, 'audio');
      queue(m.gifs || [], 'gifs');
      if (m.sticker) queue([m.sticker], 'stickers');
    }
  }

  const prefix = wsPrefix(wsId);
  const prefs = {};
  if (me) prefs.me = me;
  for (let i = 0; i < localStorage.length; i++) {
    const full = localStorage.key(i);
    if (!full) continue;
    let base = full;
    if (prefix) {
      if (!full.startsWith(prefix)) continue;
      base = full.slice(prefix.length);
    } else if (full.startsWith('ws:')) continue;
    if (!PREF_PREFIXES.some(p => base.startsWith(p))) continue;
    const remapped = remapThreadKey(base, idMap);
    if (remapped) prefs[remapped] = localStorage.getItem(full);
  }

  const assets = {};
  const assetEntries = [];
  try {
    const keys = await listKeys();
    for (const full of keys) {
      if (typeof full !== 'string') continue;
      let base = full;
      if (prefix) {
        if (!full.startsWith(prefix)) continue;
        base = full.slice(prefix.length);
      } else if (full.startsWith('ws:')) continue;
      if (!isBlobKey(base)) continue;
      const remapped = remapThreadKey(base, idMap);
      if (!remapped) continue;
      const blob = await load(full);
      if (blob instanceof Blob) {
        const assetPath = `reread_assets/${assetEntries.length + 1}_${safeName(remapped.replace(/:/g, '_'), 'img')}.${extFromMime(blob.type)}`;
        assets[remapped] = assetPath;
        assetEntries.push({ path: assetPath, blob });
      }
    }
  } catch { }

  const total = uriTasks.length + assetEntries.length;
  let done = 0;
  let packed = 0;
  let missing = 0;
  let bytes = 0;
  const fmtBytes = n => (n >= 1024 * 1024 * 1024
    ? `${(n / (1024 * 1024 * 1024)).toFixed(2)} GB`
    : `${Math.max(0.1, n / (1024 * 1024)).toFixed(1)} MB`);
  const perThreadMap = new Map();
  for (const t of threads) perThreadMap.set(t.id, new Map());

  try {
    for (let i = 0; i < uriTasks.length; i++) {
      const item = uriTasks[i];
      done++;
      if (done === 1 || done % 3 === 0 || done === total) {
        onProgress?.(`Packing ${done} / ${total} files · ${fmtBytes(bytes)}`);
      }
      try {
        const b = folder?.blob ? await folder.blob(item.uri) : null;
        if (b instanceof Blob) {
          const newTid = idMap.get(item.tid);
          const origBase = item.uri.replace(/\\/g, '/').split('/').pop() || 'file';
          const zipPath = `${newTid}/${item.subdir}/${i + 1}_${safeName(origBase, 'file')}`;
          await writer.add(zipPath, new BlobReader(b), { level: 0 });
          perThreadMap.get(item.tid).set(item.uri, zipPath);
          bytes += b.size || 0;
          packed++;
        } else {
          missing++;
        }
      } catch {
        missing++;
      }
    }

    for (const a of assetEntries) {
      done++;
      onProgress?.(`Packing ${done} / ${total} files · ${fmtBytes(bytes)}`);
      await writer.add(a.path, new BlobReader(a.blob), { level: 0 });
      bytes += a.blob.size || 0;
      packed++;
    }

    onProgress?.('Finalizing backup ZIP…');
    for (const t of threads) {
      const newTid = idMap.get(t.id);
      const map = perThreadMap.get(t.id);
      const payload = buildPayload(t, t.title, u => (map.has(u) ? map.get(u) : u));
      await writer.add(`${newTid}/message_1.json`, new TextReader(JSON.stringify(payload)), { level: 6 });
    }

    const meta = { app: 'reread-vault', version: 1, exportedAt: Date.now(), prefs, assets };
    await writer.add('reread-backup.json', new TextReader(JSON.stringify(meta)), { level: 6 });
    const outBlob = await writer.close();

    if (blobWriter && outBlob) {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(outBlob);
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    }
    return { chats: threads.length, files: packed, missing, bytes, cancelled: false };
  } catch (e) {
    if (fileWriter) {
      try { await fileWriter.abort?.(); } catch { }
    }
    throw e;
  }
}
