export function fix(s) {
  if (!s || /[^\u0000-\u00ff]/.test(s)) return s || '';
  try {
    return decodeURIComponent(Array.from(s, c => '%' + c.charCodeAt(0).toString(16).padStart(2, '0')).join(''));
  } catch { return s; }
}

export async function readExport(folder) {
  const names = Object.keys(folder.files).filter(n => /(?:^|\/)message_\d+\.json$/.test(n));
  const threads = {};
  for (const name of names) {
    let data;
    try {
      data = JSON.parse(await folder.file(name).async('string'));
    } catch { continue; }
    if (!data || !Array.isArray(data.messages)) continue;
    const start = name.lastIndexOf('messages/');
    const end = name.lastIndexOf('/');
    const id = start >= 0 ? name.slice(start, end) : name.slice(0, end);
    const t = threads[id] || (threads[id] = {
      id, title: fix(data.title) || 'Unknown',
      people: (data.participants || []).map(p => fix(p.name)).filter(Boolean), messages: [],
    });
    for (const m of data.messages) {
      const link = m.share?.link || '';
      const rawText = fix(m.content);
      const isAutoShare = link && /instagram\.com\/(?:[^/]+\/)?(reel|p|tv)\//.test(link) && /sent an? (attachment|reel|post)\.?$/i.test(rawText.trim());
      t.messages.push({
        from: fix(m.sender_name), at: m.timestamp_ms || 0, text: isAutoShare ? '' : rawText,
        photos: (m.photos || []).map(p => p.uri).filter(Boolean),
        videos: (m.videos || []).map(p => p.uri).filter(Boolean),
        audio: (m.audio_files || []).map(p => p.uri).filter(Boolean),
        gifs: (m.gifs || []).map(g => g.uri).filter(Boolean),
        callDuration: typeof m.call_duration === 'number' ? m.call_duration : null,
        link,
        shareOwner: fix(m.share?.original_content_owner || m.share?.profile_share_username || ''),
        shareText: fix(m.share?.share_text || ''),
        reactions: (m.reactions || []).map(r => fix(r.reaction)).join(''),
      });
    }
  }
  const list = Object.values(threads);
  list.forEach(t => {
    const seen = new Set();
    t.messages = t.messages.filter(m => {
      const k = `${m.at}:${m.from}:${m.text}:${m.link}:${m.photos.length}:${m.videos.length}:${m.audio.length}:${m.gifs.length}:${m.callDuration}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
    t.messages.sort((a, b) => a.at - b.at);
  });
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
