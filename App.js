import { useEffect, useMemo, useState } from 'react';
import { FlatList, Image, Pressable, ScrollView, Text, TextInput, View, useWindowDimensions } from 'react-native';
import Chat, { Avatar, useSaved } from './Chat';
import { exportSettings, hashPin, importSettings, load, mergeFolders, openFileList, openFolder, openZips, save } from './files';
import { chatTitle, guessMe, readExport } from './parse';
import useBack from './useBack';
import Icon from './Icon';
import s from './styles';

function injectWebStyles() {
  if (typeof document === 'undefined' || document.getElementById('reread-styles')) return;
  const style = document.createElement('style');
  style.id = 'reread-styles';
  style.textContent = `
    html, body, #root { height: 100%; margin: 0; background: #090b0e; color: #f3f5f7; -webkit-font-smoothing: antialiased; overscroll-behavior-y: contain; }
    * { box-sizing: border-box; scrollbar-width: thin; scrollbar-color: #2f2f33 transparent; -webkit-tap-highlight-color: transparent; touch-action: manipulation; }
    *::-webkit-scrollbar { width: 6px; height: 6px; }
    *::-webkit-scrollbar-track { background: transparent; }
    *::-webkit-scrollbar-thumb { background: #2f2f33; border-radius: 999px; }
    *::-webkit-scrollbar-thumb:hover { background: #48484a; }
    ::selection { background: rgba(0, 149, 246, 0.4); color: #ffffff; }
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
  if (typeof m.callDuration === 'number') return m.callDuration > 0 ? 'Audio call' : 'Missed call';
  if (/instagram\.com\/(?:[^/]+\/)?reel\//.test(m.link)) return `${prefix}Sent a reel`;
  if (/instagram\.com\/(?:[^/]+\/)?(p|tv)\//.test(m.link)) return `${prefix}Sent a post`;
  if (m.link) return `${prefix}Sent a link`;
  return `${prefix}Attachment`;
}

function HighlightText({ text, query, style }) {
  const q = query.trim();
  if (!q) return <Text style={style} numberOfLines={2}>{text}</Text>;
  const idx = text.toLowerCase().indexOf(q.toLowerCase());
  if (idx < 0) return <Text style={style} numberOfLines={2}>{text}</Text>;
  return (
    <Text style={style} numberOfLines={2}>
      {text.slice(0, idx)}
      <Text style={s.hitMatch}>{text.slice(idx, idx + q.length)}</Text>
      {text.slice(idx + q.length)}
    </Text>
  );
}

function NoteBubble({ thread, me, onPress }) {
  const [avatar] = useSaved('avatar:' + thread.id);
  const name = chatTitle(thread, me);
  return (
    <Pressable style={s.noteItem} onPress={onPress}>
      <View style={s.noteRing}>
        <Avatar uri={avatar} name={name} size={56} />
      </View>
      <Text style={s.noteLabel} numberOfLines={1}>{name}</Text>
    </Pressable>
  );
}

function ThreadRow({ thread, me, selecting, selected, onPress, onLongPress }) {
  const [avatar] = useSaved('avatar:' + thread.id);
  const [hover, setHover] = useState(false);
  const name = chatTitle(thread, me);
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

function MessageHitRow({ hit, me, query, onPress }) {
  const [avatar] = useSaved('avatar:' + hit.thread.id);
  const chatName = chatTitle(hit.thread, me);
  const inChat = hit.thread.people.includes(me);
  const fromLabel = inChat
    ? (hit.msg.from === me ? 'You' : (hit.thread.people.length > 2 ? hit.msg.from : ''))
    : hit.msg.from;
  return (
    <Pressable style={s.hitRow} onPress={onPress}>
      <Avatar uri={avatar} name={chatName} size={42} />
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
          <Text style={s.threadName} numberOfLines={1}>{chatName}</Text>
          <Text style={s.muted}>{fullDay(hit.msg.at)}</Text>
        </View>
        <HighlightText
          text={fromLabel ? `${fromLabel}: ${hit.msg.text}` : hit.msg.text}
          query={query}
          style={s.threadPreview}
        />
      </View>
    </Pressable>
  );
}

function PinScreen({ title, subtitle, onComplete, onCancel }) {
  const [digits, setDigits] = useState('');
  const [error, setError] = useState('');

  const press = async d => {
    if (digits.length >= 4) return;
    setError('');
    const next = digits + d;
    setDigits(next);
    if (next.length === 4) {
      const ok = await onComplete(next);
      if (!ok) {
        setError('Incorrect passcode');
        setTimeout(() => setDigits(''), 280);
      }
    }
  };

  useEffect(() => {
    const onKey = e => {
      if (/^[0-9]$/.test(e.key)) press(e.key);
      else if (e.key === 'Backspace') setDigits(d => d.slice(0, -1));
      else if (e.key === 'Escape' && onCancel) onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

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

export default function App() {
  const { width } = useWindowDimensions();
  const [data, setData] = useState(null);
  const [open, setOpen] = useState(null);
  const [status, setStatus] = useState('');
  const [previous, setPrevious] = useState(null);
  const [query, setQuery] = useState('');
  const [picker, setPicker] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsMsg, setSettingsMsg] = useState('');
  const [rev, setRev] = useState(0);
  const [hidden, setHidden] = useState(() => readList('hiddenChats'));
  const [merges, setMerges] = useState(() => readList('merges'));
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [pinHash, setPinHash] = useState(() => localStorage.getItem('appPin') || '');
  const [locked, setLocked] = useState(() => !!localStorage.getItem('appPin'));
  const [pinSetup, setPinSetup] = useState(false);
  const selecting = selectedIds.size > 0;

  useBack(!!open, () => setOpen(null));
  useBack(selecting, () => setSelectedIds(new Set()));
  useBack(picker, () => setPicker(false));
  useBack(settingsOpen, () => setSettingsOpen(false));
  useBack(pinSetup, () => setPinSetup(false));

  useEffect(() => {
    injectWebStyles();
    load('folder').then(setPrevious).catch(() => {});
  }, []);

  useEffect(() => {
    if (!selecting) return;
    const onKey = e => { if (e.key === 'Escape') setSelectedIds(new Set()); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selecting]);

  const toggleSelect = id => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const hideSelected = () => {
    const next = [...new Set([...hidden, ...selectedIds])];
    localStorage.setItem('hiddenChats', JSON.stringify(next));
    setHidden(next);
    setSelectedIds(new Set());
  };

  const mergeSelected = async () => {
    if (!data || selectedIds.size < 2) return;
    const ids = [...selectedIds];
    const targetId = ids[0];
    const newPairs = ids.slice(1).map(src => [targetId, src]);
    const nextMerges = [...merges, ...newPairs];
    localStorage.setItem('merges', JSON.stringify(nextMerges));
    setMerges(nextMerges);
    const threads = await readExport(data.folder, nextMerges);
    setData({ ...data, threads });
    setSelectedIds(new Set());
  };

  const applyFolder = async (incoming, merge = false, nextMerges = merges) => {
    const folder = merge && data ? mergeFolders(data.folder, incoming) : incoming;
    const threads = await readExport(folder, nextMerges);
    if (!threads.length) return setStatus('No chats found. Pick the Instagram export folder or ZIP.');
    const names = [...new Set(threads.flatMap(t => t.people))];
    const savedMe = localStorage.getItem('me');
    const suggested = guessMe(threads);
    const nextMe = names.includes(savedMe) ? savedMe : suggested;
    if (!merge) {
      setOpen(null);
      setQuery('');
    }
    setSettingsOpen(false);
    setData({ folder, threads, me: nextMe });
    setStatus('');
  };

  const mergeChats = async (targetId, sourceId) => {
    if (!data) return;
    const nextMerges = [...merges, [targetId, sourceId]];
    localStorage.setItem('merges', JSON.stringify(nextMerges));
    setMerges(nextMerges);
    const threads = await readExport(data.folder, nextMerges);
    const nextThread = threads.find(t => t.id === targetId) || null;
    setData({ ...data, threads });
    setOpen(nextThread ? { thread: nextThread, jump: -1 } : null);
  };

  const hideChat = id => {
    const next = [...new Set([...hidden, id])];
    localStorage.setItem('hiddenChats', JSON.stringify(next));
    setHidden(next);
    setOpen(null);
  };

  const restoreHidden = () => {
    localStorage.removeItem('hiddenChats');
    setHidden([]);
    setSettingsMsg('Hidden chats restored');
  };

  const undoMerges = async () => {
    localStorage.removeItem('merges');
    setMerges([]);
    if (data) {
      const threads = await readExport(data.folder, []);
      setOpen(null);
      setData({ ...data, threads });
    }
    setSettingsMsg('Merged chats split back apart');
  };

  const clearSaved = async () => {
    await save('folder', null).catch(() => {});
    setPrevious(null);
  };

  const read = async (root, merge = false) => {
    setStatus(merge ? 'Adding chats…' : 'Reading your chats…');
    await applyFolder(await openFolder(root), merge);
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

  const guard = fn => () => fn().catch(e => e.name !== 'AbortError' && setStatus('Could not open the export. ' + e.message));

  const choose = guard(async () => {
    const merge = !!data;
    if (window.showDirectoryPicker) {
      const root = await window.showDirectoryPicker();
      if (!merge) {
        await save('folder', root).catch(() => {});
        setPrevious(root);
      }
      await read(root, merge);
      return;
    }
    const list = await pickFiles({ directory: true });
    if (!list) return;
    setStatus(merge ? 'Adding chats…' : 'Reading your chats…');
    await applyFolder(await openFileList(list), merge);
  });

  const chooseZip = guard(async () => {
    const merge = !!data;
    if (window.showOpenFilePicker) {
      try {
        const handles = await window.showOpenFilePicker({
          multiple: true,
          types: [{ description: 'ZIP archives', accept: { 'application/zip': ['.zip'] } }],
        });
        if (!handles?.length) return;
        const files = await Promise.all(handles.map(h => h.getFile()));
        if (!merge) {
          const entry = { kind: 'zips', name: handles.length === 1 ? handles[0].name : `${handles.length} ZIP files`, handles };
          await save('folder', entry).catch(() => {});
          setPrevious(entry);
        }
        setStatus(merge ? 'Adding ZIP archive…' : 'Opening ZIP archive…');
        await applyFolder(await openZips(files), merge);
        return;
      } catch (e) {
        if (e.name === 'AbortError') return;
      }
    }
    const list = await pickFiles({ accept: '.zip,application/zip' });
    if (!list) return;
    setStatus(merge ? 'Adding ZIP archive…' : 'Opening ZIP archive…');
    await applyFolder(await openZips(list), merge);
  });

  const reopen = async () => {
    if (!previous) return;
    try {
      if (previous.kind === 'zips' && Array.isArray(previous.handles)) {
        const files = [];
        for (const h of previous.handles) {
          if (await h.requestPermission({ mode: 'read' }) !== 'granted') {
            setStatus('File permission was denied.');
            return;
          }
          files.push(await h.getFile());
        }
        setStatus('Opening ZIP archive…');
        await applyFolder(await openZips(files));
        return;
      }
      if (await previous.requestPermission({ mode: 'read' }) === 'granted') await read(previous);
      else setStatus('Folder permission was denied.');
    } catch (e) {
      if (e.name === 'AbortError') return;
      if (e.name === 'NotFoundError' || e.name === 'InvalidStateError' || e.name === 'TypeError') {
        await clearSaved();
        setStatus('That file or folder was moved or deleted. Pick it again.');
        return;
      }
      setStatus('Could not open the export. ' + e.message);
    }
  };

  const handleBackup = async () => {
    try {
      const n = await exportSettings();
      setSettingsMsg(`Saved ${n} items to backup file`);
    } catch (e) {
      setSettingsMsg('Backup failed: ' + e.message);
    }
  };

  const handleRestore = async () => {
    try {
      const list = await pickFiles({ accept: '.json,application/json' });
      if (!list) return;
      const n = await importSettings(list[0]);
      setHidden(readList('hiddenChats'));
      const restoredMerges = readList('merges');
      setMerges(restoredMerges);
      setRev(r => r + 1);
      if (data) {
        const threads = await readExport(data.folder, restoredMerges);
        const savedMe = localStorage.getItem('me');
        const names = [...new Set(threads.flatMap(t => t.people))];
        setData({ ...data, threads, me: savedMe && names.includes(savedMe) ? savedMe : data.me });
      }
      setSettingsMsg(`Restored ${n} items`);
    } catch (e) {
      setSettingsMsg('Restore failed: ' + e.message);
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
      const name = chatTitle(t, data?.me);
      return name.toLowerCase().includes(q) || t.title.toLowerCase().includes(q);
    });
  }, [visibleThreads, data, query, rev]);

  const msgHits = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q.length < 2) return [];
    const out = [];
    for (const thread of visibleThreads) {
      const msgs = thread.messages;
      for (let i = msgs.length - 1; i >= 0 && out.length < 100; i--) {
        if (!msgs[i].isSystem && msgs[i].text.toLowerCase().includes(q)) out.push({ thread, msg: msgs[i], index: i });
      }
      if (out.length >= 100) break;
    }
    return out.sort((a, b) => b.msg.at - a.msg.at);
  }, [visibleThreads, query]);

  const peopleStats = useMemo(() => {
    if (!data) return [];
    const counts = new Map();
    for (const t of data.threads) {
      for (const p of new Set(t.people)) {
        counts.set(p, (counts.get(p) || 0) + 1);
      }
    }
    return [...counts.entries()]
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  }, [data]);
  const topPerson = peopleStats[0]?.name || '';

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
      <View
        style={[
          s.center,
          { backgroundImage: 'radial-gradient(circle at 50% 24%, rgba(131,58,180,0.20), transparent 46%), radial-gradient(circle at 80% 80%, rgba(55,151,240,0.12), transparent 42%)' },
        ]}
      >
        <Image source={require('./assets/icon.png')} style={s.logoRing} />
        <Text style={s.hero}>Reread</Text>
        <Text style={s.subtitle}>Your deleted Instagram chats, back in one familiar place.</Text>
        <View style={{ width: '100%', maxWidth: 320, gap: 10, marginTop: 10 }}>
          <Pressable style={s.primaryBtn} onPress={choose}>
            <Icon name="folder" size={18} color="#ffffff" />
            <Text style={s.primaryBtnText}>Choose export folder</Text>
          </Pressable>
          <Pressable style={s.secondaryBtn} onPress={chooseZip}>
            <Icon name="zip" size={18} color="#f3f5f7" />
            <Text style={s.secondaryBtnText}>Import ZIP file(s)</Text>
          </Pressable>
          {previous && (
            <View style={{ flexDirection: 'row', gap: 8, width: '100%', maxWidth: 320 }}>
              <Pressable style={[s.secondaryBtn, { flex: 1, maxWidth: 'none' }]} onPress={reopen}>
                <Icon name={previous.kind === 'zips' ? 'zip' : 'folder'} size={17} color="#f3f5f7" />
                <Text style={[s.secondaryBtnText, { flexShrink: 1 }]} numberOfLines={1}>Reopen {previous.name}</Text>
              </Pressable>
              <Pressable style={[s.secondaryBtn, { width: 46, paddingHorizontal: 0, maxWidth: 46 }]} onPress={clearSaved}>
                <Icon name="close" size={17} color="#8f98a6" />
              </Pressable>
            </View>
          )}
        </View>
        {!!status && (
          <Text style={[s.statusText, /^(Reading|Opening)/.test(status) && { color: '#a1a8b3' }]}>{status}</Text>
        )}
        <View style={s.stepsCard}>
          {[
            'Download your Instagram JSON export',
            'Pick the folder or drop the ZIP(s) directly',
            'Search, theme, and reread privately',
          ].map((label, idx) => (
            <View key={label} style={s.stepRow}>
              <View style={s.stepNum}><Text style={s.stepNumText}>{idx + 1}</Text></View>
              <Text style={s.stepText}>{label}</Text>
            </View>
          ))}
        </View>
        <Text style={s.caption}>100% private · Reads straight from your device</Text>
      </View>
    );
  } else if (open) {
    screen = (
      <Chat
        key={`${open.thread.id}:${open.thread.messages.length}:${open.jump}:${rev}`}
        thread={open.thread}
        folder={data.folder}
        me={data.me}
        initialJump={open.jump}
        initialQuery={open.query || ''}
        allThreads={visibleThreads}
        onMerge={sourceId => mergeChats(open.thread.id, sourceId)}
        onHide={() => hideChat(open.thread.id)}
        back={() => setOpen(null)}
      />
    );
  } else {
    const isSearching = query.trim().length > 0;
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
        </View>
        <FlatList
          key={rev}
          data={filtered}
          keyExtractor={t => t.id}
          ListHeaderComponent={(
            <View>
              {!isSearching && visibleThreads.length > 0 && (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.notesRow}>
                  {visibleThreads.slice(0, 12).map(t => (
                    <NoteBubble key={t.id} thread={t} me={data.me} onPress={() => setOpen({ thread: t, jump: -1 })} />
                  ))}
                </ScrollView>
              )}
              {(filtered.length > 0 || !isSearching) && (
                <View style={s.sectionRow}>
                  <Text style={s.sectionTitle}>{isSearching ? 'Chats' : 'Messages'}</Text>
                  <Text style={s.sectionMeta}>{filtered.length} {filtered.length === 1 ? 'chat' : 'chats'}</Text>
                </View>
              )}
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
                <Text style={s.sectionMeta}>{msgHits.length >= 100 ? '100+' : msgHits.length} found</Text>
              </View>
              {msgHits.map(hit => (
                <MessageHitRow
                  key={`${hit.thread.id}:${hit.index}`}
                  hit={hit}
                  me={data.me}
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
                  const total = data.threads.length;
                  const sub = name === topPerson && total > 1
                    ? `In ${count} of ${total} chats · Likely you`
                    : `In ${count} of ${total} ${total === 1 ? 'chat' : 'chats'}`;
                  return (
                    <Pressable
                      key={name}
                      style={[s.accountRow, active && s.accountRowOn]}
                      onPress={() => {
                        localStorage.setItem('me', name);
                        setData({ ...data, me: name });
                        setPicker(false);
                      }}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                        <Avatar name={name} size={36} />
                        <View>
                          <Text style={s.accountName}>{name}</Text>
                          <Text style={s.settingsSub}>{sub}</Text>
                        </View>
                      </View>
                      {active && <Icon name="check" size={18} color="#0095f6" strokeWidth={2.5} />}
                    </Pressable>
                  );
                })}
              </ScrollView>
            </Pressable>
          </Pressable>
        )}
        {settingsOpen && (
          <Pressable style={s.pickerBackdrop} onPress={() => setSettingsOpen(false)}>
            <Pressable style={s.sheet} onPress={e => e?.stopPropagation?.()}>
              <View style={s.sheetHandle} />
              <Text style={s.sheetTitle}>Settings</Text>
              <Pressable style={s.settingsRow} onPress={() => { setSettingsOpen(false); setPinSetup(true); }}>
                <View style={s.settingsIcon}><Icon name="lock" size={18} color="#f3f5f7" /></View>
                <View style={{ flex: 1 }}>
                  <Text style={s.settingsTitle}>{pinHash ? 'Change passcode' : 'Set passcode lock'}</Text>
                  <Text style={s.settingsSub}>4-digit lock stored locally as SHA-256</Text>
                </View>
              </Pressable>
              {pinHash && (
                <>
                  <Pressable style={s.settingsRow} onPress={() => { setSettingsOpen(false); setLocked(true); }}>
                    <View style={s.settingsIcon}><Icon name="lock" size={18} color="#0095f6" /></View>
                    <View style={{ flex: 1 }}>
                      <Text style={s.settingsTitle}>Lock now</Text>
                      <Text style={s.settingsSub}>Require passcode to view chats</Text>
                    </View>
                  </Pressable>
                  <Pressable style={s.settingsRow} onPress={removePin}>
                    <View style={s.settingsIcon}><Icon name="trash" size={18} color="#ff6b6b" /></View>
                    <View style={{ flex: 1 }}>
                      <Text style={[s.settingsTitle, { color: '#ff6b6b' }]}>Remove passcode</Text>
                      <Text style={s.settingsSub}>Disable the lock screen</Text>
                    </View>
                  </Pressable>
                </>
              )}
              <Pressable style={s.settingsRow} onPress={chooseZip}>
                <View style={s.settingsIcon}><Icon name="zip" size={18} color="#f3f5f7" /></View>
                <View style={{ flex: 1 }}>
                  <Text style={s.settingsTitle}>Add ZIP file(s)</Text>
                  <Text style={s.settingsSub}>Merge more chats/media into this inbox</Text>
                </View>
              </Pressable>
              <Pressable style={s.settingsRow} onPress={choose}>
                <View style={s.settingsIcon}><Icon name="folder" size={18} color="#f3f5f7" /></View>
                <View style={{ flex: 1 }}>
                  <Text style={s.settingsTitle}>Add export folder</Text>
                  <Text style={s.settingsSub}>Merge another folder into this inbox</Text>
                </View>
              </Pressable>
              {merges.length > 0 && (
                <Pressable style={s.settingsRow} onPress={undoMerges}>
                  <View style={s.settingsIcon}><Icon name="link" size={18} color="#f59e0b" /></View>
                  <View style={{ flex: 1 }}>
                    <Text style={s.settingsTitle}>Undo merged chats ({merges.length})</Text>
                    <Text style={s.settingsSub}>Split manually merged chats back apart</Text>
                  </View>
                </Pressable>
              )}
              {hidden.length > 0 && (
                <Pressable style={s.settingsRow} onPress={restoreHidden}>
                  <View style={s.settingsIcon}><Icon name="person" size={18} color="#0095f6" /></View>
                  <View style={{ flex: 1 }}>
                    <Text style={s.settingsTitle}>Restore hidden chats ({hidden.length})</Text>
                    <Text style={s.settingsSub}>Bring back removed chats to your inbox</Text>
                  </View>
                </Pressable>
              )}
              <Pressable style={s.settingsRow} onPress={() => { setSettingsOpen(false); setOpen(null); setData(null); setQuery(''); }}>
                <View style={s.settingsIcon}><Icon name="close" size={18} color="#ff6b6b" /></View>
                <View style={{ flex: 1 }}>
                  <Text style={[s.settingsTitle, { color: '#ff6b6b' }]}>Close current chats</Text>
                  <Text style={s.settingsSub}>Start fresh (keeps your pins, stars & themes)</Text>
                </View>
              </Pressable>
              <Pressable style={s.settingsRow} onPress={handleBackup}>
                <View style={s.settingsIcon}><Icon name="download" size={18} color="#f3f5f7" /></View>
                <View style={{ flex: 1 }}>
                  <Text style={s.settingsTitle}>Backup settings</Text>
                  <Text style={s.settingsSub}>Export nicknames, themes, pins, stars & avatars</Text>
                </View>
              </Pressable>
              <Pressable style={s.settingsRow} onPress={handleRestore}>
                <View style={s.settingsIcon}><Icon name="upload" size={18} color="#f3f5f7" /></View>
                <View style={{ flex: 1 }}>
                  <Text style={s.settingsTitle}>Restore settings</Text>
                  <Text style={s.settingsSub}>Import a Reread backup JSON file</Text>
                </View>
              </Pressable>
              {!!settingsMsg && <Text style={s.settingsNote}>{settingsMsg}</Text>}
            </Pressable>
          </Pressable>
        )}
      </View>
    );
  }

  return (
    <View style={s.root}>
      <View style={[s.page, width > 480 && s.pageFrame]}>{screen}</View>
    </View>
  );
}
