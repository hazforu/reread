import { useEffect, useState } from 'react';
import { FlatList, Pressable, SafeAreaView, Text, View } from 'react-native';
import Chat from './Chat';
import { load, openFolder, save } from './files';
import { guessMe, readExport } from './parse';
import s from './styles';

export default function App() {
  const [data, setData] = useState(null);
  const [open, setOpen] = useState(null);
  const [status, setStatus] = useState('');
  const [previous, setPrevious] = useState(null);
  useEffect(() => { load('folder').then(setPrevious).catch(() => {}); }, []);

  const read = async root => {
    setStatus('Reading your chats…');
    const folder = await openFolder(root);
    const threads = await readExport(folder);
    if (!threads.length) return setStatus('No chats found. Pick the unzipped JSON export folder.');
    const names = [...new Set(threads.flatMap(t => t.people))];
    const savedMe = localStorage.getItem('me');
    setOpen(null);
    setData({ folder, threads, me: names.includes(savedMe) ? savedMe : guessMe(threads) });
    setStatus('');
  };
  const guard = fn => () => fn().catch(e => e.name !== 'AbortError' && setStatus('Could not open the folder. ' + e.message));
  const choose = guard(async () => {
    if (!window.showDirectoryPicker) return setStatus('Open this in Chrome or Edge on your laptop.');
    const root = await window.showDirectoryPicker();
    await save('folder', root);
    await read(root);
  });
  const reopen = guard(async () => {
    if (await previous.requestPermission({ mode: 'read' }) === 'granted') await read(previous);
    else setStatus('Folder permission was denied.');
  });
  const button = (label, onPress) => <Pressable style={s.button} onPress={onPress}><Text style={s.text}>{label}</Text></Pressable>;

  let screen;
  if (!data) {
    screen = (
      <View style={s.center}>
        <Text style={s.hero}>Reread</Text>
        <Text style={s.dim}>Your chats stay on this device.</Text>
        {previous && button(`Reopen ${previous.name}`, reopen)}
        {button('Choose export folder', choose)}
        {!!status && <Text style={s.text}>{status}</Text>}
      </View>
    );
  } else if (open) {
    screen = <Chat key={open.id} thread={open} folder={data.folder} me={data.me} back={() => setOpen(null)} />;
  } else {
    const names = [...new Set(data.threads.flatMap(t => t.people))];
    const nextMe = () => {
      if (!names.length) return;
      const me = names[(names.indexOf(data.me) + 1) % names.length];
      localStorage.setItem('me', me);
      setData({ ...data, me });
    };
    screen = (
      <FlatList
        data={data.threads}
        keyExtractor={t => t.id}
        ListHeaderComponent={button(`You are ${data.me}. Tap to change.`, nextMe)}
        renderItem={({ item }) => (
          <Pressable style={s.row} onPress={() => setOpen(item)}>
            <Text style={s.text}>{localStorage.getItem('nick:' + item.id) || item.title}</Text>
            <Text style={s.dim} numberOfLines={1}>{item.messages.at(-1)?.text || 'Attachment'}</Text>
          </Pressable>
        )}
      />
    );
  }
  return <SafeAreaView style={s.root}><View style={s.page}>{screen}</View></SafeAreaView>;
}
