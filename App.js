import { createElement as h, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Image, Pressable, ScrollView, Text, TextInput, View, useWindowDimensions } from 'react-native';
import Chat, { Avatar, useSaved } from './Chat';
import {
  appendWsSource,
  deleteWorkspaceData,
  exportCleanZip,
  exportSettings,
  getActiveWs,
  getWorkspaces,
  hashPin,
  importSettings,
  load,
  loadWsSources,
  mergeFolders,
  openFileList,
  openFolder,
  openWsSources,
  openZips,
  restoreVaultBackup,
  save,
  saveWorkspaces,
  saveWsSources,
  setActiveWs,
  sourceSummary,
  wsKey,
} from './files';
import { buildThreadPayload, chatTitle, giphyInfo, guessMe, profileKey, readExport, realPeople } from './parse';
import useBack from './useBack';
import Icon from './Icon';
import s from './styles';

function injectWebStyles() {
  if (typeof document === 'undefined' || document.getElementById('reread-styles')) return;
  if (!document.querySelector('meta[name="theme-color"]')) {
    const meta = document.createElement('meta');
    meta.name = 'theme-color';
    meta.content = '#090b0e';
    document.head.appendChild(meta);
  }
  const style = document.createElement('style');
  style.id = 'reread-styles';
  style.textContent = `
    html { -webkit-text-size-adjust: 100%; text-size-adjust: 100%; overscroll-behavior-x: contain; }
    html, body, #root { height: 100%; margin: 0; overflow-x: hidden; background: #090b0e; color: #f3f5f7; -webkit-font-smoothing: antialiased; overscroll-behavior-y: contain; }
    * { box-sizing: border-box; scrollbar-width: thin; scrollbar-color: #2f2f33 transparent; -webkit-tap-highlight-color: transparent; touch-action: manipulation; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
    input, textarea { user-select: text; -webkit-user-select: text; -webkit-touch-callout: default; }
    img, svg, a { -webkit-user-drag: none; user-drag: none; }
    [role="button"] { cursor: pointer; transition: opacity 120ms ease, background-color 120ms ease; }
    [role="button"]:focus:not(:focus-visible) { outline: none; }
    [role="button"]:focus-visible { outline: 2px solid rgba(0, 149, 246, 0.72); outline-offset: 2px; }
    @media (hover: hover) and (pointer: fine) {
      [data-selectable="1"] { user-select: text; -webkit-user-select: text; -webkit-touch-callout: default; cursor: text; }
      [role="button"]:active { opacity: 0.78; }
    }
    *::-webkit-scrollbar { width: 6px; height: 6px; }
    *::-webkit-scrollbar-track { background: transparent; }
    *::-webkit-scrollbar-thumb { background: #2f2f33; border-radius: 999px; }
    *::-webkit-scrollbar-thumb:hover { background: #48484a; }
    ::selection { background: rgba(0, 149, 246, 0.4); color: #ffffff; }
    [data-swipe-time="1"] { opacity: var(--ro, 0); transition: var(--rt, opacity 200ms ease-out); }
    [data-swipe-row="1"] { transform: translateX(var(--rx, 0px)); transition: var(--rxt, transform 220ms cubic-bezier(0.22, 1, 0.36, 1)); }
  `;
  document.head.appendChild(style);
}

function shortTime(at) {
  if (!at) return '';
  const diff = Date.now() - at;
  if (diff >= 0 && diff < 60_000) return 'now';
  if (diff >= 0 && diff < 3_600_000) return `${Math.floor(diff / 60_000)}m`;
  if (diff >= 0 && diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h`;
  if (diff >= 0 && diff < 604_800_000) return `${Math.floor(diff / 86_400_000)}d`;
  return new Date(at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function fullDay(at) {
  return new Date(at).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

function previewText(thread, me) {
  const m = thread.messages.at(-1);
  if (!m) return 'No messages';
  const inChat = thread.people.includes(me);
  const prefix = inChat ? (m.from === me ? 'You: ' : '') : (m.from ? `${m.from}: ` : '');
  if (m.text) return prefix + m.text;
  if (m.photos.length > 1) return `${prefix}Sent ${m.photos.length} photos`;
  if (m.photos.length === 1) return `${prefix}Sent a photo`;
  if (m.videos.length) return `${prefix}Sent a video`;
  if (m.audio.length) return `${prefix}Sent a voice message`;
  if (m.gifs?.length) return `${prefix}Sent a GIF`;
  if (m.sticker) return `${prefix}Sent a sticker`;
  if (typeof m.callDuration === 'number') return m.callDuration > 0 ? 'Audio call' : 'Missed call';
  if (m.link) {
    const gif = giphyInfo(m.link);
    if (gif) return `${prefix}Sent a ${gif.isSticker ? 'sticker' : 'GIF'}`;
  }
  if (/instagram\.com\/(?:[^/]+\/)?reel\//.test(m.link)) return `${prefix}Sent a reel`;
  if (/instagram\.com\/(?:[^/]+\/)?(p|tv)\//.test(m.link)) return `${prefix}Sent a post`;
  if (m.link) return `${prefix}Sent a link`;
  return `${prefix}Attachment`;
}

function HighlightText({ text, query, style, inline }) {
  const q = query.trim();
  const idx = q ? text.toLowerCase().indexOf(q.toLowerCase()) : -1;
  if (idx < 0) return inline ? text : <Text style={style} numberOfLines={2}>{text}</Text>;
  const body = (
    <>
      {text.slice(0, idx)}
      <Text style={s.hitMatch}>{text.slice(idx, idx + q.length)}</Text>
      {text.slice(idx + q.length)}
    </>
  );
  return inline ? body : <Text style={style} numberOfLines={2}>{body}</Text>;
}

function AccountOptionRow({ name, sub, active, avatarKey, onPress }) {
  const [avatar] = useSaved(avatarKey || '');
  return (
    <Pressable style={[s.accountRow, active && s.accountRowOn]} onPress={onPress}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Avatar uri={avatar} name={name} size={36} />
        <View>
          <Text style={s.accountName}>{name}</Text>
          <Text style={s.settingsSub}>{sub}</Text>
        </View>
      </View>
      {active && <Icon name="check" size={18} color="#0095f6" strokeWidth={2.5} />}
    </Pressable>
  );
}

function NoteBubble({ thread, me, wsId, onPress }) {
  const [avatar] = useSaved(wsKey('avatar:' + profileKey(thread, me), wsId));
  const name = chatTitle(thread, me, wsId);
  return (
    <Pressable style={s.noteItem} onPress={onPress}>
      <View style={s.noteRing}>
        <Avatar uri={avatar} name={name} size={56} />
      </View>
      <Text style={s.noteLabel} numberOfLines={1}>{name}</Text>
    </Pressable>
  );
}

function ThreadRow({ thread, me, wsId, selecting, selected, onPress, onLongPress }) {
  const [avatar] = useSaved(wsKey('avatar:' + profileKey(thread, me), wsId));
  const [hover, setHover] = useState(false);
  const name = chatTitle(thread, me, wsId);
  const lastAt = thread.messages.at(-1)?.at;
  return (
    <Pressable
      style={[s.threadRow, hover && !selected && s.threadRowHover, selected && s.threadRowSelected]}
      delayLongPress={360}
      onHoverIn={() => setHover(true)}
      onHoverOut={() => setHover(false)}
      onPress={onPress}
      onLongPress={onLongPress}
    >
      {selecting && (
        <View style={[s.selectDot, selected && s.selectDotOn]}>
          {selected && <Icon name="check" size={14} color="#ffffff" strokeWidth={2.8} />}
        </View>
      )}
      <Avatar uri={avatar} name={name} size={56} />
      <View style={s.threadBody}>
        <Text style={s.threadName} numberOfLines={1}>{name}</Text>
        <View style={s.threadPreviewRow}>
          <Text style={s.threadPreview} numberOfLines={1}>{previewText(thread, me)}</Text>
          {!!lastAt && <Text style={s.threadTime}>· {shortTime(lastAt)}</Text>}
        </View>
      </View>
    </Pressable>
  );
}

function hitSnippet(m) {
  if (m.text) return m.text;
  if (m.photos.length > 1) return `${m.photos.length} photos`;
  if (m.photos.length === 1) return 'Photo';
  if (m.videos.length) return 'Video';
  if (m.audio.length) return 'Voice message';
  if (m.gifs?.length) return 'GIF';
  if (m.sticker) return 'Sticker';
  if (typeof m.callDuration === 'number') return m.callDuration > 0 ? 'Audio call' : 'Missed call';
  if (m.link) {
    const gif = giphyInfo(m.link);
    if (gif) return gif.isSticker ? 'Sticker' : 'GIF';
  }
  if (/instagram\.com\/(?:[^/]+\/)?reel\//.test(m.link)) return 'Reel';
  if (/instagram\.com\/(?:[^/]+\/)?(p|tv)\//.test(m.link)) return 'Post';
  if (m.link) return 'Link';
  return 'Attachment';
}

function MessageHitRow({ hit, me, wsId, query, onPress }) {
  const [avatar] = useSaved(wsKey('avatar:' + profileKey(hit.thread, me), wsId));
  const chatName = chatTitle(hit.thread, me, wsId);
  const inChat = hit.thread.people.includes(me);
  const fromLabel = inChat
    ? (hit.msg.from === me ? 'You' : (hit.thread.people.length > 2 ? hit.msg.from : ''))
    : hit.msg.from;
  const snippet = hitSnippet(hit.msg);
  return (
    <Pressable style={s.hitRow} onPress={onPress}>
      <Avatar uri={avatar} name={chatName} size={42} />
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
          <Text style={s.threadName} numberOfLines={1}>{chatName}</Text>
          <Text style={s.muted}>{fullDay(hit.msg.at)}</Text>
        </View>
        {hit.msg.text ? (
          <Text style={s.threadPreview} numberOfLines={2}>
            {fromLabel ? `${fromLabel}: ` : ''}
            <HighlightText text={snippet} query={query} style={s.threadPreview} inline />
          </Text>
        ) : (
          <Text style={s.threadPreview} numberOfLines={2}>
            {fromLabel ? `${fromLabel}: ` : ''}{snippet}
          </Text>
        )}
      </View>
    </Pressable>
  );
}

function PinScreen({ title, subtitle, onComplete, onCancel }) {
  const [digits, setDigits] = useState('');
  const [error, setError] = useState('');
  const busyRef = useRef(false);
  const timerRef = useRef(null);
  const digitsRef = useRef('');
  digitsRef.current = digits;

  useEffect(() => () => {
    if (timerRef.current) clearTimeout(timerRef.current);
  }, []);

  const press = async d => {
    if (busyRef.current || digitsRef.current.length >= 4) return;
    setError('');
    const next = digitsRef.current + d;
    digitsRef.current = next;
    setDigits(next);
    if (next.length === 4) {
      busyRef.current = true;
      let ok = false;
      try {
        ok = await onComplete(next);
      } catch {
        ok = false;
      }
      if (!ok) {
        setError('Incorrect passcode');
        timerRef.current = setTimeout(() => {
          timerRef.current = null;
          digitsRef.current = '';
          setDigits('');
          busyRef.current = false;
        }, 280);
      } else {
        busyRef.current = false;
      }
    }
  };

  const pressRef = useRef(press);
  pressRef.current = press;
  const cancelRef = useRef(onCancel);
  cancelRef.current = onCancel;

  useEffect(() => {
    const onKey = e => {
      if (/^[0-9]$/.test(e.key)) pressRef.current(e.key);
      else if (e.key === 'Backspace' && !busyRef.current) setDigits(d => d.slice(0, -1));
      else if (e.key === 'Escape' && cancelRef.current) cancelRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'back'];

  return (
    <View style={s.lockScreen}>
      <Image source={require('./assets/icon.png')} style={[s.logoRing, { width: 58, height: 58, borderRadius: 18 }]} />
      <Text style={s.lockTitle}>{title}</Text>
      {!!subtitle && <Text style={s.lockSub}>{subtitle}</Text>}
      <View style={s.pinDots}>
        {[0, 1, 2, 3].map(i => (
          <View key={i} style={[s.pinDot, i < digits.length && s.pinDotOn, !!error && s.pinDotErr]} />
        ))}
      </View>
      <Text style={s.lockErr}>{error}</Text>
      <View style={s.keypad}>
        {keys.map((k, idx) => {
          if (!k) return <View key={idx} style={s.keySpacer} />;
          if (k === 'back') {
            return (
              <Pressable key={k} style={s.keyBtn} onPress={() => setDigits(d => d.slice(0, -1))}>
                <Icon name="backspace" size={22} color="#f3f5f7" />
              </Pressable>
            );
          }
          return (
            <Pressable key={k} style={s.keyBtn} onPress={() => press(k)}>
              <Text style={s.keyText}>{k}</Text>
            </Pressable>
          );
        })}
      </View>
      {onCancel && (
        <Pressable onPress={onCancel}>
          <Text style={s.lockCancel}>Cancel</Text>
        </Pressable>
      )}
    </View>
  );
}

function readList(key) {
  try {
    const raw = localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function makeWsId() {
  return 'ws_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
}

function wsLabelFrom(source, fallback) {
  if (source?.name) return source.name.replace(/\.zip$/i, '');
  return fallback || 'Saved Account';
}

export default function App() {
  const { width } = useWindowDimensions();
  const [wsList, setWsList] = useState(() => getWorkspaces());
  const [wsId, setWsId] = useState(() => getActiveWs());
  const [wsSwitcher, setWsSwitcher] = useState(false);
  const [editingWsId, setEditingWsId] = useState('');
  const [editingName, setEditingName] = useState('');
  const [pendingWsId, setPendingWsId] = useState('');
  const [deleteWs, setDeleteWs] = useState(null);
  const [data, setData] = useState(null);
  const [open, setOpen] = useState(null);
  const [status, setStatus] = useState('');
  const [query, setQuery] = useState('');
  const [searchDate, setSearchDate] = useState('');
  const [searchSort, setSearchSort] = useState('new');
  const [picker, setPicker] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsMsg, setSettingsMsg] = useState('');
  const [exportingZip, setExportingZip] = useState(false);
  const [rev, setRev] = useState(0);
  const [hidden, setHidden] = useState(() => readList(wsKey('hiddenChats', getActiveWs())));
  const [merges, setMerges] = useState(() => readList(wsKey('merges', getActiveWs())));
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [pinHash, setPinHash] = useState(() => localStorage.getItem('appPin') || '');
  const [locked, setLocked] = useState(() => !!localStorage.getItem('appPin'));
  const [pinSetup, setPinSetup] = useState(false);
  const selecting = selectedIds.size > 0;
  const activeWs = wsList.find(w => w.id === wsId) || null;
  const k = name => wsKey(name, wsId);

  useBack(!!open, () => { setOpen(null); setRev(r => r + 1); });
  useBack(selecting, () => setSelectedIds(new Set()));
  useBack(picker, () => setPicker(false));
  useBack(wsSwitcher, () => { setWsSwitcher(false); setEditingWsId(''); });
  useBack(!!deleteWs, () => setDeleteWs(null));
  useBack(settingsOpen, () => setSettingsOpen(false));
  useBack(pinSetup, () => setPinSetup(false));

  useEffect(() => {
    injectWebStyles();
    const onCtx = e => {
      if (e.target?.closest?.('input, textarea, video')) return;
      if (window.matchMedia?.('(pointer: coarse)').matches) e.preventDefault();
    };
    window.addEventListener('contextmenu', onCtx);
    loadWsSources('default').then(sources => {
      if (!sources.length) return;
      setWsList(prev => {
        if (prev.some(w => w.id === 'default')) {
          const next = prev.map(w => (w.id === 'default' && !w.summary ? { ...w, summary: sourceSummary(sources) } : w));
          saveWorkspaces(next);
          return next;
        }
        if (prev.length) return prev;
        const name = (sources[0].name || 'Main Account').replace(/\.zip$/i, '');
        const next = [{ id: 'default', name, updatedAt: Date.now(), summary: sourceSummary(sources) }];
        saveWorkspaces(next);
        return next;
      });
    }).catch(() => { });
    return () => window.removeEventListener('contextmenu', onCtx);
  }, []);

  const updateWsMeta = (id, patch) => {
    setWsList(prev => {
      const next = prev.map(w => (w.id === id ? { ...w, ...patch } : w));
      saveWorkspaces(next);
      return next;
    });
  };

  const upsertWorkspace = async (id, name, source, isAdd) => {
    const existing = isAdd ? await loadWsSources(id) : [];
    const nextSources = source ? await appendWsSource(existing, source) : existing;
    if (source || !isAdd) await saveWsSources(id, nextSources);
    const summary = sourceSummary(nextSources);
    const now = Date.now();
    setWsList(prev => {
      const found = prev.some(w => w.id === id);
      const next = found
        ? prev.map(w => (w.id === id ? { ...w, updatedAt: now, summary } : w))
        : [{ id, name, updatedAt: now, summary }, ...prev];
      next.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
      saveWorkspaces(next);
      return next;
    });
  };

  const startRename = ws => {
    setEditingWsId(ws.id);
    setEditingName(ws.name);
  };

  const commitRename = () => {
    const trimmed = editingName.trim();
    if (editingWsId && trimmed) updateWsMeta(editingWsId, { name: trimmed });
    setEditingWsId('');
    setEditingName('');
  };

  const paint = () => new Promise(r => setTimeout(r, 16));

  const removeWorkspace = async id => {
    setWsSwitcher(false);
    setSettingsOpen(false);
    setStatus('Removing saved account…');
    await paint();
    try {
      await deleteWorkspaceData(id);
      const next = wsList.filter(w => w.id !== id);
      saveWorkspaces(next);
      setWsList(next);
      if (editingWsId === id) setEditingWsId('');
      if (pendingWsId === id) setPendingWsId('');
      if (wsId === id) {
        const fallback = next[0]?.id || 'default';
        setActiveWs(fallback);
        setWsId(fallback);
        setHidden(readList(wsKey('hiddenChats', fallback)));
        setMerges(readList(wsKey('merges', fallback)));
        if (data) {
          setOpen(null);
          setData(null);
          setQuery('');
          setSearchDate('');
          setSelectedIds(new Set());
        }
      }
      setStatus('');
    } catch (e) {
      setStatus('Could not remove account. ' + e.message);
    }
  };

  useEffect(() => {
    if (!selecting) return;
    const onKey = e => { if (e.key === 'Escape') setSelectedIds(new Set()); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selecting]);

  const toggleSelect = id => {
    if (typeof window !== 'undefined') window.getSelection?.()?.removeAllRanges?.();
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const hideSelected = () => {
    const next = [...new Set([...hidden, ...selectedIds])];
    localStorage.setItem(k('hiddenChats'), JSON.stringify(next));
    setHidden(next);
    setSelectedIds(new Set());
  };

  const mergeSelected = async () => {
    if (!data || selectedIds.size < 2) return;
    setStatus(`Merging ${selectedIds.size} chats…`);
    await paint();
    try {
      const ids = [...selectedIds];
      const targetId = ids[0];
      const newPairs = ids.slice(1).map(src => [targetId, src]);
      const nextMerges = [...merges, ...newPairs];
      localStorage.setItem(k('merges'), JSON.stringify(nextMerges));
      setMerges(nextMerges);
      const threads = await readExport(data.folder, nextMerges);
      setData({ ...data, threads });
      setSelectedIds(new Set());
      setStatus('');
    } catch (e) {
      setStatus('Could not merge chats. ' + e.message);
    }
  };

  const migrateProfiles = async (threads, me, targetWsId) => {
    const flag = wsKey('profileMig', targetWsId);
    if (localStorage.getItem(flag)) return;
    for (const t of threads) {
      const pk = profileKey(t, me);
      if (!pk || pk === t.id) continue;
      for (const field of ['nick:', 'user:']) {
        const oldKey = wsKey(field + t.id, targetWsId);
        const newKey = wsKey(field + pk, targetWsId);
        const val = localStorage.getItem(oldKey);
        if (val && localStorage.getItem(newKey) === null) localStorage.setItem(newKey, val);
      }
      try {
        const oldAv = wsKey('avatar:' + t.id, targetWsId);
        const newAv = wsKey('avatar:' + pk, targetWsId);
        const existingNew = await load(newAv);
        if (!existingNew) {
          const blob = await load(oldAv);
          if (blob) await save(newAv, blob);
        }
      } catch { }
    }
    localStorage.setItem(flag, '1');
  };

  const applyFolder = async (incoming, merge = false, targetWsId = wsId, nextMerges) => {
    const mergesToUse = nextMerges !== undefined ? nextMerges : readList(wsKey('merges', targetWsId));
    const folder = merge && data ? mergeFolders(data.folder, incoming) : incoming;
    const threads = await readExport(folder, mergesToUse, msg => setStatus(msg));
    if (!threads.length) {
      setStatus('No chats found. Pick an Instagram JSON or HTML export folder or ZIP.');
      return false;
    }
    const restoredCount = await restoreVaultBackup(incoming, targetWsId, true);
    const names = [...new Set(threads.flatMap(t => t.people))];
    const savedMe = localStorage.getItem(wsKey('me', targetWsId));
    const suggested = guessMe(threads);
    const nextMe = names.includes(savedMe) ? savedMe : suggested;
    await migrateProfiles(threads, nextMe, targetWsId);
    setActiveWs(targetWsId);
    setWsId(targetWsId);
    setHidden(readList(wsKey('hiddenChats', targetWsId)));
    setMerges(mergesToUse);
    if (restoredCount > 0) setRev(r => r + 1);
    if (!merge) {
      setOpen(null);
      setQuery('');
      setSearchDate('');
      setSelectedIds(new Set());
      setPendingWsId('');
    }
    setSettingsOpen(false);
    setWsSwitcher(false);
    setData({ folder, threads, me: nextMe });
    setStatus('');
    return true;
  };

  const mergeChats = async (targetId, sourceId) => {
    if (!data) return;
    setStatus('Merging chats…');
    await paint();
    try {
      const nextMerges = [...merges, [targetId, sourceId]];
      localStorage.setItem(k('merges'), JSON.stringify(nextMerges));
      setMerges(nextMerges);
      const threads = await readExport(data.folder, nextMerges);
      const nextThread = threads.find(t => t.id === targetId) || null;
      setData({ ...data, threads });
      setOpen(nextThread ? { thread: nextThread, jump: -1 } : null);
      setStatus('');
    } catch (e) {
      setStatus('Could not merge chats. ' + e.message);
    }
  };

  const hideChat = id => {
    const next = [...new Set([...hidden, id])];
    localStorage.setItem(k('hiddenChats'), JSON.stringify(next));
    setHidden(next);
    setOpen(null);
  };

  const restoreHidden = () => {
    localStorage.removeItem(k('hiddenChats'));
    setHidden([]);
    setSettingsMsg('Hidden chats restored');
  };

  const undoMerges = async () => {
    setSettingsOpen(false);
    setStatus('Splitting merged chats…');
    await paint();
    try {
      localStorage.removeItem(k('merges'));
      setMerges([]);
      if (data) {
        const threads = await readExport(data.folder, []);
        setOpen(null);
        setData({ ...data, threads });
      }
      setStatus('');
      setSettingsMsg('Merged chats split back apart');
    } catch (e) {
      setStatus('Undo failed: ' + e.message);
    }
  };

  const pickFiles = ({ accept, directory }) => new Promise(resolve => {
    const input = document.createElement('input');
    input.type = 'file';
    input.multiple = true;
    if (accept) input.accept = accept;
    if (directory) input.webkitdirectory = true;
    input.onchange = () => resolve(input.files?.length ? input.files : null);
    input.click();
  });

  const guard = fn => () => fn().catch(e => {
    if (e.name === 'AbortError') setStatus('');
    else setStatus('Could not open the export. ' + e.message);
  });

  const choose = guard(async () => {
    const merge = !!data;
    const targetId = merge ? wsId : (pendingWsId || makeWsId());
    const useExisting = merge || !!pendingWsId;
    if (window.showDirectoryPicker) {
      const root = await window.showDirectoryPicker();
      setSettingsOpen(false);
      setStatus(merge ? 'Adding chats…' : 'Reading your chats…');
      await paint();
      const ok = await applyFolder(await openFolder(root), merge, targetId);
      if (ok) {
        const src = { kind: 'dir', name: root.name || 'Folder', handle: root };
        await upsertWorkspace(targetId, wsLabelFrom(src, 'Folder'), src, useExisting);
      }
      return;
    }
    const list = await pickFiles({ directory: true });
    if (!list) return;
    setSettingsOpen(false);
    setStatus(merge ? 'Adding chats…' : 'Reading your chats…');
    await paint();
    const ok = await applyFolder(await openFileList(list), merge, targetId);
    if (ok) {
      const firstDir = (list[0]?.webkitRelativePath || '').split('/')[0] || 'Folder';
      await upsertWorkspace(targetId, firstDir, null, useExisting);
    }
  });

  const chooseZip = guard(async () => {
    const merge = !!data;
    const targetId = merge ? wsId : (pendingWsId || makeWsId());
    const useExisting = merge || !!pendingWsId;
    let handles = null;
    if (window.showOpenFilePicker) {
      try {
        handles = await window.showOpenFilePicker({
          multiple: true,
          types: [{ description: 'ZIP archives', accept: { 'application/zip': ['.zip'] } }],
        });
      } catch (e) {
        if (e.name === 'AbortError') return;
        handles = null;
      }
    }
    if (handles) {
      if (!handles.length) return;
      setSettingsOpen(false);
      setStatus(merge ? 'Adding ZIP archive…' : 'Opening ZIP archive…');
      await paint();
      const files = await Promise.all(handles.map(f => f.getFile()));
      const ok = await applyFolder(await openZips(files), merge, targetId);
      if (ok) {
        const src = {
          kind: 'zips',
          name: handles.length === 1 ? handles[0].name : `${handles.length} ZIPs`,
          handles,
        };
        await upsertWorkspace(targetId, wsLabelFrom(src, 'ZIP Export'), src, useExisting);
      }
      return;
    }
    const list = await pickFiles({ accept: '.zip,application/zip' });
    if (!list) return;
    setSettingsOpen(false);
    setStatus(merge ? 'Adding ZIP archive…' : 'Opening ZIP archive…');
    await paint();
    const ok = await applyFolder(await openZips(list), merge, targetId);
    if (ok) {
      const label = list.length === 1 ? list[0].name.replace(/\.zip$/i, '') : `${list.length} ZIPs`;
      await upsertWorkspace(targetId, label, null, useExisting);
    }
  });

  const openWorkspace = async ws => {
    try {
      const sources = await loadWsSources(ws.id);
      if (!sources.length) {
        setPendingWsId(ws.id);
        setWsSwitcher(false);
        setSettingsOpen(false);
        setOpen(null);
        setData(null);
        setStatus(`Select the folder or ZIP(s) to open "${ws.name}" — your edits are saved.`);
        return;
      }
      setWsSwitcher(false);
      setSettingsOpen(false);
      setStatus(`Opening ${ws.name}…`);
      await paint();
      const folder = await openWsSources(sources);
      if (!folder) { setStatus(''); return; }
      const ok = await applyFolder(folder, false, ws.id);
      if (ok) updateWsMeta(ws.id, { updatedAt: Date.now(), summary: sourceSummary(sources) });
    } catch (e) {
      if (e.name === 'AbortError') { setStatus(''); return; }
      if (e.name === 'PermissionDenied') {
        setStatus(e.message);
        return;
      }
      if (
        e.name === 'NotFoundError' ||
        e.name === 'InvalidStateError' ||
        e.name === 'TypeError' ||
        /not be found/i.test(e.message || '')
      ) {
        await saveWsSources(ws.id, []);
        updateWsMeta(ws.id, { summary: sourceSummary([]) });
        setPendingWsId(ws.id);
        setWsSwitcher(false);
        setSettingsOpen(false);
        setOpen(null);
        setData(null);
        setStatus(`Files for "${ws.name}" were moved or deleted. Pick them again — your edits are saved.`);
        return;
      }
      setStatus('Could not open the export. ' + e.message);
    }
  };

  const handleCleanZip = async () => {
    if (!data || exportingZip) return;
    if (!visibleThreads.length) {
      setSettingsMsg('No visible chats to export');
      return;
    }
    setSettingsOpen(false);
    setExportingZip(true);
    setSettingsMsg('Preparing clean backup ZIP…');
    await paint();
    try {
      const res = await exportCleanZip({
        threads: visibleThreads,
        folder: data.folder,
        me: data.me,
        wsId,
        buildPayload: buildThreadPayload,
        onProgress: msg => setSettingsMsg(msg),
      });
      if (res.cancelled) {
        setSettingsMsg('');
      } else {
        const sizeNote = res.bytes >= 1024 * 1024 * 1024
          ? `${(res.bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`
          : `${Math.max(0.1, (res.bytes || 0) / (1024 * 1024)).toFixed(1)} MB`;
        const missNote = res.missing ? ` (${res.missing} missing skipped)` : '';
        setSettingsMsg(`Saved full ZIP (${sizeNote}) · ${res.chats} ${res.chats === 1 ? 'chat' : 'chats'}, ${res.files} files${missNote}`);
        setSettingsOpen(true);
      }
    } catch (e) {
      setStatus('Clean ZIP export failed: ' + e.message);
      setSettingsMsg('');
    } finally {
      setExportingZip(false);
    }
  };

  const handleBackup = async () => {
    try {
      const n = await exportSettings(wsId);
      setSettingsMsg(`Saved ${n} items to backup file`);
    } catch (e) {
      setSettingsMsg('Backup failed: ' + e.message);
    }
  };

  const handleRestore = async () => {
    try {
      const list = await pickFiles({ accept: '.json,application/json' });
      if (!list) return;
      setSettingsOpen(false);
      setStatus('Restoring backup…');
      await paint();
      const n = await importSettings(list[0], wsId);
      setHidden(readList(k('hiddenChats')));
      const restoredMerges = readList(k('merges'));
      setMerges(restoredMerges);
      setRev(r => r + 1);
      if (data) {
        const threads = await readExport(data.folder, restoredMerges);
        const savedMe = localStorage.getItem(k('me'));
        const names = [...new Set(threads.flatMap(t => t.people))];
        setData({ ...data, threads, me: savedMe && names.includes(savedMe) ? savedMe : data.me });
      }
      setStatus('');
      setSettingsMsg(`Restored ${n} items`);
      setSettingsOpen(true);
    } catch (e) {
      setStatus('Restore failed: ' + e.message);
    }
  };

  const removePin = () => {
    localStorage.removeItem('appPin');
    setPinHash('');
    setLocked(false);
    setSettingsMsg('Passcode removed');
  };

  const visibleThreads = useMemo(() => {
    if (!data) return [];
    const hiddenSet = new Set(hidden);
    return data.threads.filter(t => !hiddenSet.has(t.id));
  }, [data, hidden]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return visibleThreads;
    return visibleThreads.filter(t => {
      const name = chatTitle(t, data?.me, wsId);
      return name.toLowerCase().includes(q) || t.title.toLowerCase().includes(q);
    });
  }, [visibleThreads, data, wsId, query, rev]);

  const msgHits = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!searchDate && q.length < 2) return [];
    let dayStart = 0;
    let dayEnd = Infinity;
    if (searchDate) {
      const d = new Date(searchDate + 'T00:00:00');
      dayStart = d.getTime();
      if (!Number.isFinite(dayStart)) return [];
      d.setDate(d.getDate() + 1);
      dayEnd = d.getTime();
    }
    const matches = [];
    for (const thread of visibleThreads) {
      const msgs = thread.messages;
      for (let i = 0; i < msgs.length; i++) {
        const m = msgs[i];
        if (m.isSystem) continue;
        if (searchDate && (m.at < dayStart || m.at >= dayEnd)) continue;
        if (q && !m.text.toLowerCase().includes(q)) continue;
        if (!searchDate && !m.text) continue;
        if (
          searchDate &&
          !q &&
          !m.text &&
          !m.photos.length &&
          !m.videos.length &&
          !m.audio.length &&
          !(m.gifs && m.gifs.length) &&
          !m.sticker &&
          typeof m.callDuration !== 'number' &&
          !m.link
        ) continue;
        matches.push({ thread, msg: m, index: i });
      }
    }
    matches.sort((a, b) => (searchSort === 'old' ? a.msg.at - b.msg.at : b.msg.at - a.msg.at));
    return matches.slice(0, 120);
  }, [visibleThreads, query, searchDate, searchSort]);

  const peopleStats = useMemo(() => {
    const counts = new Map();
    for (const t of visibleThreads) {
      for (const p of new Set(realPeople(t.people))) {
        counts.set(p, (counts.get(p) || 0) + 1);
      }
    }
    return [...counts.entries()]
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  }, [visibleThreads]);
  const topPerson = peopleStats[0]?.name || '';

  const busyText = exportingZip
    ? (settingsMsg || 'Preparing clean backup ZIP…')
    : (/^(Reading|Opening|Adding|Merging|Splitting|Restoring|Removing|Preparing|Packing)/.test(status) ? status : '');

  let screen;
  if (locked && pinHash) {
    screen = (
      <PinScreen
        title="Reread is locked"
        subtitle="Enter your 4-digit passcode"
        onComplete={async pin => {
          const h = await hashPin(pin);
          if (h === pinHash) {
            setLocked(false);
            return true;
          }
          return false;
        }}
      />
    );
  } else if (pinSetup) {
    screen = (
      <PinScreen
        title={pinHash ? 'Change passcode' : 'Set a passcode'}
        subtitle="Choose 4 digits to lock this browser"
        onCancel={() => setPinSetup(false)}
        onComplete={async pin => {
          const h = await hashPin(pin);
          localStorage.setItem('appPin', h);
          setPinHash(h);
          setPinSetup(false);
          setSettingsMsg('Passcode enabled');
          return true;
        }}
      />
    );
  } else if (!data) {
    screen = (
      <ScrollView
        style={{
          flex: 1,
          backgroundImage: 'radial-gradient(circle at 50% 24%, rgba(131,58,180,0.20), transparent 46%), radial-gradient(circle at 80% 80%, rgba(55,151,240,0.12), transparent 42%)',
        }}
        contentContainerStyle={s.center}
      >
        <Image source={require('./assets/icon.png')} style={s.logoRing} />
        <Text style={s.hero}>Reread</Text>
        <Text style={s.subtitle}>Reread old or deleted Instagram chats from any JSON export — clean, searchable, and offline.</Text>
        <View style={{ width: '100%', maxWidth: 320, gap: 10, marginTop: 10 }}>
          <Pressable style={s.primaryBtn} onPress={choose}>
            <Icon name="folder" size={18} color="#ffffff" />
            <Text style={s.primaryBtnText}>Choose export folder</Text>
          </Pressable>
          <Pressable style={s.secondaryBtn} onPress={chooseZip}>
            <Icon name="zip" size={18} color="#f3f5f7" />
            <Text style={s.secondaryBtnText}>Import ZIP file(s)</Text>
          </Pressable>
        </View>
        {pendingWsId && (
          <Pressable onPress={() => { setPendingWsId(''); setStatus(''); }}>
            <Text style={[s.wsSub, { color: '#0095f6' }]}>Cancel re-selecting files</Text>
          </Pressable>
        )}
        {!!status && !busyText && (
          <Text style={s.statusText}>{status}</Text>
        )}
        {wsList.length > 0 && (
          <View style={s.wsSection}>
            <Text style={s.wsHeading}>Saved accounts</Text>
            {wsList.map(ws => (
              <View key={ws.id} style={s.wsCard}>
                {editingWsId === ws.id ? (
                  <>
                    <TextInput
                      autoFocus
                      style={s.wsInput}
                      value={editingName}
                      onChangeText={setEditingName}
                      onSubmitEditing={commitRename}
                      placeholder="Account name"
                      placeholderTextColor="#7c8594"
                    />
                    <Pressable style={s.wsIconBtn} onPress={commitRename}>
                      <Icon name="check" size={17} color="#0095f6" strokeWidth={2.4} />
                    </Pressable>
                  </>
                ) : (
                  <>
                    <Pressable
                      style={s.wsCardMain}
                      delayLongPress={420}
                      onPress={() => openWorkspace(ws)}
                      onLongPress={() => setDeleteWs(ws)}
                    >
                      <Avatar name={ws.name} size={34} />
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={s.wsName} numberOfLines={1}>{ws.name}</Text>
                        <Text style={s.wsSub} numberOfLines={1}>{ws.summary || 'Tap to open'}</Text>
                      </View>
                    </Pressable>
                    <Pressable style={s.wsIconBtn} onPress={() => startRename(ws)}>
                      <Icon name="edit" size={15} color="#8f98a6" />
                    </Pressable>
                  </>
                )}
              </View>
            ))}
            <Text style={[s.wsSub, { textAlign: 'center', marginTop: 2, fontSize: 11.5 }]}>Hold an account to delete it</Text>
          </View>
        )}
        <View style={s.stepsCard}>
          {[
            'Get an Instagram export (JSON recommended; HTML supported)',
            'Open the folder, ZIP(s), or a Reread clean backup',
            'Merge, customize, search, and reread privately',
          ].map((label, idx) => (
            <View key={label} style={s.stepRow}>
              <View style={s.stepNum}><Text style={s.stepNumText}>{idx + 1}</Text></View>
              <Text style={s.stepText}>{label}</Text>
            </View>
          ))}
        </View>
        <Text style={s.caption}>100% private · Reads straight from your device</Text>
      </ScrollView>
    );
  } else if (open) {
    screen = (
      <Chat
        key={`${wsId}:${data.me}:${open.thread.id}:${open.thread.messages.length}:${open.jump}:${rev}`}
        thread={open.thread}
        folder={data.folder}
        me={data.me}
        wsId={wsId}
        initialJump={open.jump}
        initialQuery={open.query || ''}
        allThreads={visibleThreads}
        onMerge={sourceId => mergeChats(open.thread.id, sourceId)}
        onHide={() => hideChat(open.thread.id)}
        back={() => { setOpen(null); setRev(r => r + 1); }}
      />
    );
  } else {
    const isSearching = query.trim().length > 0 || !!searchDate;
    screen = (
      <View style={{ flex: 1, backgroundColor: '#0c1014' }}>
        {selecting ? (
          <View style={s.selectHeader}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Pressable style={s.iconBtn} onPress={() => setSelectedIds(new Set())}>
                <Icon name="close" size={21} color="#f3f5f7" />
              </Pressable>
              <Text style={s.selectCount}>{selectedIds.size} selected</Text>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              {selectedIds.size >= 2 && (
                <Pressable style={s.selectActionBtn} onPress={mergeSelected}>
                  <Icon name="link" size={16} color="#0095f6" />
                  <Text style={s.selectActionText}>Merge</Text>
                </Pressable>
              )}
              <Pressable style={s.selectActionBtn} onPress={hideSelected}>
                <Icon name="trash" size={16} color="#ff6b6b" />
                <Text style={[s.selectActionText, { color: '#ff6b6b' }]}>Remove</Text>
              </Pressable>
            </View>
          </View>
        ) : (
          <View style={s.inboxHeader}>
            <Pressable style={s.meBtn} onPress={() => setPicker(true)}>
              <Text style={s.inboxTitle}>{data.me || 'Inbox'}</Text>
              <Icon name="chevronDown" size={18} color="#f3f5f7" />
            </Pressable>
            <View style={s.headerActions}>
              <Pressable style={s.iconBtn} onPress={chooseZip}>
                <Icon name="zip" size={19} color="#f3f5f7" />
              </Pressable>
              <Pressable style={s.iconBtn} onPress={choose}>
                <Icon name="folder" size={20} color="#f3f5f7" />
              </Pressable>
              <Pressable style={s.iconBtn} onPress={() => { setSettingsMsg(''); setSettingsOpen(true); }}>
                <Icon name="settings" size={20} color="#f3f5f7" />
              </Pressable>
            </View>
          </View>
        )}
        {!!status && !busyText && (
          <View style={[s.inboxStatus, s.inboxStatusErr]}>
            <Text style={[s.inboxStatusText, { color: '#ff8a8a' }]}>{status}</Text>
            <Pressable onPress={() => setStatus('')}>
              <Icon name="close" size={14} color="#ff8a8a" />
            </Pressable>
          </View>
        )}
        <View style={s.searchWrap}>
          <Icon name="search" size={16} color="#7c8594" />
          <TextInput
            style={s.searchInput}
            placeholder="Search chats or messages"
            placeholderTextColor="#7c8594"
            value={query}
            onChangeText={setQuery}
          />
          {!!query && (
            <Pressable onPress={() => setQuery('')}>
              <Icon name="close" size={16} color="#7c8594" />
            </Pressable>
          )}
          <View style={s.searchDateIcon}>
            <Icon name="calendar" size={16} color={searchDate ? '#0095f6' : '#7c8594'} />
            {h('input', {
              type: 'date',
              value: searchDate,
              onChange: e => setSearchDate(e.target.value || ''),
              style: {
                position: 'absolute',
                inset: 0,
                opacity: 0,
                width: '100%',
                height: '100%',
                cursor: 'pointer',
                colorScheme: 'dark',
              },
            })}
          </View>
        </View>
        {isSearching && (
          <View style={s.searchFilterRow}>
            <Pressable
              style={[s.filterPill, searchSort === 'old' && s.filterPillOn]}
              onPress={() => setSearchSort(v => (v === 'new' ? 'old' : 'new'))}
            >
              <View style={searchSort === 'old' ? { transform: [{ rotate: '180deg' }] } : null}>
                <Icon name="down" size={13} color={searchSort === 'old' ? '#0095f6' : '#d7dce4'} />
              </View>
              <Text style={[s.filterPillText, searchSort === 'old' && { color: '#0095f6' }]}>
                {searchSort === 'new' ? 'Newest first' : 'Oldest first'}
              </Text>
            </Pressable>
            {!!searchDate && (
              <Pressable style={[s.filterPill, s.filterPillOn]} onPress={() => setSearchDate('')}>
                <Icon name="calendar" size={13} color="#0095f6" />
                <Text style={[s.filterPillText, { color: '#0095f6' }]}>
                  {fullDay(new Date(searchDate + 'T00:00:00').getTime())}
                </Text>
                <Icon name="close" size={13} color="#0095f6" />
              </Pressable>
            )}
          </View>
        )}
        <FlatList
          key={`${wsId}:${rev}`}
          data={searchDate ? [] : filtered}
          keyExtractor={t => t.id}
          ListHeaderComponent={(
            <View>
              {!isSearching && visibleThreads.length > 0 && (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.notesRow}>
                  {visibleThreads.slice(0, 12).map(t => (
                    <NoteBubble key={t.id} thread={t} me={data.me} wsId={wsId} onPress={() => setOpen({ thread: t, jump: -1 })} />
                  ))}
                </ScrollView>
              )}
              {(!searchDate && (filtered.length > 0 || !isSearching)) ? (
                <View style={s.sectionRow}>
                  <Text style={s.sectionTitle}>{isSearching ? 'Chats' : 'Messages'}</Text>
                  <Text style={s.sectionMeta}>{filtered.length} {filtered.length === 1 ? 'chat' : 'chats'}</Text>
                </View>
              ) : null}
            </View>
          )}
          ListEmptyComponent={!isSearching || !msgHits.length ? (
            <View style={s.emptyTab}>
              <Icon name="search" size={30} color="#3a3f47" />
              <Text style={s.dim}>No matches found</Text>
            </View>
          ) : null}
          renderItem={({ item }) => (
            <ThreadRow
              thread={item}
              me={data.me}
              wsId={wsId}
              selecting={selecting}
              selected={selectedIds.has(item.id)}
              onPress={() => (selecting ? toggleSelect(item.id) : setOpen({ thread: item, jump: -1 }))}
              onLongPress={() => toggleSelect(item.id)}
            />
          )}
          ListFooterComponent={isSearching && msgHits.length > 0 ? (
            <View>
              <View style={s.sectionRow}>
                <Text style={s.sectionTitle}>Messages</Text>
                <Text style={s.sectionMeta}>{msgHits.length >= 120 ? '120+' : msgHits.length} found</Text>
              </View>
              {msgHits.map(hit => (
                <MessageHitRow
                  key={`${hit.thread.id}:${hit.index}`}
                  hit={hit}
                  me={data.me}
                  wsId={wsId}
                  query={query}
                  onPress={() => setOpen({ thread: hit.thread, jump: hit.index, query })}
                />
              ))}
            </View>
          ) : null}
          contentContainerStyle={{ paddingBottom: 24 }}
        />
        {picker && (
          <Pressable style={s.pickerBackdrop} onPress={() => setPicker(false)}>
            <Pressable style={s.sheet} onPress={e => e?.stopPropagation?.()}>
              <View style={s.sheetHandle} />
              <Text style={s.sheetTitle}>Which name is you?</Text>
              <Text style={[s.settingsSub, { textAlign: 'center', marginTop: -8 }]}>
                Your messages appear on the right
              </Text>
              <ScrollView style={{ maxHeight: 300 }}>
                {peopleStats.map(({ name, count }) => {
                  const active = name === data.me;
                  const total = visibleThreads.length;
                  const sub = name === topPerson && total > 1
                    ? `In ${count} of ${total} chats · Likely you`
                    : `In ${count} of ${total} ${total === 1 ? 'chat' : 'chats'}`;
                  const pair = name.toLowerCase() !== 'instagram user'
                    ? visibleThreads.find(t => {
                      const humans = realPeople(t.people);
                      return humans.length === 2 && humans.includes(name);
                    })
                    : null;
                  const avatarKey = pair ? wsKey(`avatar:${pair.id}::${name}`, wsId) : '';
                  return (
                    <AccountOptionRow
                      key={name}
                      name={name}
                      sub={sub}
                      active={active}
                      avatarKey={avatarKey}
                      onPress={() => {
                        localStorage.setItem(k('me'), name);
                        setData({ ...data, me: name });
                        setRev(r => r + 1);
                        setPicker(false);
                      }}
                    />
                  );
                })}
              </ScrollView>
            </Pressable>
          </Pressable>
        )}
        {settingsOpen && (
          <Pressable style={s.pickerBackdrop} onPress={() => setSettingsOpen(false)}>
            <Pressable style={[s.sheet, { gap: 0, paddingHorizontal: 20, paddingBottom: 18 }]} onPress={e => e?.stopPropagation?.()}>
              <View style={[s.sheetHandle, { marginBottom: 10 }]} />
              <Text style={[s.sheetTitle, { marginBottom: 8 }]}>Settings</Text>

              <Pressable style={s.settingsRow} onPress={() => { setSettingsOpen(false); setWsSwitcher(true); }}>
                <View style={s.settingsLeft}>
                  <Icon name="person" size={19} color="#b4bac4" />
                  <Text style={s.settingsTitle}>Account</Text>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Text style={s.settingsVal} numberOfLines={1}>{activeWs?.name || 'Saved'}</Text>
                  <Icon name="chevronRight" size={16} color="#5e6775" />
                </View>
              </Pressable>

              <View style={s.settingsRow}>
                <Pressable style={s.settingsLeft} onPress={() => { setSettingsOpen(false); setPinSetup(true); }}>
                  <Icon name="lock" size={19} color="#b4bac4" />
                  <Text style={s.settingsTitle}>Passcode lock</Text>
                </Pressable>
                {pinHash ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                    <Pressable onPress={() => { setSettingsOpen(false); setLocked(true); }}>
                      <Text style={[s.settingsLink, { color: '#0095f6' }]}>Lock</Text>
                    </Pressable>
                    <Text style={{ color: '#474f5c' }}>·</Text>
                    <Pressable onPress={removePin}>
                      <Text style={[s.settingsLink, { color: '#8f98a6' }]}>Off</Text>
                    </Pressable>
                  </View>
                ) : (
                  <Pressable onPress={() => { setSettingsOpen(false); setPinSetup(true); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Text style={s.settingsVal}>Off</Text>
                    <Icon name="chevronRight" size={16} color="#5e6775" />
                  </Pressable>
                )}
              </View>

              {(merges.length > 0 || hidden.length > 0) && (
                <>
                  <View style={s.settingsSep} />
                  {merges.length > 0 && (
                    <Pressable style={s.settingsRow} onPress={undoMerges}>
                      <View style={s.settingsLeft}>
                        <Icon name="link" size={19} color="#b4bac4" />
                        <Text style={s.settingsTitle}>Undo merges</Text>
                      </View>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <Text style={s.settingsVal}>{merges.length}</Text>
                        <Icon name="chevronRight" size={16} color="#5e6775" />
                      </View>
                    </Pressable>
                  )}
                  {hidden.length > 0 && (
                    <Pressable style={s.settingsRow} onPress={restoreHidden}>
                      <View style={s.settingsLeft}>
                        <Icon name="back" size={19} color="#b4bac4" />
                        <Text style={s.settingsTitle}>Restore hidden chats</Text>
                      </View>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <Text style={s.settingsVal}>{hidden.length}</Text>
                        <Icon name="chevronRight" size={16} color="#5e6775" />
                      </View>
                    </Pressable>
                  )}
                </>
              )}

              <View style={s.settingsSep} />

              <Pressable style={s.settingsRow} onPress={handleCleanZip} disabled={exportingZip}>
                <View style={s.settingsLeft}>
                  <Icon name="zip" size={19} color="#b4bac4" />
                  <Text style={s.settingsTitle}>{exportingZip ? 'Exporting backup…' : 'Export full backup'}</Text>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Text style={s.settingsVal}>ZIP</Text>
                  <Icon name="chevronRight" size={16} color="#5e6775" />
                </View>
              </Pressable>

              <View style={s.settingsRow}>
                <View style={s.settingsLeft}>
                  <Icon name="download" size={19} color="#b4bac4" />
                  <Text style={s.settingsTitle}>Settings JSON</Text>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <Pressable onPress={handleBackup}>
                    <Text style={s.settingsLink}>Export</Text>
                  </Pressable>
                  <Text style={{ color: '#474f5c' }}>·</Text>
                  <Pressable onPress={handleRestore}>
                    <Text style={s.settingsLink}>Import</Text>
                  </Pressable>
                </View>
              </View>

              <View style={s.settingsSep} />

              <Pressable
                style={s.settingsRow}
                onPress={() => { setSettingsOpen(false); setOpen(null); setData(null); setQuery(''); setSearchDate(''); setSelectedIds(new Set()); setPendingWsId(''); setStatus(''); }}
              >
                <Text style={[s.settingsTitle, { color: '#ef6a6a' }]}>Close chats</Text>
              </Pressable>

              {!!settingsMsg && <Text style={s.settingsNote}>{settingsMsg}</Text>}
            </Pressable>
          </Pressable>
        )}
        {wsSwitcher && (
          <Pressable style={s.pickerBackdrop} onPress={() => { setWsSwitcher(false); setEditingWsId(''); }}>
            <Pressable style={s.sheet} onPress={e => e?.stopPropagation?.()}>
              <View style={s.sheetHandle} />
              <Text style={s.sheetTitle}>Saved accounts</Text>
              <Text style={[s.settingsSub, { textAlign: 'center', marginTop: -8 }]}>
                Each account keeps its own edits locally
              </Text>
              <ScrollView style={{ maxHeight: 300 }}>
                {wsList.map(ws => {
                  const active = ws.id === wsId;
                  return (
                    <View key={ws.id} style={[s.accountRow, active && s.accountRowOn, { gap: 8 }]}>
                      {editingWsId === ws.id ? (
                        <>
                          <TextInput
                            autoFocus
                            style={s.wsInput}
                            value={editingName}
                            onChangeText={setEditingName}
                            onSubmitEditing={commitRename}
                            placeholder="Account name"
                            placeholderTextColor="#7c8594"
                          />
                          <Pressable style={s.wsIconBtn} onPress={commitRename}>
                            <Icon name="check" size={17} color="#0095f6" strokeWidth={2.4} />
                          </Pressable>
                        </>
                      ) : (
                        <>
                          <Pressable
                            style={{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 12 }}
                            delayLongPress={420}
                            onPress={() => (active ? setWsSwitcher(false) : openWorkspace(ws))}
                            onLongPress={() => setDeleteWs(ws)}
                          >
                            <Avatar name={ws.name} size={36} />
                            <View style={{ flex: 1, minWidth: 0 }}>
                              <Text style={s.accountName} numberOfLines={1}>{ws.name}</Text>
                              <Text style={s.settingsSub} numberOfLines={1}>{ws.summary || 'Tap to open'}</Text>
                            </View>
                          </Pressable>
                          <Pressable style={s.wsIconBtn} onPress={() => startRename(ws)}>
                            <Icon name="edit" size={15} color="#8f98a6" />
                          </Pressable>
                          {active && <Icon name="check" size={18} color="#0095f6" strokeWidth={2.5} />}
                        </>
                      )}
                    </View>
                  );
                })}
              </ScrollView>
              <Pressable
                style={[s.settingsRow, { backgroundColor: '#232a34', justifyContent: 'center' }]}
                onPress={() => {
                  setWsSwitcher(false);
                  setEditingWsId('');
                  setOpen(null);
                  setData(null);
                  setQuery('');
                  setSearchDate('');
                  setSelectedIds(new Set());
                  setPendingWsId('');
                  setStatus('');
                }}
              >
                <Icon name="plus" size={17} color="#f3f5f7" />
                <Text style={[s.settingsTitle, { fontWeight: '600' }]}>Add another account</Text>
              </Pressable>
            </Pressable>
          </Pressable>
        )}
      </View>
    );
  }

  return (
    <View style={s.root}>
      <View style={[s.page, width > 480 && s.pageFrame]}>
        {screen}
        {!!busyText && (
          <View style={s.loadingBackdrop}>
            <View style={s.loadingCard}>
              <ActivityIndicator size="large" color="#0095f6" />
              <Text style={s.loadingTitle}>{busyText}</Text>
              <Text style={s.loadingSub}>Everything stays on your device</Text>
            </View>
          </View>
        )}
        {deleteWs && (
          <Pressable style={s.pickerBackdrop} onPress={() => setDeleteWs(null)}>
            <Pressable style={s.sheet} onPress={e => e?.stopPropagation?.()}>
              <View style={s.sheetHandle} />
              <Text style={s.sheetTitle}>Delete "{deleteWs.name}"?</Text>
              <Text style={[s.settingsSub, { textAlign: 'center', fontSize: 13, lineHeight: 19 }]}>
                Removes this saved account and its local nicknames, themes, pins, stars, and avatars from this browser. Your original ZIP or folder files are not deleted.
              </Text>
              <View style={s.sheetBtnRow}>
                <Pressable style={s.sheetBtn} onPress={() => setDeleteWs(null)}>
                  <Text style={s.sheetBtnText}>Cancel</Text>
                </Pressable>
                <Pressable
                  style={[s.sheetBtn, { backgroundColor: '#dc2626' }]}
                  onPress={async () => {
                    const id = deleteWs.id;
                    setDeleteWs(null);
                    await removeWorkspace(id);
                  }}
                >
                  <Text style={[s.sheetBtnText, { color: '#ffffff' }]}>Delete</Text>
                </Pressable>
              </View>
            </Pressable>
          </Pressable>
        )}
      </View>
    </View>
  );
}
