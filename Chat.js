import { createElement as h, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Image, Linking, Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { load, save } from './files';
import s from './styles';
import Icon from './Icon';

const STEP = 80, MAX = 400;
const IG_MEDIA = /instagram\.com\/(?:[^/]+\/)?(reel|p|tv)\/([\w-]+)/;
const day = at => new Date(at).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
const time = at => new Date(at).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });

export function pickImage(done) {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'image/*';
  input.onchange = () => input.files[0] && done(input.files[0]);
  input.click();
}
export function useSaved(key) {
  const [url, setUrl] = useState(null);
  const current = useRef(null);
  const touched = useRef(false);
  const replace = next => {
    if (current.current) URL.revokeObjectURL(current.current);
    current.current = next;
    setUrl(next);
  };
  useEffect(() => {
    let gone = false;
    touched.current = false;
    load(key)
      .then(b => {
        if (!b || gone || touched.current) return;
        replace(URL.createObjectURL(b));
      })
      .catch(() => {});
    return () => {
      gone = true;
      if (current.current) { URL.revokeObjectURL(current.current); current.current = null; }
    };
  }, [key]);
  return [
    url,
    () => pickImage(f => { touched.current = true; save(key, f).catch(() => {}); replace(URL.createObjectURL(f)); }),
    () => { touched.current = true; save(key, null).catch(() => {}); replace(null); },
  ];
}

function Shared({ link }) {
  const [show, setShow] = useState(false);
  const code = link.match(IG_MEDIA);
  return (
    <View style={{ gap: 6 }}>
      {code && (show
        ? h('iframe', { src: `https://www.instagram.com/${code[1]}/${code[2]}/embed`, style: { width: 260, height: 460, border: 0, borderRadius: 14 }, allowFullScreen: true })
        : <Pressable style={s.button} onPress={() => setShow(true)}><Text style={s.text}>▶ Show preview</Text></Pressable>)}
      <Text style={s.link} onPress={() => Linking.openURL(link)}>Open in Instagram</Text>
    </View>
  );
}

function Media({ folder, uri, kind, onOpen, style, fit, tile }) {
  const [url, setUrl] = useState(undefined);
  useEffect(() => {
    let made, gone = false;
    setUrl(undefined);
    folder?.url(uri)
      .then(u => {
        if (gone) { if (u) URL.revokeObjectURL(u); }
        else { made = u; setUrl(u); }
      })
      .catch(() => { if (!gone) setUrl(null); });
    return () => { gone = true; if (made) URL.revokeObjectURL(made); };
  }, [folder, uri]);
  if (url === null) return <Text style={s.dim}>File not in export</Text>;
  if (url === undefined) {
    if (kind === 'audio') return null;
    return <View style={tile ? s.fillTile : (style || s.photo)} />;
  }
  if (kind === 'audio') return h('audio', { controls: true, src: url });
  if (kind === 'video') return h('video', { controls: true, preload: 'metadata', src: url, style: tile ? { width: '100%', aspectRatio: '1', objectFit: 'cover' } : { width: 220, height: 300, borderRadius: 18 } });
  return (
    <Pressable style={fit && s.wall} onPress={onOpen}>
      <Image source={{ uri: url }} style={style || s.photo} resizeMode={fit || 'cover'} />
    </Pressable>
  );
}

const THEMES = [
  { name: 'Dusk', bg: '#62688a', mine2: '#6f8cff', mine: '#7ea6ff', theirs: '#30303f' },
  { name: 'Pink', bg: '#2a0038', mine2: '#c81ec0', mine: '#ff237f', theirs: '#5a2a68' },
  { name: 'Midnight', bg: '#000000', mine2: '#3b6df0', mine: '#6a3df0', theirs: '#262628' },
  { name: 'Ocean', bg: '#04182b', mine2: '#00b3c7', mine: '#0a7cff', theirs: '#17344f' },
  { name: 'Forest', bg: '#0c1f17', mine2: '#4a9e3f', mine: '#1f8f5f', theirs: '#213b30' },
];

export default function Chat({ thread, folder, me, back }) {
  const all = thread.messages;
  const last = () => ({ from: Math.max(0, all.length - STEP), to: all.length, mark: -1 });
  const [win, setWin] = useState(last);
  const [query, setQuery] = useState('');
  const [view, setView] = useState(null);
  const [themes, setThemes] = useState(false);
  const [tab, setTab] = useState('media');
  const [naming, setNaming] = useState(false);
  const [user, setUser] = useState(() => localStorage.getItem('user:' + thread.id) || '');
  const [count, setCount] = useState(60);
  const [theme, setTheme] = useState(() => THEMES[Number(localStorage.getItem('theme:' + thread.id))] || THEMES[0]);
  const [full, setFull] = useState(null);
  const [nick, setNick] = useState(() => localStorage.getItem('nick:' + thread.id) || thread.title);
  const [avatar, pickAvatar] = useSaved('avatar:' + thread.id);
  const [wall, pickWall, clearWall] = useSaved('wall:' + thread.id);
  const scroll = useRef(null), marked = useRef(null), goTo = useRef('end');

  useLayoutEffect(() => {
    if (!goTo.current) return;
    if (goTo.current === 'end') scroll.current?.scrollToEnd({ animated: false });
    else marked.current?.scrollIntoView({ block: 'center' });
    goTo.current = null;
  }, [win]);

  const hits = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const out = [];
    for (let i = all.length - 1; i >= 0 && out.length < 200; i--) if (all[i].text.toLowerCase().includes(q)) out.push(i);
    return out;
  }, [all, query]);

  const jump = i => {
    goTo.current = 'mark';
    setWin({ from: Math.max(0, i - STEP / 2), to: Math.min(all.length, i + STEP / 2), mark: i });
    setView(null);
  };
  const media = useMemo(() => {
    const newest = all.map((m, i) => ({ m, i })).reverse();
    return {
      media: newest.flatMap(x => [...x.m.photos.map(u => ({ u })), ...x.m.videos.map(u => ({ u, kind: 'video' }))]),
      play: newest.filter(x => IG_MEDIA.test(x.m.link)),
      link: newest.filter(x => x.m.link && !IG_MEDIA.test(x.m.link)),
    };
  }, [all]);
  const photos = useMemo(() => media.media.filter(x => !x.kind).map(x => x.u), [media]);
  const saveUser = v => { const u = v.replace(/[^\w.]/g, ''); setUser(u); localStorage.setItem('user:' + thread.id, u); };
  const action = (icon, label, onPress) => (
    <Pressable style={s.action} onPress={onPress}><Icon name={icon} /><Text style={s.text}>{label}</Text></Pressable>
  );
  const item = (icon, label, sublabel, onPress) => (
    <Pressable style={s.item} onPress={onPress}>
      <Icon name={icon} />
      <View><Text style={s.itemText}>{label}</Text><Text style={s.dim}>{sublabel}</Text></View>
    </Pressable>
  );
  const choose = k => { setTheme(THEMES[k]); localStorage.setItem('theme:' + thread.id, k); clearWall(); setThemes(false); };
  const button = (label, onPress, on) => (
    <Pressable key={label} style={[s.button, on && { backgroundColor: theme.mine }]} onPress={onPress}><Text style={s.text}>{label}</Text></Pressable>
  );
  const onScroll = ({ nativeEvent: e }) => {
    const top = e.contentOffset.y;
    const bottom = e.contentSize.height - top - e.layoutMeasurement.height;
    if (top < 600 && win.from > 0) {
      const node = scroll.current?.getScrollableNode?.();
      if (node && node.scrollTop < 1) node.scrollTop = 1;
      const from = Math.max(0, win.from - STEP);
      setWin({ ...win, from, to: Math.min(win.to, from + MAX) });
    } else if (bottom < 600 && win.to < all.length) {
      const to = Math.min(all.length, win.to + STEP);
      setWin({ ...win, to, from: Math.max(win.from, to - MAX) });
    }
  };
  const rename = v => { setNick(v); localStorage.setItem('nick:' + thread.id, v); };
  const face = size => avatar
    ? <Image source={{ uri: avatar }} style={{ width: size, height: size, borderRadius: size / 2 }} />
    : <View style={[s.blank, { width: size, height: size, borderRadius: size / 2 }]}><Text style={s.text}>{(nick || thread.title || '?')[0]}</Text></View>;

  return (
    <View style={[s.chat, { backgroundColor: theme.bg, backgroundImage: `radial-gradient(circle at 15% 30%, ${theme.mine}33, transparent 35%), radial-gradient(circle at 85% 70%, ${theme.mine2}2b, transparent 40%), linear-gradient(180deg, transparent 40%, #00000099)` }]}>
      {wall && <Image source={{ uri: wall }} style={s.wall} />}
      <ScrollView ref={scroll} onScroll={onScroll} scrollEventThrottle={32} contentContainerStyle={{ flexGrow: 1 }}>
        <Pressable style={{ flexGrow: 1, paddingTop: 120, paddingBottom: 10, cursor: 'auto' }} delayLongPress={500} onLongPress={() => setThemes(true)}>
          {all.slice(win.from, win.to).map((m, n) => {
            const i = win.from + n, mine = m.from === me;
            const lastOfRun = all[i + 1]?.from !== m.from;
            return (
              <View key={i} ref={i === win.mark ? marked : null}>
                {(i === 0 || m.at - all[i - 1].at > 36e5) && <Text style={s.day}>{i === 0 || day(all[i - 1].at) !== day(m.at) ? day(m.at) + ', ' : ''}{time(m.at)}</Text>}
                <View style={[s.line, mine && s.right]}>
                  {!mine && <View style={s.side}>{lastOfRun && face(28)}</View>}
                  <View style={[s.bubble, { backgroundColor: mine ? theme.mine : theme.theirs },
                    mine && { backgroundImage: `linear-gradient(180deg, ${theme.mine2}, ${theme.mine})`, backgroundAttachment: 'fixed' }, i === win.mark && s.marked,
                    all[i - 1]?.from === m.from && m.at - all[i - 1].at <= 36e5 && (mine ? { borderTopRightRadius: 5 } : { borderTopLeftRadius: 5 }),
                    !lastOfRun && all[i + 1]?.at - m.at <= 36e5 && (mine ? { borderBottomRightRadius: 5 } : { borderBottomLeftRadius: 5 })]}>
                    {m.photos.length > 0 && (
                      <View style={m.photos.length > 1 && s.grid}>
                        {m.photos.map((u, k) => <Media key={`${u}-${k}`} folder={folder} uri={u} style={m.photos.length > 1 && s.tile} onOpen={() => setFull({ list: m.photos, k })} />)}
                      </View>
                    )}
                    {m.videos.map((u, k) => <Media key={`${u}-${k}`} folder={folder} uri={u} kind="video" />)}
                    {m.audio.map((u, k) => <Media key={`${u}-${k}`} folder={folder} uri={u} kind="audio" />)}
                    {!!m.text && <Text style={s.text}>{m.text}</Text>}
                    {!!m.link && <Shared link={m.link} />}
                    {!!m.reactions && <Text style={s.stamp}>{m.reactions}</Text>}
                  </View>
                </View>
              </View>
            );
          })}
        </Pressable>
      </ScrollView>
      <View pointerEvents="none" style={[s.fade, { backgroundImage: `linear-gradient(180deg, ${theme.bg} 25%, ${theme.bg}00)` }]} />
      <View style={s.float} pointerEvents="box-none">
        <Pressable style={s.round} onPress={back}><Text style={s.icon}>‹</Text></Pressable>
        <Pressable style={{ alignItems: 'center' }} onPress={() => setView('profile')}>
          {face(58)}
          <View style={s.pill}>
            <Text style={s.name}>{nick} ›</Text>
            {!!user && <Text style={s.dim}>{user}</Text>}
          </View>
        </Pressable>
        <Pressable style={s.round} onPress={() => setView('profile')}><Text style={s.icon}>⋯</Text></Pressable>
      </View>
      {win.to < all.length && (
        <Pressable style={[s.button, { position: 'absolute', bottom: 16, alignSelf: 'center' }]} onPress={() => { goTo.current = 'end'; setWin(last()); }}><Text style={s.text}>Back to latest</Text></Pressable>
      )}
      {view && (
        <ScrollView style={[s.wall, s.slide, { backgroundColor: view === 'profile' ? '#0b0f14' : theme.bg }]} contentContainerStyle={{ padding: 12, gap: 12 }}>
          {button('‹ Back', () => setView(view === 'search' ? 'profile' : null))}
          {view === 'search' ? (
            <View style={{ gap: 10 }}>
              <TextInput autoFocus style={s.field} placeholder="Search messages" placeholderTextColor="#b9a" value={query} onChangeText={setQuery} />
              {h('input', {
                type: 'date',
                style: { colorScheme: 'dark', padding: 8 },
                onChange: e => {
                  const t = new Date(e.target.value + 'T00:00').getTime();
                  if (!t || !all.length) return;
                  const i = all.findIndex(m => m.at >= t);
                  jump(i < 0 ? all.length - 1 : i);
                },
              })}
              {!!query && !hits.length && <Text style={s.dim}>No matches. Try another word.</Text>}
              {hits.map(i => (
                <Pressable key={i} style={s.row} onPress={() => jump(i)}>
                  <Text style={s.dim}>{day(all[i].at)}</Text>
                  <Text style={s.text}>{all[i].text}</Text>
                </Pressable>
              ))}
            </View>
          ) : (
            <View style={{ gap: 16 }}>
              <View style={{ alignItems: 'center', gap: 12 }}>
                <Pressable onPress={pickAvatar}>{face(120)}</Pressable>
                <Text style={[s.name, { fontSize: 26 }]}>{nick}</Text>
              </View>
              <View style={[s.tabs, { gap: 28 }]}>
                {action('person', 'Profile', () => user ? Linking.openURL('https://instagram.com/' + user) : setNaming(true))}
                {action('search', 'Search', () => setView('search'))}
              </View>
              {item('brush', 'Customize', 'Theme and wallpaper', () => setThemes(true))}
              {item('tag', 'Nicknames', 'Name and username', () => setNaming(!naming))}
              {naming && (
                <View style={{ gap: 8 }}>
                  <TextInput style={s.field} value={nick} onChangeText={rename} placeholder="Nickname" placeholderTextColor="#999" />
                  <TextInput style={s.field} value={user} onChangeText={saveUser} placeholder="Instagram username" placeholderTextColor="#999" autoCapitalize="none" />
                </View>
              )}
              <View style={{ flexDirection: 'row' }}>
                {Object.keys(media).map(k => (
                  <Pressable key={k} style={[s.tab, tab === k && s.tabOn]} onPress={() => { setTab(k); setCount(60); }}><Icon name={k} /></Pressable>
                ))}
              </View>
              {!media[tab].length && <Text style={s.dim}>Nothing here in this export.</Text>}
              <View style={s.gallery}>
                {tab === 'media' && media.media.slice(0, count).map((x, idx) => (
                  <View key={`${x.u}-${idx}`} style={s.cell}>
                    <Media folder={folder} uri={x.u} kind={x.kind} tile style={s.fillTile} onOpen={() => setFull({ list: photos, k: Math.max(0, photos.indexOf(x.u)) })} />
                  </View>
                ))}
                {tab !== 'media' && media[tab].slice(0, count / 6).map(({ m, i }) => (
                  <View key={i} style={[s.row, { width: '100%' }]}>
                    <Shared link={m.link} />
                    <Text style={s.dim} onPress={() => jump(i)}>Go to message, {day(m.at)}</Text>
                  </View>
                ))}
              </View>
              {media[tab].length > (tab === 'media' ? count : count / 6) && button('Show more', () => setCount(count + 60))}
            </View>
          )}
        </ScrollView>
      )}
      {themes && (
        <View style={s.picker}>
          <View style={s.tabs}>{THEMES.map((t, k) => button(t.name, () => choose(k), theme === t))}</View>
          <View style={s.tabs}>{button('Choose wallpaper', () => { pickWall(); setThemes(false); })}{button('Close', () => setThemes(false))}</View>
        </View>
      )}
      <Modal visible={!!full} animationType="fade" transparent onRequestClose={() => setFull(null)}>
        <View style={s.viewer}>
          {full && <Media key={full.list[full.k]} folder={folder} uri={full.list[full.k]} fit="contain" style={s.wall} onOpen={() => setFull(null)} />}
          {full && full.list.length > 1 && (
            <Pressable style={[s.button, { position: 'absolute', bottom: 24 }]} onPress={() => setFull({ ...full, k: (full.k + 1) % full.list.length })}>
              <Text style={s.text}>Next ({full.k + 1}/{full.list.length})</Text>
            </Pressable>
          )}
        </View>
      </Modal>
    </View>
  );
}
