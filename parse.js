export function fix(s) {
  if (!s || /[^\u0000-\u00ff]/.test(s)) return s || '';
  try {
    return decodeURIComponent(Array.from(s, c => '%' + c.charCodeAt(0).toString(16).padStart(2, '0')).join(''));
  } catch { return s; }
}

const SKIP_RE = /^(liked a message\.?|reacted .+ to (?:your|a) message\.?|an?\s+attachment\.?)$/i;
const AUTO_ATTACH_RE = /^(?:(?:.+?\s+)?sent(?:\s+an?)?\s+(?:attachment|attachments|reel|reels|post|posts|photo|photos|video|videos|audio|audio clip|voice message|gif|gifs|clip|clips|sticker|stickers|story|stories|note|live video|profile|page|location)|shared(?:\s+an?)?\s+(?:attachment|reel|post|story|clip|video|photo|link|profile))\.?$/i;
const SYSTEM_RE = /^(?:.+ (?:changed the theme|set the nickname|cleared the nickname|changed the (?:chat|group) (?:photo|name)|named the group|added .+ to the group|removed .+ from the group|left the group|turned (?:on|off) disappearing messages|started (?:a |an )?(?:audio |video )?(?:call|chat)|ended the (?:audio |video )?(?:call|chat)|missed (?:a |an )?(?:audio |video )?(?:call|chat))|(?:audio|video) (?:call|chat) ended|you started (?:a |an )?(?:audio |video )?(?:call|chat)|you missed (?:a |an )?(?:audio |video )?(?:call|chat))/i;

function canonicalThreadKey(name) {
  const start = name.lastIndexOf('messages/');
  const end = name.lastIndexOf('/');
  return start >= 0 ? name.slice(start, end) : name.slice(0, end);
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
        o.gifs.length === m.gifs.length
      ) {
        dup = j;
        break;
      }
    }
    if (dup < 0) {
      out.push(m);
    } else if (m.reactions.length > out[dup].reactions.length) {
      out[dup] = { ...out[dup], reactions: m.reactions };
    }
  }
  return out;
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
    const people = (data.participants || []).map(p => fix(p.name)).filter(Boolean);
    const id = canonicalThreadKey(name);
    const t = threads[id] || (threads[id] = {
      id,
      title: fix(data.title) || 'Unknown',
      people: [],
      messages: [],
    });
    for (const p of people) {
      if (!t.people.includes(p)) t.people.push(p);
    }
    if (t.title === 'Unknown' && data.title) t.title = fix(data.title);
    for (const m of data.messages) {
      const photos = (m.photos || []).map(p => p.uri).filter(Boolean);
      const videos = (m.videos || []).map(p => p.uri).filter(Boolean);
      const audio = (m.audio_files || []).map(p => p.uri).filter(Boolean);
      const gifs = (m.gifs || []).map(g => g.uri).filter(Boolean);
      const link = m.share?.link || '';
      const callDuration = typeof m.call_duration === 'number' ? m.call_duration : null;
      const rawText = fix(m.content).trim();
      const hasMedia = photos.length > 0 || videos.length > 0 || audio.length > 0 || gifs.length > 0;
      const reactions = (m.reactions || []).map(r => fix(r.reaction)).join('');

      if (!hasMedia && !link && callDuration === null && (SKIP_RE.test(rawText) || AUTO_ATTACH_RE.test(rawText))) continue;

      let text = rawText;
      if ((link || hasMedia || callDuration !== null) && AUTO_ATTACH_RE.test(text)) text = '';
      if (callDuration !== null && SYSTEM_RE.test(text)) text = '';

      const isSystem = !hasMedia && !link && callDuration === null && !!text && SYSTEM_RE.test(text);
      if (!text && !hasMedia && !link && callDuration === null) continue;

      t.messages.push({
        from: fix(m.sender_name),
        at: m.timestamp_ms || 0,
        text,
        isSystem,
        photos,
        videos,
        audio,
        gifs,
        callDuration,
        link,
        shareOwner: fix(m.share?.original_content_owner || m.share?.profile_share_username || ''),
        shareText: fix(m.share?.share_text || ''),
        reactions,
      });
    }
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
  return Object.keys(count).sort((a, b) => count[b] - count[a])[0];
}

export function chatTitle(thread, me) {
  const nick = typeof localStorage !== 'undefined' ? localStorage.getItem('nick:' + thread.id) : '';
  if (nick) return nick;
  if (thread.people.length === 2) {
    if (thread.people.includes(me)) return thread.people.find(p => p !== me) || thread.title;
    return thread.people.join(' & ');
  }
  return thread.title;
}

export function exportThreadJson(thread, me) {
  const payload = {
    app: 'reread-chat',
    title: chatTitle(thread, me),
    participants: thread.people.map(name => ({ name })),
    messages: thread.messages.slice().reverse().map(m => {
      const obj = { sender_name: m.from, timestamp_ms: m.at };
      if (m.text) obj.content = m.text;
      if (m.photos.length) obj.photos = m.photos.map(uri => ({ uri }));
      if (m.videos.length) obj.videos = m.videos.map(uri => ({ uri }));
      if (m.audio.length) obj.audio_files = m.audio.map(uri => ({ uri }));
      if (m.gifs?.length) obj.gifs = m.gifs.map(uri => ({ uri }));
      if (typeof m.callDuration === 'number') obj.call_duration = m.callDuration;
      if (m.link) {
        obj.share = { link: m.link };
        if (m.shareOwner) obj.share.original_content_owner = m.shareOwner;
        if (m.shareText) obj.share.share_text = m.shareText;
      }
      if (m.reactions) obj.reactions = Array.from(m.reactions).map(reaction => ({ reaction }));
      return obj;
    }),
  };
  const blob = new Blob([JSON.stringify(payload)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  const safe = chatTitle(thread, me).replace(/[^\w-]+/g, '_').slice(0, 32) || 'chat';
  a.download = `reread-chat-${safe}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
}
