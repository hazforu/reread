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
  if (!rawText || rawText.length > 220) return false;
  const text = normText(rawText);
  if (!text || text.length > 220) return false;
  const low = text.toLowerCase();
  if (low.includes('attachment') || low.includes('unavailable') || low.includes('unsent')) {
    if (SKIP_EXACT_RE.test(text)) return true;
  }
  if (
    low.includes('message') || low.includes('story') || low.includes('reaction') ||
    low.includes('poll') || low.includes('screenshot') || low.includes('screen') ||
    low.includes('disappearing') || low.includes('comment')
  ) {
    const notif = NOTIF_ANY_RE.exec(text);
    if (notif) {
      const rawSubj = (notif[1] || '').trim();
      return isKnownSubject(rawSubj.toLowerCase(), sender, known) || looksLikeName(rawSubj);
    }
  }
  if (low.includes('sent') || low.includes('shared') || low.includes('saved')) {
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
  return /^message_\d+\.(?:json|html?)$/i.test(norm) ? 'root' : norm.replace(/\.(?:json|html?)$/i, '');
}

const DATE_TEXT_RE = /\b(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{1,2},?\s+\d{4}|\d{1,2}\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{4}|\d{4}-\d{2}-\d{2})\b/i;
const MEDIA_EXT_RE = /\.(jpg|jpeg|png|webp|gif|avif|heic|mp4|mov|webm|3gp|m4a|aac|mp3|wav|ogg|opus|flac)(?:[?#].*)?$/i;

function safeDecode(u) {
  try { return decodeURIComponent(u); }
  catch { return u; }
}

const HAS_TZ_RE = /\b(?:utc|gmt|pst|pdt|est|edt|ist|cst|cdt|mst|mdt|bst|cet|cest)\b|[+-]\d{2}:?\d{2}$|Z$/i;
const LA_FMT = typeof Intl !== 'undefined' ? new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Los_Angeles',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
}) : null;

function tzOffsetMs(utcMs) {
  if (!LA_FMT) return -8 * 3_600_000;
  const parts = {};
  for (const p of LA_FMT.formatToParts(new Date(utcMs))) {
    if (p.type !== 'literal') parts[p.type] = Number(p.value);
  }
  const h = parts.hour === 24 ? 0 : parts.hour;
  const asUtc = Date.UTC(parts.year, parts.month - 1, parts.day, h, parts.minute, parts.second);
  return asUtc - utcMs;
}

export function parseHtmlTime(str) {
  if (!str) return 0;
  const cleaned = normText(str).replace(/(\d{1,2}:\d{2})\s*([ap])\.?\s*m\.?/i, '$1 $2m');
  if (HAS_TZ_RE.test(cleaned)) {
    const t = Date.parse(cleaned);
    return Number.isFinite(t) ? t : 0;
  }
  const wallUtc = Date.parse(cleaned + ' UTC');
  if (!Number.isFinite(wallUtc)) {
    const fallback = Date.parse(cleaned);
    return Number.isFinite(fallback) ? fallback : 0;
  }
  const off1 = tzOffsetMs(wallUtc);
  const guess = wallUtc - off1;
  const off2 = tzOffsetMs(guess);
  return wallUtc - off2;
}

function alignHtmlOffsets(list) {
  const htmlMsgs = list.filter(m => m.fromHtml && m.at > 0);
  const jsonMsgs = list.filter(m => !m.fromHtml && m.at > 0);
  if (!htmlMsgs.length || !jsonMsgs.length) return list;
  const byKey = new Map();
  for (const m of jsonMsgs) {
    if (!m.text || m.text.length < 3) continue;
    const key = `${m.from}\0${m.text}`;
    let arr = byKey.get(key);
    if (!arr) byKey.set(key, (arr = []));
    arr.push(m.at);
  }
  const counts = new Map();
  for (const m of htmlMsgs) {
    if (!m.text || m.text.length < 3) continue;
    const hits = byKey.get(`${m.from}\0${m.text}`);
    if (!hits) continue;
    for (const jat of hits) {
      const diff = jat - m.at;
      if (Math.abs(diff) > 24 * 3_600_000) continue;
      const rounded = Math.round(diff / 1_800_000) * 1_800_000;
      if (Math.abs(diff - rounded) <= 120_000) {
        counts.set(rounded, (counts.get(rounded) || 0) + 1);
      }
    }
  }
  let bestShift = 0;
  let bestCount = 0;
  for (const [shift, count] of counts) {
    if (count > bestCount) { bestCount = count; bestShift = shift; }
  }
  if (!bestShift || bestCount < 2) return list;
  return list.map(m => (m.fromHtml && m.at > 0 ? { ...m, at: m.at + bestShift } : m));
}

function leadEmoji(str) {
  const gs = splitGraphemes((str || '').trim());
  if (!gs.length) return '';
  let out = '';
  for (const g of gs) {
    if (/[A-Za-z0-9]/.test(g)) break;
    if (/\s/.test(g)) continue;
    out += g;
    if (out.length >= 6) break;
  }
  return out;
}

function parseHtmlExport(html, fallbackTitle = 'Unknown') {
  if (typeof DOMParser === 'undefined') return null;
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const titleEl = doc.querySelector('header h1, main h1, h1, title');
  const title = normText(titleEl?.textContent || '').replace(/\s*-\s*Instagram.*$/i, '') || fallbackTitle;
  const blocks = Array.from(doc.querySelectorAll('section._a6-g, div._a6-g, div.pam._3-95._2ph-._a6-g, div.pam'));
  let candidates = blocks;
  if (!candidates.length) {
    const root = doc.querySelector('main, [role="main"]') || doc.body;
    candidates = Array.from(root?.children || []).filter(el => el.tagName === 'DIV' || el.tagName === 'SECTION');
  }
  const messages = [];
  const people = new Set();
  for (const el of candidates) {
    const senderEl = el.querySelector('h2, ._a6-h, ._2pio');
    const sender = normText(senderEl?.textContent || '');
    if (!sender || /^participants:?$/i.test(sender)) continue;
    const timeEl = el.querySelector('._a6-o, ._2lem, time');
    let timeText = normText(timeEl?.textContent || '');
    if (!DATE_TEXT_RE.test(timeText)) {
      const children = Array.from(el.children);
      const last = children.at(-1);
      if (last && DATE_TEXT_RE.test(last.textContent || '')) timeText = normText(last.textContent || '');
    }
    const at = parseHtmlTime(timeText);
    if (!at) continue;
    const bodyEl = el.querySelector('._a6-p, ._2let');
    if (!bodyEl) continue;
    const photos = [];
    const videos = [];
    const audio = [];
    const gifs = [];
    let sticker = '';
    let link = '';
    const reactions = [];
    let content = '';
    const hasRich = !!bodyEl.querySelector('img, video, audio, ul, a, script, style');
    if (!hasRich) {
      content = normText(bodyEl.textContent || '');
    } else {
      const clone = bodyEl.cloneNode(true);
      const pushMedia = (raw, tag) => {
        if (!raw || /^data:/i.test(raw)) return;
        const u = /^https?:\/\//i.test(raw) ? raw.trim() : safeDecode(raw.replace(/\\/g, '/').replace(/^\.\//, ''));
        const low = u.toLowerCase();
        if (tag === 'video' || /\.(mp4|mov|webm|3gp)(?:[?#].*)?$/i.test(low)) {
          if (/(?:^|\/)(?:audio|audio_files|voice)\//i.test(low)) {
            if (!audio.includes(u)) audio.push(u);
          } else if (!videos.includes(u)) {
            videos.push(u);
          }
        } else if (tag === 'audio' || /\.(m4a|aac|mp3|wav|ogg|opus|flac)(?:[?#].*)?$/i.test(low)) {
          if (!audio.includes(u)) audio.push(u);
        } else if (/\/stickers?\//i.test(low)) {
          sticker = u;
        } else if (/\/gifs?\//i.test(low) || /\.gif(?:[?#].*)?$/i.test(low)) {
          if (!gifs.includes(u)) gifs.push(u);
        } else if (!photos.includes(u)) {
          photos.push(u);
        }
      };
      clone.querySelectorAll('img').forEach(img => {
        pushMedia(img.getAttribute('src'), 'img');
        img.remove();
      });
      clone.querySelectorAll('video').forEach(v => {
        pushMedia(v.getAttribute('src') || v.querySelector('source')?.getAttribute('src'), 'video');
        v.remove();
      });
      clone.querySelectorAll('audio').forEach(a => {
        pushMedia(a.getAttribute('src') || a.querySelector('source')?.getAttribute('src'), 'audio');
        a.remove();
      });
      clone.querySelectorAll('ul._a6-q, ul').forEach(ul => {
        const items = Array.from(ul.querySelectorAll('li'));
        if (items.length && items.every(li => !!leadEmoji(li.textContent))) {
          items.forEach(li => reactions.push({ reaction: leadEmoji(li.textContent) }));
          ul.remove();
        }
      });
      clone.querySelectorAll('a').forEach(a => {
        const href = (a.getAttribute('href') || '').trim();
        const label = normText(a.textContent || '');
        if (!href || /^mailto:/i.test(href) || /^#/.test(href)) return;
        if (!/^https?:\/\//i.test(href) && MEDIA_EXT_RE.test(href)) {
          pushMedia(href, 'a');
          if (/click for (audio|video)|^$/i.test(label)) a.remove();
          return;
        }
        if (/^https?:\/\//i.test(href)) {
          if (!link) link = href;
          if (label === href || /^click for (audio|video)$/i.test(label)) a.remove();
        }
      });
      clone.querySelectorAll('script, style').forEach(n => n.remove());
      clone.querySelectorAll('br').forEach(br => br.replaceWith('\n'));
      clone.querySelectorAll('div, p').forEach(n => n.append('\n'));
      const rawLines = [];
      const textSrc = clone.textContent || '';
      for (const part of textSrc.split(/\n+/)) {
        const line = normText(part);
        if (!line || /^click for (audio|video)$/i.test(line)) continue;
        rawLines.push(line);
      }
      content = rawLines.join('\n').trim();
    }
    people.add(sender);
    const msg = { sender_name: sender, timestamp_ms: at, from_html: true };
    if (content) msg.content = content;
    if (photos.length) msg.photos = photos.map(uri => ({ uri }));
    if (videos.length) msg.videos = videos.map(uri => ({ uri }));
    if (audio.length) msg.audio_files = audio.map(uri => ({ uri }));
    if (gifs.length) msg.gifs = gifs.map(uri => ({ uri }));
    if (sticker) msg.sticker = { uri: sticker };
    if (link) msg.share = { link };
    if (reactions.length) msg.reactions = reactions;
    messages.push(msg);
  }
  const partEl = Array.from(doc.querySelectorAll('div, p')).find(el => /^participants:/i.test(normText(el.textContent || '')));
  if (partEl) {
    const names = normText(partEl.textContent || '').replace(/^participants:\s*/i, '').split(',').map(x => x.trim()).filter(Boolean);
    names.forEach(n => people.add(n));
  }
  return {
    title,
    participants: [...people].map(name => ({ name })),
    messages,
  };
}

const EDITED_RE = /\s*\(edited\)\s*$/i;

function textSim(a, b) {
  const wa = new Set(normText(a).toLowerCase().split(' ').filter(Boolean));
  const wb = new Set(normText(b).toLowerCase().split(' ').filter(Boolean));
  if (!wa.size || !wb.size) return 0;
  let shared = 0;
  for (const w of wa) if (wb.has(w)) shared++;
  return shared / Math.max(wa.size, wb.size);
}

function collapseEditedMessages(list) {
  const out = [];
  for (const m of list) {
    if (m.isSystem || m.link || m.photos.length || m.videos.length || m.audio.length || m.gifs.length || m.sticker || m.callDuration !== null) {
      out.push(m);
      continue;
    }
    if (!EDITED_RE.test(m.text || '')) {
      out.push(m);
      continue;
    }
    const clean = m.text.replace(EDITED_RE, '').trim();
    if (!clean) continue;
    let target = -1;
    for (let j = out.length - 1; j >= 0 && Math.abs(m.at - out[j].at) <= 20 * 60_000; j--) {
      const o = out[j];
      if (o.from !== m.from || o.isSystem || o.link || o.photos.length || o.videos.length || o.audio.length || o.gifs.length || o.sticker || o.callDuration !== null) continue;
      if (textSim(o.text, clean) >= 0.35 || j === out.length - 1 && Math.abs(m.at - o.at) <= 60_000) {
        target = j;
        break;
      }
      if (out.length - j > 6) break;
    }
    if (target >= 0) {
      const prev = out[target];
      const edits = Array.isArray(prev.edits) ? prev.edits.slice() : [];
      if (prev.text && prev.text !== clean && edits.at(-1) !== prev.text) edits.push(prev.text);
      const mergedRx = mergeReactions(prev.reactions, m.reactions);
      out[target] = { ...prev, text: clean, edited: true, edits, reactions: mergedRx };
    } else {
      out.push({ ...m, text: clean, edited: true, edits: [] });
    }
  }
  return out;
}

function dedupeMessages(list) {
  list.sort((a, b) => {
    if (a.at !== b.at) return a.at - b.at;
    const ae = EDITED_RE.test(a.text || '') ? 1 : 0;
    const be = EDITED_RE.test(b.text || '') ? 1 : 0;
    return ae - be;
  });
  const out = [];
  for (const m of list) {
    let dup = -1;
    for (let j = out.length - 1; j >= 0 && Math.abs(m.at - out[j].at) <= 60_000; j--) {
      const o = out[j];
      const maxGap = (m.fromHtml || o.fromHtml) ? 60_000 : 2500;
      if (Math.abs(m.at - o.at) > maxGap) continue;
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
      const prev = out[dup];
      const merged = mergeReactions(prev.reactions, m.reactions);
      const prefer = prev.fromHtml && !m.fromHtml ? m : prev;
      out[dup] = merged !== prefer.reactions ? { ...prefer, reactions: merged } : prefer;
    }
  }
  return out;
}

const arr = v => (Array.isArray(v) ? v : []);

export function giphyInfo(raw) {
  if (!raw || typeof raw !== 'string') return null;
  const clean = raw.trim().replace(/^http:\/\//i, 'https://');
  if (!/^https:\/\//i.test(clean)) return null;
  const isSticker = /\/stickers?\b|stickers?_/i.test(clean);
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

export async function readExport(folder, mergePairs = [], onProgress) {
  const names = Object.keys(folder.files).filter(n => /(?:^|\/)(?:message_\d+\.(?:json|html?)|reread-chat-.+\.json)$/i.test(n));
  const threads = {};
  const CHUNK = 12;
  let readDone = 0;
  for (let start = 0; start < names.length; start += CHUNK) {
    const slice = names.slice(start, start + CHUNK);
    const loaded = await Promise.all(slice.map(async name => {
      try {
        const raw = await folder.file(name).async('string');
        if (/\.html?$/i.test(name)) {
          const folderName = name.replace(/\\/g, '/').split('/').slice(-2, -1)[0] || 'Unknown';
          return { name, data: parseHtmlExport(raw, folderName) };
        }
        return { name, data: JSON.parse(raw) };
      } catch {
        return { name, data: null };
      }
    }));
    readDone += slice.length;
    if (onProgress && names.length > 6) {
      onProgress(`Reading ${readDone} / ${names.length} chats…`);
    }
    for (const { name, data } of loaded) {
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
        if (rawText.length > 0 && rawText.length <= 160 && /nickname/i.test(rawText)) {
          const nickMatch = NICK_RE.exec(normText(rawText));
          if (nickMatch) addKnownName(t.known, nickMatch[1]);
        }
        let link = m.share?.link || '';
        let text = rawText;
        if (!link && rawText.startsWith('http') && !/\s/.test(rawText) && giphyInfo(rawText)) {
          link = rawText.replace(/^http:\/\//i, 'https://');
          text = '';
        }
        const callDuration = typeof m.call_duration === 'number' ? m.call_duration : null;
        const hasMedia = photos.length > 0 || videos.length > 0 || audio.length > 0 || gifs.length > 0 || !!stickerUri;
        const reactions = arr(m.reactions).map(r => fix(r?.reaction)).join('');

        if (m.is_unsent && !hasMedia && !link && callDuration === null) continue;
        if (callDuration !== null && text.length <= 220 && SYSTEM_RE.test(normText(text))) text = '';
        if (!text && !hasMedia && !link && callDuration === null) continue;

        t.messages.push({
          from,
          at: m.timestamp_ms || 0,
          text,
          isSystem: false,
          fromHtml: !!m.from_html,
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
  }

  for (const t of Object.values(threads)) {
    const cleaned = [];
    for (const m of t.messages) {
      const hasMedia = m.photos.length > 0 || m.videos.length > 0 || m.audio.length > 0 || m.gifs.length > 0 || !!m.sticker;
      const hasAttach = hasMedia || !!m.link || m.callDuration !== null;
      let text = m.text;
      if (text) {
        const firstLine = text.split(/\r?\n/)[0].trim();
        if (isNotificationText(text, m.from, t.known)) {
          if (!hasAttach) continue;
          text = '';
        } else if (hasAttach && isNotificationText(firstLine, m.from, t.known)) {
          text = '';
        }
      }
      const isSystem = !hasAttach && !!text && text.length <= 220 && SYSTEM_RE.test(normText(text));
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
  list.forEach(t => { t.messages = collapseEditedMessages(dedupeMessages(alignHtmlOffsets(t.messages))); });
  return list.sort((a, b) => (b.messages.at(-1)?.at || 0) - (a.messages.at(-1)?.at || 0));
}

export function guessMe(threads) {
  const count = {};
  threads.forEach(t => realPeople(t.people).forEach(p => (count[p] = (count[p] || 0) + 1)));
  return Object.keys(count).sort((a, b) => count[b] - count[a])[0] || '';
}

const BOT_RE = /^meta\s*ai$/i;

export function realPeople(people) {
  return (people || []).filter(p => !BOT_RE.test((p || '').trim()));
}

export function profileKey(thread, me) {
  const humans = realPeople(thread?.people);
  if (humans.length === 2 && humans.includes(me)) {
    const other = humans.find(p => p !== me);
    if (other) return `${thread.id}::${other}`;
  }
  return thread?.id || '';
}

export function chatTitle(thread, me, wsId) {
  const id = wsId || (typeof localStorage !== 'undefined' ? localStorage.getItem('activeWorkspace') : '');
  const prefix = id && id !== 'default' ? `ws:${id}:` : '';
  const pk = profileKey(thread, me);
  const nick = typeof localStorage !== 'undefined' ? localStorage.getItem(`${prefix}nick:${pk}`) : '';
  if (nick) return nick;
  const humans = realPeople(thread?.people);
  if (humans.length === 2) {
    if (humans.includes(me)) return humans.find(p => p !== me) || thread.title;
    return humans.join(' & ');
  }
  return thread.title;
}

export function buildThreadPayload(thread, title, mapUri) {
  const wrap = uri => (mapUri ? mapUri(uri) : uri);
  return {
    title,
    participants: thread.people.map(name => ({ name })),
    messages: thread.messages.slice().reverse().map(m => {
      const obj = { sender_name: m.from, timestamp_ms: m.at };
      if (m.text) obj.content = m.text;
      if (m.photos.length) obj.photos = m.photos.map(uri => ({ uri: wrap(uri) }));
      if (m.videos.length) obj.videos = m.videos.map(uri => ({ uri: wrap(uri) }));
      if (m.audio.length) obj.audio_files = m.audio.map(uri => ({ uri: wrap(uri) }));
      if (m.gifs?.length) obj.gifs = m.gifs.map(uri => ({ uri: wrap(uri) }));
      if (m.sticker) obj.sticker = { uri: wrap(m.sticker) };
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
}

export function exportThreadJson(thread, me, wsId) {
  const title = chatTitle(thread, me, wsId);
  const payload = { app: 'reread-chat', ...buildThreadPayload(thread, title) };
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
