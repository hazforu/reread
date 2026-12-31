import { createElement as h, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Image, Linking, Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { load, save } from './files';
import { chatTitle, exportThreadJson } from './parse';
import useBack from './useBack';
import s from './styles';
import Icon from './Icon';

const STEP = 80;
const MAX = 400;
const IG_MEDIA = /instagram\.com\/(?:[^/]+\/)?(reel|p|tv)\/([\w-]+)/;
const AVATAR_GRADS = [
  ['#405de6', '#c13584'],
  ['#00b4db', '#0083b0'],
  ['#f953c6', '#b91d73'],
  ['#f7971e', '#ff5858'],
  ['#5b51d8', '#833ab4'],
  ['#11998e', '#38ef7d'],
];

const dayLabel = at => new Date(at).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
const fullDay = at => new Date(at).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
const timeLabel = at => new Date(at).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });

function gradFor(name) {
  let n = 0;
  for (let i = 0; i < (name || '').length; i++) n = (n + name.charCodeAt(i)) % AVATAR_GRADS.length;
  return AVATAR_GRADS[n];
}

function hostOf(link) {
  try { return new URL(link).hostname.replace(/^www\./, ''); }
  catch { return link; }
}

function pickImage(done) {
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
      .catch(() => { });
    return () => {
      gone = true;
      if (current.current) {
        URL.revokeObjectURL(current.current);
        current.current = null;
      }
    };
  }, [key]);
  return [
    url,
    () => pickImage(f => { touched.current = true; save(key, f).catch(() => { }); replace(URL.createObjectURL(f)); }),
    () => { touched.current = true; save(key, null).catch(() => { }); replace(null); },
  ];
}

export function Avatar({ uri, name, size }) {
  if (uri) return <Image source={{ uri }} style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: '#1c1c1e' }} />;
  const [a, b] = gradFor(name);
  const letter = (name || '?').trim()[0]?.toUpperCase() || '?';
  return (
    <View style={[s.blank, { width: size, height: size, borderRadius: size / 2, backgroundImage: `linear-gradient(135deg, ${a}, ${b})` }]}>
      <Text style={[s.blankText, { fontSize: Math.round(size * 0.42) }]}>{letter}</Text>
    </View>
  );
}

export const THEMES = [
  {
    name: 'Classic',
    bg: '#0c1014',
    backdrop: 'radial-gradient(circle at 18% 22%, rgba(55,151,240,0.20), transparent 45%), radial-gradient(circle at 82% 74%, rgba(193,53,132,0.20), transparent 48%), linear-gradient(180deg, #10151c 0%, #0a0d12 100%)',
    grad: 'linear-gradient(180deg, #3797f0 0%, #6a3df0 48%, #d62976 100%)',
    mine: '#6a3df0',
    theirs: '#1f252e',
  },
  {
    name: 'Love',
    bg: '#34053a',
    backdrop: 'radial-gradient(circle at 22% 18%, rgba(255,46,151,0.34), transparent 44%), radial-gradient(circle at 78% 76%, rgba(180,30,190,0.36), transparent 48%), linear-gradient(180deg, #4b074c 0%, #24032c 100%)',
    grad: 'linear-gradient(135deg, #ff2a7f 0%, #e12676 100%)',
    mine: '#ff237f',
    theirs: '#572863',
    hearts: true,
  },
  {
    name: 'Ocean',
    bg: '#051d33',
    backdrop: 'radial-gradient(circle at 16% 20%, rgba(0,198,255,0.28), transparent 46%), radial-gradient(circle at 86% 78%, rgba(0,114,255,0.28), transparent 50%), linear-gradient(180deg, #072947 0%, #041526 100%)',
    grad: 'linear-gradient(180deg, #00b4ff 0%, #0072ff 60%, #1d4ed8 100%)',
    mine: '#0072ff',
    theirs: '#143957',
  },
  {
    name: 'Sunset',
    bg: '#28100a',
    backdrop: 'radial-gradient(circle at 18% 22%, rgba(255,154,60,0.30), transparent 46%), radial-gradient(circle at 84% 76%, rgba(230,57,70,0.28), transparent 48%), linear-gradient(180deg, #3b170c 0%, #1c0a07 100%)',
    grad: 'linear-gradient(180deg, #ff9f43 0%, #ff5e3a 55%, #d63031 100%)',
    mine: '#ff5e3a',
    theirs: '#4a2117',
  },
  {
    name: 'Forest',
    bg: '#082419',
    backdrop: 'radial-gradient(circle at 18% 22%, rgba(46,196,182,0.26), transparent 46%), radial-gradient(circle at 82% 76%, rgba(16,185,129,0.26), transparent 48%), linear-gradient(180deg, #0b3324 0%, #051811 100%)',
    grad: 'linear-gradient(180deg, #12b886 0%, #0ca678 55%, #087f5b 100%)',
    mine: '#0ca678',
    theirs: '#183f30',
  },
  {
    name: 'Mono',
    bg: '#141416',
    backdrop: 'radial-gradient(circle at 20% 24%, rgba(255,255,255,0.08), transparent 45%), radial-gradient(circle at 80% 76%, rgba(160,160,170,0.07), transparent 45%)',
    grad: 'linear-gradient(180deg, #5a5a60 0%, #3e3e42 100%)',
    mine: '#48484a',
    theirs: '#262629',
  },
];

function LoveHearts() {
  const spots = [
    { x: 18, y: 12, s: 54, o: 0.24 },
    { x: 76, y: 18, s: 38, o: 0.16 },
    { x: 34, y: 36, s: 66, o: 0.22 },
    { x: 84, y: 48, s: 46, o: 0.18 },
    { x: 14, y: 66, s: 74, o: 0.20 },
    { x: 64, y: 74, s: 52, o: 0.24 },
    { x: 42, y: 88, s: 40, o: 0.16 },
  ];
  return (
    <View style={s.wall} pointerEvents="none">
      {spots.map((p, idx) => h(
        'svg',
        {
          key: idx,
          viewBox: '0 0 24 24',
          width: p.s,
          height: p.s,
          style: {
            position: 'absolute',
            left: `${p.x}%`,
            top: `${p.y}%`,
            opacity: p.o,
            filter: 'blur(3px)',
            transform: 'translate(-50%, -50%)',
          },
        },
        h('path', {
          d: 'M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z',
          fill: '#e855c4',
        }),
      ))}
    </View>
  );
}

function Shared({ link, owner, reactions, ringColor, mine, compact, onMenu }) {
  const [show, setShow] = useState(false);
  const [copied, setCopied] = useState(false);
  const code = link.match(IG_MEDIA);
  if (!code) {
    return (
      <Pressable style={s.linkCard} onPress={() => Linking.openURL(link)}>
        <View style={s.linkIconBox}><Icon name="link" size={16} color="#ffffff" /></View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={s.linkHost} numberOfLines={1}>{hostOf(link)}</Text>
          <Text style={s.linkUrl} numberOfLines={1}>{link}</Text>
        </View>
      </Pressable>
    );
  }
  const kind = code[1] === 'reel' ? 'Reel' : code[1] === 'tv' ? 'IGTV' : 'Post';
  const [a, b] = gradFor(owner || code[2]);
  const copy = () => {
    navigator.clipboard?.writeText(link).catch(() => { });
    setCopied(true);
    setTimeout(() => setCopied(false), 1400);
  };
  const card = (
    <View style={s.reelOuter}>
      <View
        style={[
          s.reelCard,
          compact && { width: '100%', height: 320 },
          !show && { backgroundImage: `linear-gradient(155deg, ${a}88 0%, #24182c 52%, ${b}77 100%)` },
        ]}
      >
        {show ? (
          h('iframe', {
            src: `https://www.instagram.com/${code[1]}/${code[2]}/embed`,
            style: { width: '100%', height: '100%', border: 0, background: '#000', display: 'block' },
            allowFullScreen: true,
          })
        ) : (
          <Pressable style={{ flex: 1 }} onPress={() => setShow(true)} onLongPress={onMenu}>
            <View style={[s.reelScrimTop, { backgroundImage: 'linear-gradient(180deg, rgba(0,0,0,0.45) 0%, transparent 100%)' }]} pointerEvents="none" />
            <View style={[s.reelScrimBottom, { backgroundImage: 'linear-gradient(0deg, rgba(0,0,0,0.48) 0%, transparent 100%)' }]} pointerEvents="none" />
            <View style={s.reelTop}>
              <Avatar name={owner || 'R'} size={24} />
              <Text style={s.reelOwner} numberOfLines={1}>{owner || `Instagram ${kind}`}</Text>
            </View>
            <View style={s.reelCenter}>
              <Icon name="playFill" size={42} color="#ffffff" fill="#ffffff" strokeWidth={0.5} />
            </View>
            <View style={s.reelBottom}>
              <View style={s.reelBadge}>
                <Icon name="playFill" size={12} color="#1a1a1a" fill="#1a1a1a" strokeWidth={0.5} />
              </View>
            </View>
          </Pressable>
        )}
      </View>
      {!!reactions && (
        <View style={[s.reelReaction, { borderColor: ringColor || '#000000' }]}>
          <Text style={s.reactionText}>{reactions}</Text>
        </View>
      )}
    </View>
  );
  if (compact) return card;
  return (
    <View style={[s.reelRow, !mine && { flexDirection: 'row-reverse' }]}>
      <View style={s.reelSide}>
        <Pressable style={s.reelSideBtn} onPress={() => Linking.openURL(link)}>
          <Icon name="send" size={15} color="#ffffff" />
        </Pressable>
        <Pressable style={s.reelSideBtn} onPress={copy}>
          <Icon name={copied ? 'check' : 'copy'} size={15} color={copied ? '#34d399' : '#ffffff'} />
        </Pressable>
      </View>
      {card}
    </View>
  );
}

const WAVE_BARS = [9, 16, 22, 12, 24, 18, 10, 20, 26, 14, 18, 24, 11, 17, 22, 15, 19, 12, 21, 13];

function formatDuration(sec) {
  const total = Math.max(0, Math.round(sec || 0));
  const m = Math.floor(total / 60);
  const rem = total % 60;
  return `${m}:${String(rem).padStart(2, '0')}`;
}

function VoiceNote({ url }) {
  const audioRef = useRef(null);
  const [playing, setPlaying] = useState(false);
  const [cur, setCur] = useState(0);
  const [dur, setDur] = useState(0);
  const toggle = () => {
    const el = audioRef.current;
    if (!el) return;
    if (el.paused) el.play().catch(() => { });
    else el.pause();
  };
  const seek = idx => {
    const el = audioRef.current;
    if (!el || !dur) return;
    el.currentTime = ((idx + 0.5) / WAVE_BARS.length) * dur;
  };
  const progress = dur ? cur / dur : 0;
  return (
    <View style={s.voiceRow}>
      {h('audio', {
        ref: audioRef,
        src: url,
        preload: 'metadata',
        onLoadedMetadata: e => setDur(e.target.duration || 0),
        onTimeUpdate: e => setCur(e.target.currentTime || 0),
        onPlay: () => setPlaying(true),
        onPause: () => setPlaying(false),
        onEnded: () => { setPlaying(false); setCur(0); },
        style: { display: 'none' },
      })}
      <Pressable style={s.voiceBtn} onPress={toggle}>
        <Icon name={playing ? 'pause' : 'playFill'} size={13} color="#ffffff" fill="#ffffff" strokeWidth={0.5} />
      </Pressable>
      <View style={s.voiceBars}>
        {WAVE_BARS.map((height, idx) => {
          const active = idx / WAVE_BARS.length <= progress;
          return (
            <Pressable key={idx} onPress={() => seek(idx)} style={{ height: 28, justifyContent: 'center' }}>
              <View style={[s.voiceBar, { height, backgroundColor: active ? '#ffffff' : 'rgba(255,255,255,0.38)' }]} />
            </Pressable>
          );
        })}
      </View>
      <Text style={s.voiceTime}>{formatDuration(playing ? cur : dur)}</Text>
    </View>
  );
}

function Media({ folder, uri, kind, onOpen, onMenu, style, fit, tile, fullscreen }) {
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
  if (url === null) {
    if (tile) {
      return (
        <View style={[s.fillTile, { alignItems: 'center', justifyContent: 'center', backgroundColor: '#161618' }]}>
          <Icon name="image" size={20} color="#525256" />
        </View>
      );
    }
    return (
      <View style={s.missingBox}>
        <Icon name="image" size={20} color="#737373" />
        <Text style={s.muted}>File not in export</Text>
      </View>
    );
  }
  if (url === undefined) {
    if (kind === 'audio') return null;
    return <View style={tile ? s.fillTile : (style || s.photo)} />;
  }
  if (kind === 'audio') return <VoiceNote url={url} />;
  if (kind === 'video') {
    if (tile) {
      return (
        <Pressable style={{ width: '100%', height: '100%', cursor: 'pointer' }} onPress={onOpen}>
          {h('video', {
            preload: 'metadata',
            muted: true,
            src: url,
            style: { width: '100%', height: '100%', objectFit: 'cover', display: 'block', pointerEvents: 'none' },
          })}
          <View style={s.videoTileBadge} pointerEvents="none">
            <Icon name="playFill" size={11} color="#ffffff" fill="#ffffff" strokeWidth={0.5} />
          </View>
        </Pressable>
      );
    }
    if (fullscreen) {
      return h('video', {
        controls: true,
        autoPlay: true,
        src: url,
        style: { maxWidth: '100%', maxHeight: '100%', width: '100%', height: '100%', objectFit: 'contain', display: 'block' },
      });
    }
    return h('video', {
      controls: true,
      preload: 'metadata',
      src: url,
      style: { width: 230, height: 300, borderRadius: 18, display: 'block', background: '#000' },
    });
  }
  return (
    <Pressable style={fit ? s.wall : { cursor: 'pointer' }} onPress={onOpen} onLongPress={onMenu}>
      <Image source={{ uri: url }} style={style || s.photo} resizeMode={fit || 'cover'} />
    </Pressable>
  );
}

function HighlightText({ text, query, style }) {
  const q = query.trim();
  if (!q) return <Text style={style} numberOfLines={2}>{text}</Text>;
  const lower = text.toLowerCase();
  const idx = lower.indexOf(q.toLowerCase());
  if (idx < 0) return <Text style={style} numberOfLines={2}>{text}</Text>;
  const before = text.slice(0, idx);
  const match = text.slice(idx, idx + q.length);
  const after = text.slice(idx + q.length);
  return (
    <Text style={style} numberOfLines={2}>
      {before}
      <Text style={s.hitMatch}>{match}</Text>
      {after}
    </Text>
  );
}

function msgKey(m, i) {
  return `${m.at}:${m.from}:${i}`;
}

function msgSnippet(m) {
  if (m.text) return m.text;
  if (m.photos.length > 1) return `${m.photos.length} photos`;
  if (m.photos.length === 1) return 'Photo';
  if (m.videos.length) return 'Video';
  if (m.audio.length) return 'Voice message';
  if (m.gifs?.length) return 'GIF';
  if (typeof m.callDuration === 'number') return m.callDuration > 0 ? `Call · ${formatDuration(m.callDuration)}` : 'Missed call';
  if (m.link && IG_MEDIA.test(m.link)) return IG_MEDIA.exec(m.link)[1] === 'reel' ? 'Reel' : 'Post';
  if (m.link) return hostOf(m.link);
  return 'Attachment';
}

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function renderMarked(text, query) {
  const q = (query || '').trim();
  if (!q) return text;
  const idx = text.toLowerCase().indexOf(q.toLowerCase());
  if (idx < 0) return text;
  return (
    <>
      {text.slice(0, idx)}
      <Text style={s.markText}>{text.slice(idx, idx + q.length)}</Text>
      {text.slice(idx + q.length)}
    </>
  );
}

export default function Chat({ thread, folder, me, back, initialJump = -1, initialQuery = '', allThreads = [], onMerge, onHide }) {
  const all = thread.messages;
  const last = () => ({ from: Math.max(0, all.length - STEP), to: all.length, mark: -1 });
  const [win, setWin] = useState(() => (
    initialJump >= 0
      ? { from: Math.max(0, initialJump - STEP / 2), to: Math.min(all.length, initialJump + STEP / 2), mark: initialJump }
      : last()
  ));
  const [query, setQuery] = useState(initialQuery);
  const [markQuery, setMarkQuery] = useState(initialQuery);
  const [flashIdx, setFlashIdx] = useState(initialJump);
  const [view, setView] = useState(null);
  const [themes, setThemes] = useState(false);
  const [mergeOpen, setMergeOpen] = useState(false);
  const [mergeConfirm, setMergeConfirm] = useState(null);
  const [tab, setTab] = useState('media');
  const [tabDir, setTabDir] = useState(0);
  const [dragX, setDragX] = useState(0);
  const [naming, setNaming] = useState(false);
  const [menuIdx, setMenuIdx] = useState(-1);
  const [revealX, setRevealX] = useState(0);
  const [revealing, setRevealing] = useState(false);
  const [saved, setSaved] = useState(() => new Set(readJson('saved:' + thread.id, [])));
  const [pinned, setPinned] = useState(() => localStorage.getItem('pin:' + thread.id) || '');
  const [copiedIdx, setCopiedIdx] = useState(-1);
  const [user, setUser] = useState(() => localStorage.getItem('user:' + thread.id) || '');
  const [count, setCount] = useState(60);
  const [theme, setTheme] = useState(() => THEMES[Number(localStorage.getItem('theme:' + thread.id))] || THEMES[0]);
  const [full, setFull] = useState(null);
  const [nick, setNick] = useState(() => localStorage.getItem('nick:' + thread.id) || '');
  const [avatar, pickAvatar] = useSaved('avatar:' + thread.id);
  const [wall, pickWall, clearWall] = useSaved('wall:' + thread.id);
  const scroll = useRef(null);
  const marked = useRef(null);
  const goTo = useRef(initialJump >= 0 ? 'mark' : 'end');
  const swipe = useRef(null);
  const chatSwipe = useRef(null);

  useBack(view !== null, () => setView(null));
  useBack(themes, () => setThemes(false));
  useBack(mergeOpen, () => { setMergeConfirm(null); setMergeOpen(false); });
  useBack(menuIdx >= 0, () => setMenuIdx(-1));
  useBack(!!full, () => setFull(null));

  useLayoutEffect(() => {
    if (!goTo.current) return;
    if (goTo.current === 'end') scroll.current?.scrollToEnd({ animated: false });
    else marked.current?.scrollIntoView({ block: 'center' });
    goTo.current = null;
  }, [win]);

  useEffect(() => {
    if (!full) return;
    const onKey = e => {
      if (e.key === 'Escape') setFull(null);
      else if (e.key === 'ArrowRight' && full.list.length > 1) {
        setFull(f => f && { ...f, k: (f.k + 1) % f.list.length });
      } else if (e.key === 'ArrowLeft' && full.list.length > 1) {
        setFull(f => f && { ...f, k: (f.k - 1 + f.list.length) % f.list.length });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [full]);

  const hits = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const out = [];
    for (let i = all.length - 1; i >= 0 && out.length < 200; i--) {
      if (!all[i].isSystem && all[i].text.toLowerCase().includes(q)) out.push(i);
    }
    return out;
  }, [all, query]);

  const media = useMemo(() => {
    const newest = all.map((m, i) => ({ m, i })).reverse();
    return {
      media: newest.flatMap(x => [
        ...x.m.photos.map(u => ({ u, kind: 'photo' })),
        ...(x.m.gifs || []).map(u => ({ u, kind: 'photo' })),
        ...x.m.videos.map(u => ({ u, kind: 'video' })),
      ]),
      play: newest.filter(x => IG_MEDIA.test(x.m.link)),
      mic: newest.flatMap(x => x.m.audio.map(u => ({ m: x.m, i: x.i, u }))),
      link: newest.filter(x => x.m.link && !IG_MEDIA.test(x.m.link)),
      star: newest.filter(x => saved.has(msgKey(x.m, x.i))),
    };
  }, [all, saved]);
  const inChat = thread.people.includes(me);
  const isGroup = thread.people.length > 2 || !inChat;
  const tabKeys = Object.keys(media);
  const switchTab = next => {
    const curIdx = tabKeys.indexOf(tab);
    const nextIdx = tabKeys.indexOf(next);
    if (nextIdx < 0 || nextIdx === curIdx) return;
    setTabDir(nextIdx > curIdx ? 1 : -1);
    setTab(next);
    setCount(60);
  };
  const onTabTouchStart = e => {
    const t = e.touches?.[0];
    if (!t) return;
    swipe.current = { x: t.clientX, y: t.clientY, lock: null };
  };
  const onTabTouchMove = e => {
    const s0 = swipe.current;
    const t = e.touches?.[0];
    if (!s0 || !t) return;
    const dx = t.clientX - s0.x;
    const dy = t.clientY - s0.y;
    if (!s0.lock && (Math.abs(dx) > 10 || Math.abs(dy) > 10)) {
      s0.lock = Math.abs(dx) > Math.abs(dy) * 1.25 ? 'x' : 'y';
    }
    if (s0.lock === 'x') {
      const idx = tabKeys.indexOf(tab);
      const atEdge = (idx === 0 && dx > 0) || (idx === tabKeys.length - 1 && dx < 0);
      setDragX(atEdge ? dx * 0.25 : dx * 0.55);
    }
  };
  const onTabTouchEnd = e => {
    const s0 = swipe.current;
    const t = e.changedTouches?.[0];
    swipe.current = null;
    setDragX(0);
    if (!s0 || !t || s0.lock !== 'x') return;
    const dx = t.clientX - s0.x;
    const idx = tabKeys.indexOf(tab);
    if (dx < -48 && idx < tabKeys.length - 1) switchTab(tabKeys[idx + 1]);
    else if (dx > 48 && idx > 0) switchTab(tabKeys[idx - 1]);
  };
  const pinnedEntry = useMemo(() => {
    if (!pinned) return null;
    const i = all.findIndex((m, idx) => msgKey(m, idx) === pinned);
    return i >= 0 ? { m: all[i], i } : null;
  }, [all, pinned]);

  const toggleSave = (m, i) => {
    const key = msgKey(m, i);
    setSaved(prev => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      localStorage.setItem('saved:' + thread.id, JSON.stringify([...next]));
      return next;
    });
  };
  const togglePin = (m, i) => {
    const key = msgKey(m, i);
    setPinned(prev => {
      const next = prev === key ? '' : key;
      if (next) localStorage.setItem('pin:' + thread.id, next);
      else localStorage.removeItem('pin:' + thread.id);
      return next;
    });
  };

  useEffect(() => {
    if (flashIdx < 0) return;
    const t = setTimeout(() => setFlashIdx(-1), 1900);
    return () => clearTimeout(t);
  }, [flashIdx]);

  const jump = (i, highlightTerm = '') => {
    goTo.current = 'mark';
    setFlashIdx(i);
    setMarkQuery(highlightTerm);
    setWin({ from: Math.max(0, i - STEP / 2), to: Math.min(all.length, i + STEP / 2), mark: i });
    setView(null);
  };

  const saveUser = v => {
    const u = v.replace(/[^\w.]/g, '');
    setUser(u);
    localStorage.setItem('user:' + thread.id, u);
  };
  const rename = v => {
    setNick(v);
    if (v) localStorage.setItem('nick:' + thread.id, v);
    else localStorage.removeItem('nick:' + thread.id);
  };
  const choose = k => {
    setTheme(THEMES[k]);
    localStorage.setItem('theme:' + thread.id, String(k));
    clearWall();
  };
  const openThemes = () => {
    setView(null);
    setThemes(true);
  };

  const onScroll = ({ nativeEvent: e }) => {
    const top = e.contentOffset.y;
    const bottom = e.contentSize.height - top - e.layoutMeasurement.height;
    if (top < 600 && win.from > 0) {
      const node = scroll.current?.getScrollableNode?.();
      if (node && node.scrollTop < 1) node.scrollTop = 1;
      const from = Math.max(0, win.from - STEP);
      setWin(w => ({ ...w, from, to: Math.min(w.to, from + MAX) }));
    } else if (bottom < 600 && win.to < all.length) {
      const to = Math.min(all.length, win.to + STEP);
      setWin(w => ({ ...w, to, from: Math.max(w.from, to - MAX) }));
    }
  };

  const openDm = () => {
    if (user) Linking.openURL(`https://ig.me/m/${user}`);
    else {
      setView('profile');
      setNaming(true);
    }
  };
  const copyText = (text, i) => {
    navigator.clipboard?.writeText(text).catch(() => { });
    setCopiedIdx(i);
    setTimeout(() => setCopiedIdx(c => (c === i ? -1 : c)), 1400);
  };
  const onChatTouchStart = e => {
    const t = e.touches?.[0];
    if (!t) return;
    chatSwipe.current = { x: t.clientX, y: t.clientY, lock: null };
  };
  const onChatTouchMove = e => {
    const s0 = chatSwipe.current;
    const t = e.touches?.[0];
    if (!s0 || !t) return;
    const dx = t.clientX - s0.x;
    const dy = t.clientY - s0.y;
    if (!s0.lock && (Math.abs(dx) > 10 || Math.abs(dy) > 10)) {
      s0.lock = Math.abs(dx) > Math.abs(dy) * 1.25 && dx < 0 ? 'x' : 'y';
      if (s0.lock === 'x') setRevealing(true);
    }
    if (s0.lock === 'x') {
      const clamped = Math.max(-64, Math.min(0, dx * 0.72));
      setRevealX(clamped);
    }
  };
  const onChatTouchEnd = () => {
    chatSwipe.current = null;
    setRevealing(false);
    setRevealX(0);
  };
  const revealOpacity = Math.min(1, Math.abs(revealX) / 42);
  const displayName = nick || chatTitle(thread, me);

  const action = (icon, label, onPress) => (
    <Pressable style={s.actionBtn} onPress={onPress}>
      <View style={s.actionCircle}><Icon name={icon} size={20} /></View>
      <Text style={s.actionLabel}>{label}</Text>
    </Pressable>
  );

  const menuItem = (icon, label, sublabel, onPress) => (
    <Pressable style={s.menuItem} onPress={onPress}>
      <Icon name={icon} size={22} />
      <View style={{ flex: 1 }}>
        <Text style={s.menuItemText}>{label}</Text>
        <Text style={s.menuItemSub}>{sublabel}</Text>
      </View>
      <Icon name="chevronRight" size={18} color="#525256" />
    </Pressable>
  );

  return (
    <View style={[s.chat, { backgroundColor: theme.bg }]}>
      {!wall && <View style={[s.wall, { backgroundImage: theme.backdrop }]} pointerEvents="none" />}
      {!wall && theme.hearts && <LoveHearts />}
      {wall && <Image source={{ uri: wall }} style={s.wall} resizeMode="cover" />}
      {wall && <View style={[s.wall, { backgroundColor: 'rgba(0,0,0,0.42)' }]} pointerEvents="none" />}

      <View
        pointerEvents="none"
        style={[
          s.floatFade,
          { backgroundImage: `linear-gradient(180deg, ${wall ? 'rgba(0,0,0,0.72)' : theme.bg} 18%, transparent 100%)` },
        ]}
      />
      <View style={s.floatHeader} pointerEvents="box-none">
        <Pressable style={s.floatCircle} onPress={back}>
          <Icon name="arrowLeft" size={21} color="#ffffff" />
        </Pressable>
        <Pressable style={s.floatCenter} onPress={() => setView('profile')}>
          <Avatar uri={avatar} name={displayName} size={50} />
          <View style={s.floatPill}>
            <Text style={s.headerName} numberOfLines={1}>{displayName} ›</Text>
            {user ? (
              <Text style={s.headerSub} numberOfLines={1}>{user}</Text>
            ) : !inChat ? (
              <Text style={s.headerSub} numberOfLines={1}>Viewing as {me}</Text>
            ) : null}
          </View>
        </Pressable>
        <Pressable style={s.floatCircle} onPress={() => setView('profile')}>
          <Icon name="more" size={22} color="#ffffff" />
        </Pressable>
      </View>

      {pinnedEntry && (
        <View
          style={[
            s.pinBanner,
            {
              backgroundColor: wall ? 'rgba(18,12,22,0.78)' : `${theme.theirs}e6`,
              backdropFilter: 'blur(16px)',
              WebkitBackdropFilter: 'blur(16px)',
            },
          ]}
        >
          <View style={s.pinBar} />
          <Pressable style={s.pinBody} onPress={() => jump(pinnedEntry.i)}>
            <Text style={s.pinLabel}>Pinned message</Text>
            <Text style={s.pinText} numberOfLines={1}>{msgSnippet(pinnedEntry.m)}</Text>
          </Pressable>
          <Pressable style={s.iconBtn} onPress={() => togglePin(pinnedEntry.m, pinnedEntry.i)}>
            <Icon name="close" size={16} color="#a8a8a8" />
          </Pressable>
        </View>
      )}

      <ScrollView
        ref={scroll}
        onScroll={onScroll}
        scrollEventThrottle={32}
        onTouchStart={onChatTouchStart}
        onTouchMove={onChatTouchMove}
        onTouchEnd={onChatTouchEnd}
        onTouchCancel={onChatTouchEnd}
        style={{ touchAction: 'pan-y' }}
        contentContainerStyle={{ flexGrow: 1, paddingTop: pinnedEntry ? 164 : 108, paddingBottom: 78 }}
      >
        {all.slice(win.from, win.to).map((m, n) => {
          const i = win.from + n;
          const mine = inChat && m.from === me;
          const prev = all[i - 1];
          const next = all[i + 1];
          const showDay = i === 0 || m.at - prev.at > 36e5;
          const prevSame = !showDay && !prev?.isSystem && prev?.from === m.from;
          const nextSame = !next?.isSystem && next?.from === m.from && next.at - m.at <= 36e5;
          if (m.isSystem) {
            return (
              <View key={i} ref={i === win.mark ? marked : null}>
                {showDay && (
                  <Text style={s.day}>
                    {i === 0 || fullDay(prev.at) !== fullDay(m.at) ? `${dayLabel(m.at)}, ` : ''}
                    {timeLabel(m.at)}
                  </Text>
                )}
                <Text style={s.systemEvent}>{m.text}</Text>
              </View>
            );
          }
          const gifs = m.gifs || [];
          const hasCall = typeof m.callDuration === 'number';
          const onlyMedia = !m.text && !m.link && !hasCall && m.audio.length === 0 && (m.photos.length > 0 || gifs.length > 0 || m.videos.length > 0);
          const hasReel = !!m.link && IG_MEDIA.test(m.link) && m.photos.length === 0 && gifs.length === 0 && m.videos.length === 0 && m.audio.length === 0;
          const radii = [
            prevSame && (mine ? { borderTopRightRadius: 5 } : { borderTopLeftRadius: 5 }),
            nextSame && (mine ? { borderBottomRightRadius: 5 } : { borderBottomLeftRadius: 5 }),
          ];
          const key = msgKey(m, i);
          const isSaved = saved.has(key);
          const isPinned = pinned === key;
          const isFlashed = flashIdx === i;
          const openMenu = () => setMenuIdx(i);
          const senderName = m.from || displayName;
          return (
            <View key={i} ref={i === win.mark ? marked : null} style={isFlashed && s.jumpFlash}>
              {showDay && (
                <Text style={s.day}>
                  {i === 0 || fullDay(prev.at) !== fullDay(m.at) ? `${dayLabel(m.at)}, ` : ''}
                  {timeLabel(m.at)}
                </Text>
              )}
              {isGroup && !mine && !prevSame && (
                <Text style={s.senderLabel}>{senderName}</Text>
              )}
              <View style={[s.line, mine && s.right, { marginTop: showDay ? 0 : prevSame ? 2 : isGroup && !mine ? 6 : 10 }]}>
                <Text
                  pointerEvents="none"
                  style={[
                    s.swipeTime,
                    {
                      opacity: revealOpacity,
                      transition: revealing ? 'none' : 'opacity 200ms ease-out',
                    },
                  ]}
                >
                  {timeLabel(m.at)}
                </Text>
                <View
                  style={[
                    {
                      flex: 1,
                      flexDirection: 'row',
                      alignItems: 'flex-end',
                      justifyContent: mine ? 'flex-end' : 'flex-start',
                      transform: [{ translateX: revealX }],
                      transition: revealing ? 'none' : 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)',
                    },
                  ]}
                >
                {!mine && (
                  <View style={s.side}>
                    {!nextSame && <Avatar uri={isGroup ? null : avatar} name={isGroup ? senderName : displayName} size={28} />}
                  </View>
                )}
                <View style={[s.bubbleWrap, hasReel && { alignItems: mine ? 'flex-end' : 'flex-start', marginBottom: m.reactions && !m.text ? 12 : 2, gap: 4 }]}>
                  {hasReel ? (
                    <>
                      <Shared
                        link={m.link}
                        owner={m.shareOwner}
                        reactions={!m.text ? m.reactions : ''}
                        ringColor={theme.bg}
                        mine={mine}
                        onMenu={openMenu}
                      />
                      {!!m.text && (
                        <View
                          style={[
                            s.bubble,
                            { alignSelf: mine ? 'flex-end' : 'flex-start', backgroundColor: mine ? theme.mine : theme.theirs },
                            mine && { backgroundImage: theme.grad },
                          ]}
                        >
                          <Pressable onPress={openMenu} onLongPress={openMenu} style={{ cursor: 'auto' }}>
                            <Text style={[s.text, { userSelect: 'text' }, !mine && { color: '#f3f5f7' }]}>
                              {renderMarked(m.text, win.mark === i ? markQuery : '')}
                            </Text>
                          </Pressable>
                        </View>
                      )}
                    </>
                  ) : (
                    <View
                      style={[
                        s.bubble,
                        !onlyMedia && { backgroundColor: mine ? theme.mine : theme.theirs },
                        !onlyMedia && mine && { backgroundImage: theme.grad },
                        onlyMedia && s.mediaBubble,
                        radii,
                      ]}
                    >
                      {m.photos.length > 0 && (
                        <View style={[m.photos.length > 1 ? s.grid : null, (m.text || m.link || gifs.length > 0) && { marginBottom: 6 }]}>
                          {m.photos.map((u, k) => (
                            <Media
                              key={`${u}-${k}`}
                              folder={folder}
                              uri={u}
                              style={m.photos.length > 1 ? s.tile : s.photo}
                              onOpen={() => setFull({ list: m.photos.map(p => ({ u: p, kind: 'photo' })), k })}
                              onMenu={openMenu}
                            />
                          ))}
                        </View>
                      )}
                      {gifs.map((u, k) => (
                        <View key={`${u}-${k}`} style={(m.text || m.link) && { marginBottom: 6 }}>
                          <Media
                            folder={folder}
                            uri={u}
                            style={s.photo}
                            onOpen={() => setFull({ list: gifs.map(g => ({ u: g, kind: 'photo' })), k })}
                            onMenu={openMenu}
                          />
                        </View>
                      ))}
                      {m.videos.map((u, k) => (
                        <View key={`${u}-${k}`} style={(m.text || m.link) && { marginBottom: 6 }}>
                          <Media folder={folder} uri={u} kind="video" />
                        </View>
                      ))}
                      {m.audio.map((u, k) => <Media key={`${u}-${k}`} folder={folder} uri={u} kind="audio" />)}
                      {hasCall && (
                        <View style={s.callRow}>
                          <View style={[s.callIcon, m.callDuration === 0 && { backgroundColor: 'rgba(255,82,82,0.22)' }]}>
                            <Icon name="phone" size={15} color={m.callDuration === 0 ? '#ff6b6b' : '#ffffff'} />
                          </View>
                          <View>
                            <Text style={s.callText}>{m.callDuration > 0 ? 'Audio call' : 'Missed call'}</Text>
                            {m.callDuration > 0 && <Text style={s.callSub}>{formatDuration(m.callDuration)}</Text>}
                          </View>
                        </View>
                      )}
                      {!!m.text && (
                        <Pressable onPress={openMenu} onLongPress={openMenu} style={{ cursor: 'auto' }}>
                          <Text style={[s.text, { userSelect: 'text' }, !mine && { color: '#f3f5f7' }]}>
                            {renderMarked(m.text, win.mark === i ? markQuery : '')}
                          </Text>
                        </Pressable>
                      )}
                      {!!m.link && (
                        <View style={m.text && { marginTop: 8 }}>
                          <Shared link={m.link} owner={m.shareOwner} mine={mine} compact={IG_MEDIA.test(m.link)} />
                        </View>
                      )}
                    </View>
                  )}
                  {!!m.reactions && (!hasReel || !!m.text) && (
                    <View style={[s.reactionPill, { borderColor: theme.bg }]}>
                      <Text style={s.reactionText}>{m.reactions}</Text>
                    </View>
                  )}
                  {(isSaved || isPinned) && (
                    <View style={[s.savedMarkRow, mine && { justifyContent: 'flex-end' }]}>
                      {isPinned && <Icon name="pin" size={11} color="#0095f6" />}
                      {isSaved && <Icon name="star" size={11} color="#ffd60a" fill="#ffd60a" />}
                    </View>
                  )}
                </View>
                </View>
              </View>
            </View>
          );
        })}
      </ScrollView>

      {win.to < all.length && (
        <Pressable
          style={s.jumpBtn}
          onPress={() => { goTo.current = 'end'; setWin(last()); }}
        >
          <Icon name="down" size={20} color="#f5f5f5" />
        </Pressable>
      )}

      <View style={s.archiveBar}>
        <View
          style={[
            s.archivePill,
            {
              backgroundColor: wall ? 'rgba(20,16,24,0.78)' : `${theme.theirs}cc`,
              backdropFilter: 'blur(18px)',
              WebkitBackdropFilter: 'blur(18px)',
            },
          ]}
        >
          <Pressable style={[s.archiveDot, { backgroundImage: theme.grad }]} onPress={openThemes}>
            <Icon name="brush" size={17} color="#ffffff" />
          </Pressable>
          <Text style={s.archiveText}>Archived chat · Read-only</Text>
          <View style={s.archiveActions}>
            <Pressable style={s.iconBtn} onPress={() => setView('search')}>
              <Icon name="search" size={18} color="#f5f5f5" />
            </Pressable>
            <Pressable style={s.iconBtn} onPress={() => setView('profile')}>
              <Icon name="media" size={18} color="#f5f5f5" />
            </Pressable>
            <Pressable style={s.iconBtn} onPress={openDm}>
              <Icon name="send" size={17} color="#0095f6" />
            </Pressable>
          </View>
        </View>
      </View>

      {view === 'profile' && (
        <View style={s.overlay}>
          <View style={s.overlayHeader}>
            <Pressable style={s.iconBtn} onPress={() => setView(null)}>
              <Icon name="back" size={24} />
            </Pressable>
            <Text style={s.overlayTitle}>Details</Text>
            <View style={s.iconBtn} />
          </View>
          <ScrollView contentContainerStyle={{ paddingBottom: 32 }} style={{ overflowX: 'hidden' }}>
            <View style={s.profileHero}>
              <Pressable style={s.avatarEditWrap} onPress={pickAvatar}>
                <Avatar uri={avatar} name={displayName} size={88} />
                <View style={s.avatarBadge}>
                  <Icon name="camera" size={13} color="#f5f5f5" />
                </View>
              </Pressable>
              <Text style={s.profileName}>{displayName}</Text>
              {!!user && <Text style={s.profileHandle}>@{user}</Text>}
            </View>
            <View style={s.actionsRow}>
              {action('person', 'Profile', () => (user ? Linking.openURL('https://instagram.com/' + user) : setNaming(true)))}
              {action('search', 'Search', () => setView('search'))}
              {action('brush', 'Theme', openThemes)}
              {action('tag', 'Nickname', () => setNaming(n => !n))}
            </View>
            {menuItem('send', 'Message on Instagram', user ? `Open DM with @${user}` : 'Add username to open DM', openDm)}
            {menuItem('brush', 'Theme', theme.name + (wall ? ' · Custom wallpaper' : ''), openThemes)}
            {menuItem('tag', 'Nicknames', user ? `@${user}` : 'Set display name or handle', () => setNaming(n => !n))}
            {onMerge && allThreads.length > 1 && menuItem('link', 'Merge with another chat', 'Combine timelines and remove duplicates', () => setMergeOpen(true))}
            {menuItem('download', 'Export chat JSON', 'Save merged message history locally', () => exportThreadJson(thread, me))}
            {onHide && (
              <Pressable style={s.menuItem} onPress={onHide}>
                <Icon name="trash" size={22} color="#ff6b6b" />
                <View style={{ flex: 1 }}>
                  <Text style={[s.menuItemText, { color: '#ff6b6b' }]}>Remove chat</Text>
                  <Text style={s.menuItemSub}>Hide from inbox (restorable in Settings)</Text>
                </View>
              </Pressable>
            )}
            {naming && (
              <View style={s.nickForm}>
                <TextInput
                  style={s.field}
                  value={nick}
                  onChangeText={rename}
                  placeholder="Display name"
                  placeholderTextColor="#737373"
                />
                <TextInput
                  style={s.field}
                  value={user}
                  onChangeText={saveUser}
                  placeholder="Instagram username"
                  placeholderTextColor="#737373"
                  autoCapitalize="none"
                />
              </View>
            )}
            <View style={s.tabsBar}>
              {tabKeys.map(k => (
                <Pressable
                  key={k}
                  style={[s.tab, tab === k && s.tabOn]}
                  onPress={() => switchTab(k)}
                >
                  <Icon name={k} size={22} color={tab === k ? '#f3f5f7' : '#7c8594'} />
                </Pressable>
              ))}
            </View>
            <View
              key={tab}
              onTouchStart={onTabTouchStart}
              onTouchMove={onTabTouchMove}
              onTouchEnd={onTabTouchEnd}
              onTouchCancel={() => { swipe.current = null; setDragX(0); }}
              style={[
                { minHeight: 260, touchAction: 'pan-y' },
                !dragX && tabDir > 0 && s.tabSlideLeft,
                !dragX && tabDir < 0 && s.tabSlideRight,
                dragX ? { transform: [{ translateX: dragX }] } : null,
              ]}
            >
              {!media[tab].length ? (
                <View style={s.emptyTab}>
                  <Icon name={tab} size={32} color="#3a3a3c" />
                  <Text style={s.dim}>
                    {tab === 'star'
                      ? 'Tap any message to star or pin it'
                      : tab === 'mic'
                        ? 'No voice messages in this chat'
                        : 'Nothing shared in this tab'}
                  </Text>
                </View>
              ) : (
                <>
                  <View style={s.gallery}>
                    {tab === 'media' && media.media.slice(0, count).map((x, idx) => (
                      <View key={`${x.u}-${idx}`} style={s.cell}>
                        <Media
                          folder={folder}
                          uri={x.u}
                          kind={x.kind}
                          tile
                          style={s.fillTile}
                          onOpen={() => setFull({ list: media.media, k: idx })}
                        />
                      </View>
                    ))}
                    {tab === 'mic' && media.mic.slice(0, count / 6).map(({ m, i, u }, idx) => (
                      <View key={`${u}-${idx}`} style={s.audioCard}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1, minWidth: 0 }}>
                            <Avatar uri={m.from === me ? null : (isGroup ? null : avatar)} name={m.from === me ? me : (m.from || displayName)} size={28} />
                            <Text style={s.threadName} numberOfLines={1}>{m.from === me ? 'You' : (m.from || displayName)}</Text>
                          </View>
                          <Text style={s.muted}>{fullDay(m.at)}</Text>
                        </View>
                        <View style={s.audioPlayerBox}>
                          <Media folder={folder} uri={u} kind="audio" />
                        </View>
                        <Pressable onPress={() => jump(i)} style={{ alignSelf: 'flex-end' }}>
                          <Text style={s.jumpLink}>Jump to message</Text>
                        </Pressable>
                      </View>
                    ))}
                    {(tab === 'play' || tab === 'link') && media[tab].slice(0, count / 6).map(({ m, i }) => (
                      <View key={i} style={s.listCard}>
                        <Shared link={m.link} owner={m.shareOwner} compact />
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                          <Text style={s.muted}>{fullDay(m.at)}</Text>
                          <Pressable onPress={() => jump(i)}>
                            <Text style={s.jumpLink}>Jump to message</Text>
                          </Pressable>
                        </View>
                      </View>
                    ))}
                    {tab === 'star' && media.star.map(({ m, i }) => (
                      <View key={i} style={s.savedCard}>
                        <Avatar uri={m.from === me ? null : avatar} name={m.from === me ? me : displayName} size={36} />
                        <Pressable style={{ flex: 1, minWidth: 0, gap: 2 }} onPress={() => jump(i)}>
                          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                            <Text style={s.threadName} numberOfLines={1}>{m.from === me ? 'You' : displayName}</Text>
                            <Text style={s.muted}>{fullDay(m.at)}</Text>
                          </View>
                          <Text style={s.threadPreview} numberOfLines={2}>{msgSnippet(m)}</Text>
                          {pinned === msgKey(m, i) && <Text style={s.savedBadgeText}>Pinned</Text>}
                        </Pressable>
                        <Pressable style={s.iconBtn} onPress={() => toggleSave(m, i)}>
                          <Icon name="star" size={18} color="#ffd60a" fill="#ffd60a" />
                        </Pressable>
                      </View>
                    ))}
                  </View>
                  {tab !== 'star' && media[tab].length > (tab === 'media' ? count : count / 6) && (
                    <Pressable style={s.showMoreBtn} onPress={() => setCount(c => c + 60)}>
                      <Text style={s.secondaryBtnText}>Show more</Text>
                    </Pressable>
                  )}
                </>
              )}
            </View>
          </ScrollView>
        </View>
      )}

      {view === 'search' && (
        <View style={s.overlay}>
          <View style={s.searchBarTop}>
            <Pressable style={s.iconBtn} onPress={() => setView(null)}>
              <Icon name="arrowLeft" size={21} />
            </Pressable>
            <View style={[s.searchWrap, { flex: 1, marginHorizontal: 0, marginBottom: 0 }]}>
              <Icon name="search" size={16} color="#7c8594" />
              <TextInput
                autoFocus
                style={s.searchInput}
                placeholder="Search"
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
          </View>
          <View style={s.dateStrip}>
            <Icon name="calendar" size={16} color="#8f98a6" />
            <Text style={s.dateStripText}>Jump to date</Text>
            <Icon name="chevronRight" size={16} color="#7c8594" />
            {h('input', {
              type: 'date',
              style: {
                position: 'absolute',
                inset: 0,
                opacity: 0,
                width: '100%',
                height: '100%',
                cursor: 'pointer',
                colorScheme: 'dark',
              },
              onChange: e => {
                const t = new Date(e.target.value + 'T00:00').getTime();
                if (!t || !all.length) return;
                const i = all.findIndex(m => m.at >= t);
                jump(i < 0 ? all.length - 1 : i);
              },
            })}
          </View>
          <ScrollView>
            {!query ? (
              <View style={s.emptyTab}>
                <Text style={s.muted}>Search messages in this chat</Text>
              </View>
            ) : (
              <>
                {hits.length > 0 && (
                  <Text style={s.searchCount}>
                    {hits.length >= 200 ? '200+' : hits.length} {hits.length === 1 ? 'match' : 'matches'}
                  </Text>
                )}
                {!hits.length && (
                  <View style={s.emptyTab}>
                    <Text style={s.muted}>No results for "{query}"</Text>
                  </View>
                )}
                {hits.map(i => (
                  <Pressable key={i} style={s.hitRow} onPress={() => jump(i, query)}>
                    <Avatar uri={all[i].from === me ? null : (isGroup ? null : avatar)} name={all[i].from === me ? me : (all[i].from || displayName)} size={38} />
                    <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                        <Text style={s.threadName} numberOfLines={1}>{all[i].from === me ? 'You' : (all[i].from || displayName)}</Text>
                        <Text style={s.muted}>{fullDay(all[i].at)}</Text>
                      </View>
                      <HighlightText text={all[i].text} query={query} style={s.threadPreview} />
                    </View>
                  </Pressable>
                ))}
              </>
            )}
          </ScrollView>
        </View>
      )}

      {menuIdx >= 0 && all[menuIdx] && (() => {
        const m = all[menuIdx];
        const key = msgKey(m, menuIdx);
        const isSaved = saved.has(key);
        const isPinned = pinned === key;
        return (
          <Pressable style={s.sheetBackdrop} onPress={() => setMenuIdx(-1)}>
            <Pressable style={s.sheet} onPress={e => e?.stopPropagation?.()}>
              <View style={s.sheetHandle} />
              <Text style={s.actionSheetMeta}>
                {m.from === me ? 'You' : (m.from || displayName)} · {fullDay(m.at)}, {timeLabel(m.at)}
              </Text>
              <Text style={s.actionSheetPreview} numberOfLines={2}>{msgSnippet(m)}</Text>
              <View style={s.actionSheetRow}>
                {!!m.text && (
                  <Pressable style={s.actionTile} onPress={() => { copyText(m.text, menuIdx); setMenuIdx(-1); }}>
                    <Icon name={copiedIdx === menuIdx ? 'check' : 'copy'} size={20} color={copiedIdx === menuIdx ? '#34d399' : '#f3f5f7'} />
                    <Text style={s.actionTileLabel}>Copy</Text>
                  </Pressable>
                )}
                <Pressable style={s.actionTile} onPress={() => { toggleSave(m, menuIdx); setMenuIdx(-1); }}>
                  <Icon name="star" size={20} color={isSaved ? '#ffd60a' : '#f3f5f7'} fill={isSaved ? '#ffd60a' : 'none'} />
                  <Text style={s.actionTileLabel}>{isSaved ? 'Unsave' : 'Save'}</Text>
                </Pressable>
                <Pressable style={s.actionTile} onPress={() => { togglePin(m, menuIdx); setMenuIdx(-1); }}>
                  <Icon name="pin" size={20} color={isPinned ? '#0095f6' : '#f3f5f7'} />
                  <Text style={s.actionTileLabel}>{isPinned ? 'Unpin' : 'Pin'}</Text>
                </Pressable>
              </View>
            </Pressable>
          </Pressable>
        );
      })()}

      {mergeOpen && (
        <Pressable style={s.sheetBackdrop} onPress={() => { setMergeOpen(false); setMergeConfirm(null); }}>
          <Pressable style={s.sheet} onPress={e => e?.stopPropagation?.()}>
            <View style={s.sheetHandle} />
            {mergeConfirm ? (
              <>
                <Text style={s.sheetTitle}>Different people</Text>
                <Text style={[s.settingsSub, { textAlign: 'center', fontSize: 13, lineHeight: 19 }]}>
                  {displayName} ({thread.people.join(', ')}) and {chatTitle(mergeConfirm, me)} ({mergeConfirm.people.join(', ')}) share no matching names. Merge anyway?
                </Text>
                <View style={s.sheetBtnRow}>
                  <Pressable style={s.sheetBtn} onPress={() => setMergeConfirm(null)}>
                    <Text style={s.sheetBtnText}>Cancel</Text>
                  </Pressable>
                  <Pressable
                    style={[s.sheetBtn, { backgroundColor: '#0095f6' }]}
                    onPress={() => {
                      const id = mergeConfirm.id;
                      setMergeConfirm(null);
                      setMergeOpen(false);
                      onMerge(id);
                    }}
                  >
                    <Text style={[s.sheetBtnText, { color: '#ffffff' }]}>Merge anyway</Text>
                  </Pressable>
                </View>
              </>
            ) : (
              <>
                <Text style={s.sheetTitle}>Merge into {displayName}</Text>
                <Text style={[s.settingsSub, { textAlign: 'center', marginTop: -8 }]}>
                  Combines both chats & removes overlapping messages
                </Text>
                <ScrollView style={{ maxHeight: 320 }}>
                  {allThreads.filter(t => t.id !== thread.id).map(t => {
                    const tName = chatTitle(t, me);
                    const myPeople = new Set(thread.people.map(p => p.toLowerCase()));
                    const shares = t.people.some(p => myPeople.has(p.toLowerCase()));
                    const firstAt = t.messages[0]?.at;
                    const lastAt = t.messages.at(-1)?.at;
                    const fmt = at => new Date(at).toLocaleDateString(undefined, { month: 'short', year: 'numeric' });
                    const range = firstAt && lastAt
                      ? (fmt(firstAt) === fmt(lastAt) ? fmt(firstAt) : `${fmt(firstAt)} – ${fmt(lastAt)}`)
                      : '';
                    return (
                      <Pressable
                        key={t.id}
                        style={s.accountRow}
                        onPress={() => {
                          if (!shares) {
                            setMergeConfirm(t);
                            return;
                          }
                          setMergeOpen(false);
                          onMerge(t.id);
                        }}
                      >
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1, minWidth: 0 }}>
                          <Avatar name={tName} size={36} />
                          <View style={{ flex: 1, minWidth: 0 }}>
                            <Text style={s.accountName} numberOfLines={1}>{tName}</Text>
                            <Text style={s.settingsSub} numberOfLines={1}>
                              {t.people.join(', ')}{range ? ` · ${range}` : ''}
                            </Text>
                            <Text style={[s.settingsSub, !shares && { color: '#f59e0b' }]} numberOfLines={1}>
                              {t.messages.length.toLocaleString()} messages{!shares ? ' · Different people' : ''}
                            </Text>
                          </View>
                        </View>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </>
            )}
          </Pressable>
        </Pressable>
      )}

      {themes && (
        <Pressable style={s.sheetBackdrop} onPress={() => setThemes(false)}>
          <Pressable style={s.sheet} onPress={e => e?.stopPropagation?.()}>
            <View style={s.sheetHandle} />
            <Text style={s.sheetTitle}>Chat theme</Text>
            <View style={[s.themePreview, { backgroundColor: theme.bg, backgroundImage: theme.backdrop }]}>
              <View style={[s.bubble, { alignSelf: 'flex-start', backgroundColor: theme.theirs, paddingVertical: 6, paddingHorizontal: 12 }]}>
                <Text style={[s.text, { fontSize: 13 }]}>Hey, remember this?</Text>
              </View>
              <View style={[s.bubble, { alignSelf: 'flex-end', backgroundColor: theme.mine, backgroundImage: theme.grad, paddingVertical: 6, paddingHorizontal: 12 }]}>
                <Text style={[s.text, { fontSize: 13 }]}>Like it never left ✨</Text>
              </View>
            </View>
            <View style={s.themeGrid}>
              {THEMES.map((t, k) => {
                const active = theme.name === t.name;
                return (
                  <Pressable
                    key={t.name}
                    style={s.themeItem}
                    onPress={e => { e?.stopPropagation?.(); choose(k); }}
                  >
                    <View style={[s.themeSwatch, { backgroundImage: t.grad }, active && s.themeSwatchOn]}>
                      {active && <Icon name="check" size={20} color="#ffffff" strokeWidth={2.5} />}
                    </View>
                    <Text style={s.themeName}>{t.name}</Text>
                  </Pressable>
                );
              })}
            </View>
            <View style={s.sheetBtnRow}>
              <Pressable style={s.sheetBtn} onPress={() => { pickWall(); setThemes(false); }}>
                <Icon name="image" size={16} />
                <Text style={s.sheetBtnText}>Wallpaper</Text>
              </Pressable>
              {wall && (
                <Pressable style={s.sheetBtn} onPress={() => { clearWall(); setThemes(false); }}>
                  <Icon name="trash" size={16} color="#ff6b6b" />
                  <Text style={[s.sheetBtnText, { color: '#ff6b6b' }]}>Remove</Text>
                </Pressable>
              )}
              <Pressable style={[s.sheetBtn, { backgroundColor: '#0095f6' }]} onPress={() => setThemes(false)}>
                <Text style={[s.sheetBtnText, { color: '#ffffff' }]}>Done</Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      )}

      <Modal visible={!!full} animationType="fade" transparent onRequestClose={() => setFull(null)}>
        <View style={s.viewer}>
          <View style={s.viewerTop}>
            <Pressable style={s.iconBtn} onPress={() => setFull(null)}>
              <Icon name="close" size={24} />
            </Pressable>
            {full && full.list.length > 1 && (
              <Text style={s.viewerCount}>{full.k + 1} / {full.list.length}</Text>
            )}
            <View style={s.iconBtn} />
          </View>
          {full && (
            <Media
              key={`${full.list[full.k].u}-${full.k}`}
              folder={folder}
              uri={full.list[full.k].u}
              kind={full.list[full.k].kind}
              fullscreen
              fit="contain"
              style={s.wall}
              onOpen={() => setFull(null)}
            />
          )}
          {full && full.list.length > 1 && (
            <>
              <Pressable
                style={[s.viewerNav, { left: 12 }]}
                onPress={() => setFull({ ...full, k: (full.k - 1 + full.list.length) % full.list.length })}
              >
                <Icon name="left" size={24} />
              </Pressable>
              <Pressable
                style={[s.viewerNav, { right: 12 }]}
                onPress={() => setFull({ ...full, k: (full.k + 1) % full.list.length })}
              >
                <Icon name="right" size={24} />
              </Pressable>
            </>
          )}
        </View>
      </Modal>
    </View>
  );
}
