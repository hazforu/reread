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
