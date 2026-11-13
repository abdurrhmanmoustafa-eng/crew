import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { crew, useCrew } from '../../data/store';
import { api } from '../../data/api';
import type { LibraryFile } from '../../data/types';
import { Icon } from '../../ui/Icon';
import { BackButton } from '../../ui/kit';
import { Markdown } from '../../ui/Markdown';
import { type Colors, useTheme } from '../../ui/theme';
import { shortTime } from '../../ui/format';

const TEXT = /\.(md|txt|csv|json|html?|log|ya?ml|tsv|js|ts|py)$/i;
const IMAGE = /\.(png|jpe?g|gif|webp)$/i;
const size = (n: number) => (n < 1024 ? `${n} B` : n < 1024 * 1024 ? `${Math.round(n / 1024)} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);

/** A Bot's Library: the reports, notes and files it saved for you. */
export default function LibraryScreen() {
  const { C, s } = useTheme(makeStyles);
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const bot = useCrew((s) => s.bots.find((b) => b.id === id));
  const [dir, setDir] = useState('');
  const [listing, setListing] = useState<{ dir: string; files: LibraryFile[]; error: string | null } | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [loaded, setLoaded] = useState<{ path: string; text: string } | null>(null);

  useEffect(() => {
    let live = true;
    crew.files(id, dir).then((r) => { if (live) setListing({ dir, files: r.files, error: r.error ?? null }); });
    return () => { live = false; };
  }, [id, dir]);

  useEffect(() => {
    if (!open || !TEXT.test(open)) return;
    let live = true;
    crew.fileText(id, open).then(
      (text) => live && setLoaded({ path: open, text }),
      (e) => live && setLoaded({ path: open, text: `Couldn’t open: ${(e as Error).message}` }),
    );
    return () => { live = false; };
  }, [id, open]);

  // Data that belongs to what's on screen (stale results from a previous folder/file are ignored).
  const files = listing?.dir === dir ? listing.files : null;
  const error = listing?.dir === dir ? listing.error : null;
  const content = loaded && loaded.path === open ? loaded.text : null;

  const back = () => (open ? setOpen(null) : dir ? setDir(dir.split('/').slice(0, -1).join('/')) : router.back());

  return (
    <View style={s.screen}>
      <View style={[s.bar, { paddingTop: insets.top + 6 }]}>
        <BackButton onPress={back} />
        <Text style={s.title} numberOfLines={1}>{open ? open.split('/').pop() : `${bot?.name ?? ''} · Library`}</Text>
        <View style={{ width: 40 }} />
      </View>

      {open ? (
        <ScrollView contentContainerStyle={[s.viewer, { paddingBottom: insets.bottom + 30 }]}>
          {IMAGE.test(open) ? (
            <Image source={{ uri: crew.fileUrl(id, open), headers: api.headers() }} style={s.image} contentFit="contain" />
          ) : TEXT.test(open) ? (
            content === null ? <ActivityIndicator color={C.muted} /> : /\.md$/i.test(open) ? <Markdown text={content} /> : <Text style={s.mono}>{content}</Text>
          ) : (
            <Text style={s.empty}>This kind of file opens on your computer, in {bot?.name}’s Library.</Text>
          )}
        </ScrollView>
      ) : files === null ? (
        <ActivityIndicator style={{ marginTop: 40 }} color={C.muted} />
      ) : (
        <ScrollView contentContainerStyle={[s.list, { paddingBottom: insets.bottom + 30 }]}>
          {error && <Text style={s.empty}>{error}</Text>}
          {files.length === 0 && !error && <Text style={s.empty}>Nothing here yet. When {bot?.name} saves a report or file, it shows up here.</Text>}
          {files.map((f) => (
            <Pressable key={f.name} style={s.row} onPress={() => (f.isDir ? setDir(dir ? `${dir}/${f.name}` : f.name) : setOpen(dir ? `${dir}/${f.name}` : f.name))}>
              <Icon name={f.isDir ? 'apps' : IMAGE.test(f.name) ? 'image' : 'file'} size={22} color={C.muted} />
              <View style={{ flex: 1 }}>
                <Text style={s.name} numberOfLines={1}>{f.name}</Text>
                <Text style={s.sub}>{f.isDir ? 'Folder' : size(f.size)} · {shortTime(f.modifiedAt)}</Text>
              </View>
              <Icon name="chevron" size={18} color={C.faint} />
            </Pressable>
          ))}
        </ScrollView>
      )}
    </View>
  );
}

const makeStyles = (C: Colors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, paddingBottom: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.border },
  title: { color: C.text, fontSize: 17, fontWeight: '700', flex: 1, textAlign: 'center' },
  list: { padding: 12, gap: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 12, backgroundColor: C.surface },
  name: { color: C.text, fontSize: 15, fontWeight: '500' },
  sub: { color: C.muted, fontSize: 13, marginTop: 2 },
  empty: { color: C.muted, fontSize: 15, lineHeight: 21, textAlign: 'center', margin: 30 },
  viewer: { padding: 18 },
  image: { width: '100%', aspectRatio: 1, borderRadius: 12 },
  mono: { color: C.text, fontFamily: 'monospace', fontSize: 13, lineHeight: 19 },
});
