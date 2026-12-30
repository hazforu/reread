import { useEffect, useMemo, useState } from 'react';
import { FlatList, Image, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import Chat, { Avatar, useSaved } from './Chat';
import { load, openFileList, openFolder, save } from './files';
import { guessMe, readExport } from './parse';
import Icon from './Icon';
import s from './styles';

function injectWebStyles() {
  if (typeof document === 'undefined' || document.getElementById('reread-styles')) return;
  const style = document.createElement('style');
  style.id = 'reread-styles';
  style.textContent = `
    html, body, #root { height: 100%; margin: 0; background: #090b0e; color: #f3f5f7; -webkit-font-smoothing: antialiased; }
    * { box-sizing: border-box; scrollbar-width: thin; scrollbar-color: #2f2f33 transparent; }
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

function previewText(thread, me) {
  const m = thread.messages.at(-1);
  if (!m) return 'No messages';
  const prefix = m.from === me ? 'You: ' : '';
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

function NoteBubble({ thread, onPress }) {
  const [avatar] = useSaved('avatar:' + thread.id);
  const name = localStorage.getItem('nick:' + thread.id) || thread.title;
  return (
    <Pressable style={s.noteItem} onPress={onPress}>
      <View style={s.noteRing}>
        <Avatar uri={avatar} name={name} size={56} />
      </View>
      <Text style={s.noteLabel} numberOfLines={1}>{name}</Text>
    </Pressable>
  );
}

function ThreadRow({ thread, me, onPress }) {
  const [avatar] = useSaved('avatar:' + thread.id);
  const [hover, setHover] = useState(false);
  const name = localStorage.getItem('nick:' + thread.id) || thread.title;
  const lastAt = thread.messages.at(-1)?.at;
  return (
    <Pressable
      style={[s.threadRow, hover && s.threadRowHover]}
      onHoverIn={() => setHover(true)}
      onHoverOut={() => setHover(false)}
      onPress={onPress}
    >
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

export default function App() {
  const [data, setData] = useState(null);
  const [open, setOpen] = useState(null);
  const [status, setStatus] = useState('');
  const [previous, setPrevious] = useState(null);
  const [query, setQuery] = useState('');
  const [picker, setPicker] = useState(false);

  useEffect(() => {
    injectWebStyles();
    load('folder').then(setPrevious).catch(() => {});
  }, []);

  const applyFolder = async folder => {
    const threads = await readExport(folder);
    if (!threads.length) return setStatus('No chats found. Pick the unzipped JSON export folder.');
    const names = [...new Set(threads.flatMap(t => t.people))];
    const savedMe = localStorage.getItem('me');
    setOpen(null);
    setQuery('');
    setData({ folder, threads, me: names.includes(savedMe) ? savedMe : guessMe(threads) });
    setStatus('');
  };

  const read = async root => {
    setStatus('Reading your chats…');
    await applyFolder(await openFolder(root));
  };

  const pickFallback = () => new Promise(resolve => {
    const input = document.createElement('input');
    input.type = 'file';
    input.multiple = true;
    input.webkitdirectory = true;
    input.onchange = () => resolve(input.files?.length ? input.files : null);
    input.click();
  });

  const guard = fn => () => fn().catch(e => e.name !== 'AbortError' && setStatus('Could not open the folder. ' + e.message));

  const choose = guard(async () => {
    if (window.showDirectoryPicker) {
      const root = await window.showDirectoryPicker();
      await save('folder', root);
      await read(root);
      return;
    }
    const list = await pickFallback();
    if (!list) return;
    setStatus('Reading your chats…');
    await applyFolder(await openFileList(list));
  });

  const reopen = guard(async () => {
    if (await previous.requestPermission({ mode: 'read' }) === 'granted') await read(previous);
    else setStatus('Folder permission was denied.');
  });

  const filtered = useMemo(() => {
    if (!data) return [];
    const q = query.trim().toLowerCase();
    if (!q) return data.threads;
    return data.threads.filter(t => {
      const nick = localStorage.getItem('nick:' + t.id) || t.title;
      return nick.toLowerCase().includes(q) || t.title.toLowerCase().includes(q);
    });
  }, [data, query]);

  const names = useMemo(() => (data ? [...new Set(data.threads.flatMap(t => t.people))] : []), [data]);

  let screen;
  if (!data) {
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
          {previous && (
            <Pressable style={s.secondaryBtn} onPress={reopen}>
              <Text style={s.secondaryBtnText}>Reopen {previous.name}</Text>
            </Pressable>
          )}
        </View>
        {!!status && (
          <Text style={[s.statusText, status.startsWith('Reading') && { color: '#a8a8a8' }]}>{status}</Text>
        )}
        <View style={s.stepsCard}>
          {[
            'Unzip your Instagram JSON export',
            'Select the folder to open your inbox',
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
    screen = <Chat key={open.id} thread={open} folder={data.folder} me={data.me} back={() => setOpen(null)} />;
  } else {
    screen = (
      <View style={{ flex: 1, backgroundColor: '#0c1014' }}>
        <View style={s.inboxHeader}>
          <Pressable style={s.meBtn} onPress={() => setPicker(true)}>
            <Text style={s.inboxTitle}>{data.me || 'Inbox'}</Text>
            <Icon name="chevronDown" size={18} color="#f5f5f5" />
          </Pressable>
          <Pressable style={s.iconBtn} onPress={choose}>
            <Icon name="folder" size={20} color="#f5f5f5" />
          </Pressable>
        </View>
        <View style={s.searchWrap}>
          <Icon name="search" size={16} color="#8e8e8e" />
          <TextInput
            style={s.searchInput}
            placeholder="Search"
            placeholderTextColor="#8e8e8e"
            value={query}
            onChangeText={setQuery}
          />
          {!!query && (
            <Pressable onPress={() => setQuery('')}>
              <Icon name="close" size={16} color="#8e8e8e" />
            </Pressable>
          )}
        </View>
        <FlatList
          data={filtered}
          keyExtractor={t => t.id}
          ListHeaderComponent={(
            <View>
              {!query && data.threads.length > 0 && (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.notesRow}>
                  {data.threads.slice(0, 12).map(t => (
                    <NoteBubble key={t.id} thread={t} onPress={() => setOpen(t)} />
                  ))}
                </ScrollView>
              )}
              <View style={s.sectionRow}>
                <Text style={s.sectionTitle}>Messages</Text>
                <Text style={s.sectionMeta}>{filtered.length} {filtered.length === 1 ? 'chat' : 'chats'}</Text>
              </View>
            </View>
          )}
          ListEmptyComponent={(
            <View style={s.emptyTab}>
              <Icon name="search" size={30} color="#3a3a3c" />
              <Text style={s.dim}>No chats found</Text>
            </View>
          )}
          renderItem={({ item }) => <ThreadRow thread={item} me={data.me} onPress={() => setOpen(item)} />}
          contentContainerStyle={{ paddingBottom: 24 }}
        />
        {picker && (
          <Pressable style={s.pickerBackdrop} onPress={() => setPicker(false)}>
            <Pressable style={s.sheet} onPress={() => {}}>
              <View style={s.sheetHandle} />
              <Text style={s.sheetTitle}>Which account is you?</Text>
              <ScrollView style={{ maxHeight: 300 }}>
                {names.map(name => {
                  const active = name === data.me;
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
                        <Text style={s.accountName}>{name}</Text>
                      </View>
                      {active && <Icon name="check" size={18} color="#0095f6" strokeWidth={2.5} />}
                    </Pressable>
                  );
                })}
              </ScrollView>
            </Pressable>
          </Pressable>
        )}
      </View>
    );
  }

  return (
    <View style={s.root}>
      <View style={s.page}>{screen}</View>
    </View>
  );
}
