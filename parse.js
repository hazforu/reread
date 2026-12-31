export function fix(s) {
  if (!s || /[^\u0000-\u00ff]/.test(s)) return s || '';
  try {
    return decodeURIComponent(Array.from(s, c => '%' + c.charCodeAt(0).toString(16).padStart(2, '0')).join(''));
  } catch { return s; }
}

const GENERIC_SUBJECTS = new Set([
  'you', 'user', 'a user', 'instagram user', 'facebook user', 'meta user',
  'someone', 'unknown', 'member', 'a member',
]);
const PRONOUN_SKIP = new Set(['i', 'we', 'he', 'she', 'they', 'it', 'me', 'my', 'our', 'who', 'just', 'already', 'never', 'still', 'also']);
const CONVERSATIONAL_RE = /^(?:(?:i|we|he|she|they|it|who|everyone|everybody|someone|somebody|no one|nobody|anyone|anybody|just|already|never|still|also|literally|actually|maybe|probably|finally|bro|dude|guys|lol|omg|bruh|nah|yeah|yea|yes|no|ok|okay)\b|(?:my|our|his|her|their|your|this|that|these|those|some|one|two|the|a|an)\s+)/i;

function normText(s) {
  return (s || '').replace(/[\u200b-\u200f\u2060\ufeff]/g, '').replace(/\u00a0/g, ' ').replace(/\u2019/g, "'").replace(/\s+/g, ' ').trim();
}

const SKIP_EXACT_RE = /^(?:an?\s+attachment|attachment unavailable|message unavailable|story unavailable|this (?:message|reel|post|story|video|photo|clip|content|attachment) (?:was unsent|is unavailable))\.?$/i;

const NOTIF_ANY_RE = /^(?:(.+?)\s+)?(?:(?:liked|loved|disliked|laughed at|emphasized|questioned)\s+(?:a|this|your|their|the|his|her)\s+message|reacted\s+.+?\s+to\s+(?:a|this|your|their|the|his|her)\s+(?:message|story)(?:\s*[:."].*)?|removed\s+(?:a|their|your|the)\s+reaction|unsent\s+a\s+message|replied\s+to\s+(?:a|their|your|his|her|this)\s+story|mentioned\s+(?:you|.+?)\s+in\s+(?:a|their|your|his|her)\s+story|tagged\s+(?:you|.+?)\s+in\s+(?:a|their|your|his|her)\s+(?:post|story|comment)|liked\s+(?:your|their|his|her)\s+story|viewed\s+your\s+story|voted\s+(?:in|on)\s+(?:a|the)\s+poll|took\s+a\s+screenshot(?:\s+of\s+.+)?|recorded\s+the\s+screen|opened\s+a\s+disappearing\s+(?:photo|video|message)|replayed\s+a\s+disappearing\s+(?:photo|video|message))\.?$/i;

const AUTO_ATTACH_RE = /^(?:(.+?)\s+)?(?:sent(?:\s+(?:an?|\d+))?\s+(?:attachment|attachments|reel|reels|post|posts|photo|photos|picture|pictures|video|videos|audio|audio clip|voice message|voice clip|gif|gifs|clip|clips|sticker|stickers|story|stories|note|live video|profile|page|location|contact|poll|link|disappearing (?:photo|video|message)|message from .+?)(?:\s+by\s+@?[\w.]+)?|shared(?:\s+(?:an?|\d+))?\s+(?:attachment|reel|post|story|story update|clip|video|photo|link|profile|contact|location|note)(?:\s+by\s+@?[\w.]+)?|saved\s+(?:a|the)\s+(?:photo|video|attachment|post|reel))\.?$/i;

const SENT_MSG_RE = /^(?:(.+?)\s+)?sent\s+(?:a\s+)?message(\.?)$/i;

const SYSTEM_RE = /^(?:.+ (?:changed the theme|set the nickname|cleared the nickname|changed the (?:chat|group) (?:photo|name)|named the group|added .+ to the group|removed .+ from the group|left the group|joined the group|created the group|invited .+ to(?: join)?|made .+ an admin|removed .+ as admin|approved .+ to join|requested to join|turned (?:on|off) (?:disappearing messages|end-to-end encryption)|(?:un)?pinned a message|started (?:a |an )?(?:audio |video )?(?:call|chat)|ended the (?:audio |video )?(?:call|chat)|missed (?:a |an )?(?:audio |video )?(?:call|chat))|(?:audio|video) (?:call|chat) ended|messages and calls are end-to-end encrypted|you (?:started|missed) (?:a |an )?(?:audio |video )?(?:call|chat)|you (?:un)?pinned a message)/i;

const NICK_RE = /set the nickname for .+ to (.+?)\.?$/i;

function isKnownSubject(subject, sender, known) {
  if (!subject || GENERIC_SUBJECTS.has(subject) || subject.startsWith('@')) return true;
  if (PRONOUN_SKIP.has(subject)) return false;
  if (sender) {
    const sl = normText(sender).toLowerCase();
    if (subject === sl) return true;
    const first = sl.split(' ')[0];
    if (first && !PRONOUN_SKIP.has(first) && subject === first) return true;
  }
  return known.has(subject);
}

function looksLikeName(rawSubj) {
  const s = (rawSubj || '').trim();
  if (!s || s.length > 32) return false;
  if (s.split(/\s+/).length > 3) return false;
  if (/[,;!?]/.test(s)) return false;
  return !CONVERSATIONAL_RE.test(s);
}

function addKnownName(known, raw) {
  const n = normText(raw).toLowerCase();
  if (!n || PRONOUN_SKIP.has(n)) return;
  known.add(n);
  const first = n.split(' ')[0];
  if (first && !PRONOUN_SKIP.has(first)) known.add(first);
}

function isNotificationText(rawText, sender, known) {
  const text = normText(rawText);
  if (!text) return false;
  if (SKIP_EXACT_RE.test(text)) return true;
  const notif = NOTIF_ANY_RE.exec(text);
  if (notif) {
    const rawSubj = (notif[1] || '').trim();
    return isKnownSubject(rawSubj.toLowerCase(), sender, known) || looksLikeName(rawSubj);
  }
  const attach = AUTO_ATTACH_RE.exec(text);
  if (attach) {
    const rawSubj = (attach[1] || '').trim();
    return isKnownSubject(rawSubj.toLowerCase(), sender, known) || looksLikeName(rawSubj);
  }
  const sentMsg = SENT_MSG_RE.exec(text);
  if (sentMsg) {
    const rawSubj = (sentMsg[1] || '').trim();
    if (isKnownSubject(rawSubj.toLowerCase(), sender, known)) return true;
    return sentMsg[2] === '.' && looksLikeName(rawSubj);
  }
  return false;
}

function splitGraphemes(str) {
  if (!str) return [];
  if (typeof Intl !== 'undefined' && Intl.Segmenter) {
    return Array.from(new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(str), s => s.segment);
  }
  return Array.from(str);
}

function mergeReactions(a, b) {
  if (!a) return b;
  if (!b) return a;
  const ga = splitGraphemes(a);
  const gb = splitGraphemes(b);
  return gb.length > ga.length ? b : a;
}

function canonicalThreadKey(name) {
  const norm = name.replace(/\\/g, '/');
  const start = norm.lastIndexOf('messages/');
  const end = norm.lastIndexOf('/');
  if (start >= 0 && end > start) return norm.slice(start, end);
  if (end >= 0) return norm.slice(0, end);
  return /^message_\d+\.json$/i.test(norm) ? 'root' : norm.replace(/\.json$/i, '');
}

function dedupeMessages(list) {
  list.sort((a, b) => a.at - b.at);
  const out = [];
  for (const m of list) {
    let dup = -1;
    for (let j = out.length - 1; j >= 0 && Math.abs(m.at - out[j].at) <= 2500; j--) {
      const o = out[j];
      if (
        o.from === m.from &&
        o.text === m.text &&
        o.link === m.link &&
        o.isSystem === m.isSystem &&
        o.callDuration === m.callDuration &&
        o.photos.length === m.photos.length &&
        o.videos.length === m.videos.length &&
        o.audio.length === m.audio.length &&
        o.gifs.length === m.gifs.length &&
        (o.sticker || '') === (m.sticker || '')
      ) {
        dup = j;
        break;
      }
    }
    if (dup < 0) {
      out.push(m);
    } else {
      const merged = mergeReactions(out[dup].reactions, m.reactions);
      if (merged !== out[dup].reactions) out[dup] = { ...out[dup], reactions: merged };
    }
  }
  return out;
}

const arr = v => (Array.isArray(v) ? v : []);

export function giphyInfo(raw) {
  if (!raw || typeof raw !== 'string') return null;
  const clean = raw.trim().replace(/^http:\/\//i, 'https://');
  if (!/^https:\/\//i.test(clean)) return null;
  const isSticker = /\/stickers\b|stickers_/i.test(clean);
  const direct = clean.match(/^https:\/\/(?:(?:media\d*|i)\.giphy\.com\/media\/.+|[^/]+\.tenor\.com\/.+)\.(gif|webp|mp4)(?:[?#].*)?$/i)
    || clean.match(/^https:\/\/[^?#]+\.(gif|webp)(?:[?#].*)?$/i);
  if (direct) {
    return { id: '', isSticker, url: clean, fallback: '', mp4: direct[1].toLowerCase() === 'mp4' };
  }
  const page = clean.match(/^https:\/\/(?:www\.)?giphy\.com\/(gifs|stickers|clips|embed)\/([^?#]+)/i);
  if (!page) return null;
  const slug = page[2].replace(/\/(?:html5|fullscreen)\/?$/i, '').replace(/\/+$/, '');
  const seg = slug.split('/').pop() || '';
  const id = seg.includes('-') ? seg.slice(seg.lastIndexOf('-') + 1) : seg;
  if (!/^[A-Za-z0-9]{4,}$/.test(id)) return null;
  return {
    id,
    isSticker: page[1].toLowerCase() === 'stickers' || isSticker,
    url: `https://i.giphy.com/media/${id}/giphy.gif`,
    fallback: `https://media.giphy.com/media/${id}/giphy.gif`,
    mp4: false,
  };
}

export async function readExport(folder, mergePairs = []) {
  const names = Object.keys(folder.files).filter(n => /(?:^|\/)(?:message_\d+|reread-chat-.+)\.json$/i.test(n));
  const threads = {};
  for (const name of names) {
    let data;
    try {
      data = JSON.parse(await folder.file(name).async('string'));
    } catch { continue; }
    if (!data || !Array.isArray(data.messages)) continue;
    const people = arr(data.participants).map(p => fix(p?.name)).filter(Boolean);
    const id = canonicalThreadKey(name);
    const rawTitle = fix(data.title);
    const t = threads[id] || (threads[id] = {
      id,
      title: rawTitle || 'Unknown',
      people: [],
      known: new Set(),
      messages: [],
    });
    for (const p of people) {
      if (!t.people.includes(p)) t.people.push(p);
      addKnownName(t.known, p);
    }
    if (rawTitle && (t.title === 'Unknown' || t.title.toLowerCase() === 'instagram user')) {
      t.title = rawTitle;
    }
    for (const m of data.messages) {
      if (!m || typeof m !== 'object') continue;
      const from = fix(m.sender_name);
      addKnownName(t.known, from);
      const photos = arr(m.photos).map(p => p?.uri).filter(Boolean);
      const videos = arr(m.videos).map(p => p?.uri).filter(Boolean);
      const audio = arr(m.audio_files).map(p => p?.uri).filter(Boolean);
      const gifs = arr(m.gifs).map(g => g?.uri).filter(Boolean);
      const stickerUri = m.sticker?.uri || '';
      const rawText = fix(m.content).trim();
      const nickMatch = NICK_RE.exec(normText(rawText));
      if (nickMatch) addKnownName(t.known, nickMatch[1]);
      let link = m.share?.link || '';
      let text = rawText;
      if (!link && giphyInfo(rawText) && !/\s/.test(rawText)) {
        link = rawText.replace(/^http:\/\//i, 'https://');
        text = '';
      }
      const callDuration = typeof m.call_duration === 'number' ? m.call_duration : null;
      const hasMedia = photos.length > 0 || videos.length > 0 || audio.length > 0 || gifs.length > 0 || !!stickerUri;
      const reactions = arr(m.reactions).map(r => fix(r?.reaction)).join('');

      if (m.is_unsent && !hasMedia && !link && callDuration === null) continue;
      if (callDuration !== null && SYSTEM_RE.test(normText(text))) text = '';
      if (!text && !hasMedia && !link && callDuration === null) continue;

      t.messages.push({
        from,
        at: m.timestamp_ms || 0,
        text,
        isSystem: false,
        photos,
        videos,
        audio,
        gifs,
        sticker: stickerUri,
        callDuration,
        link,
        shareOwner: fix(m.share?.original_content_owner || m.share?.profile_share_username || ''),
        shareText: fix(m.share?.share_text || ''),
        reactions,
      });
    }
  }

  for (const t of Object.values(threads)) {
    const cleaned = [];
    for (const m of t.messages) {
      const hasMedia = m.photos.length > 0 || m.videos.length > 0 || m.audio.length > 0 || m.gifs.length > 0 || !!m.sticker;
      const hasAttach = hasMedia || !!m.link || m.callDuration !== null;
      let text = m.text;
      if (text && isNotificationText(text, m.from, t.known)) {
        if (!hasAttach) continue;
        text = '';
      }
      const isSystem = !hasAttach && !!text && SYSTEM_RE.test(normText(text));
      if (!text && !hasAttach) continue;
      cleaned.push(text === m.text && !isSystem ? m : { ...m, text, isSystem });
    }
    t.messages = cleaned;
    delete t.known;
  }

  for (const pair of mergePairs) {
    const [targetId, sourceId] = pair;
    if (!targetId || !sourceId || targetId === sourceId) continue;
    const dst = threads[targetId];
    const src = threads[sourceId];
    if (!dst || !src) continue;
    for (const p of src.people) {
      if (!dst.people.includes(p)) dst.people.push(p);
    }
    dst.messages.push(...src.messages);
    delete threads[sourceId];
  }

  const list = Object.values(threads);
  list.forEach(t => { t.messages = dedupeMessages(t.messages); });
  return list.sort((a, b) => (b.messages.at(-1)?.at || 0) - (a.messages.at(-1)?.at || 0));
}

export function guessMe(threads) {
  const count = {};
  threads.forEach(t => t.people.forEach(p => (count[p] = (count[p] || 0) + 1)));
  return Object.keys(count).sort((a, b) => count[b] - count[a])[0] || '';
}

export function chatTitle(thread, me, wsId) {
  const id = wsId || (typeof localStorage !== 'undefined' ? localStorage.getItem('activeWorkspace') : '');
  const prefix = id && id !== 'default' ? `ws:${id}:` : '';
  const nick = typeof localStorage !== 'undefined' ? localStorage.getItem(`${prefix}nick:${thread.id}`) : '';
  if (nick) return nick;
  if (thread.people.length === 2) {
    if (thread.people.includes(me)) return thread.people.find(p => p !== me) || thread.title;
    return thread.people.join(' & ');
  }
  return thread.title;
}

export function exportThreadJson(thread, me, wsId) {
  const title = chatTitle(thread, me, wsId);
  const payload = {
    app: 'reread-chat',
    title,
    participants: thread.people.map(name => ({ name })),
    messages: thread.messages.slice().reverse().map(m => {
      const obj = { sender_name: m.from, timestamp_ms: m.at };
      if (m.text) obj.content = m.text;
      if (m.photos.length) obj.photos = m.photos.map(uri => ({ uri }));
      if (m.videos.length) obj.videos = m.videos.map(uri => ({ uri }));
      if (m.audio.length) obj.audio_files = m.audio.map(uri => ({ uri }));
      if (m.gifs?.length) obj.gifs = m.gifs.map(uri => ({ uri }));
      if (m.sticker) obj.sticker = { uri: m.sticker };
      if (typeof m.callDuration === 'number') obj.call_duration = m.callDuration;
      if (m.link) {
        obj.share = { link: m.link };
        if (m.shareOwner) obj.share.original_content_owner = m.shareOwner;
        if (m.shareText) obj.share.share_text = m.shareText;
      }
      if (m.reactions) obj.reactions = splitGraphemes(m.reactions).map(reaction => ({ reaction }));
      return obj;
    }),
  };
  const blob = new Blob([JSON.stringify(payload)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  const safe = title.replace(/[^\w-]+/g, '_').slice(0, 32) || 'chat';
  a.download = `reread-chat-${safe}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
}
