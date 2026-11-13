import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import * as WebBrowser from 'expo-web-browser';
import { crew } from '../data/store';
import type { Toolkit } from '../data/types';
import { Icon } from '../ui/Icon';
import { C } from '../ui/theme';

const TINTS = ['#8F59F9', '#1E86FC', '#13B7A2', '#F59312', '#FB2B3E', '#14C16F', '#F93498'];

/** Connect Apps: let your Bots use Gmail, Slack, Notion and hundreds more. */
export default function AppsScreen() {
  const insets = useSafeAreaInsets();
  const [q, setQ] = useState('');
  const [apps, setApps] = useState<Toolkit[] | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async (search: string) => {
    try {
      const r = await crew.apps(search);
      setApps(r.apps);
      setNotice(r.keyProblem === 'invalid' ? 'App connections aren’t working: the Composio key on your computer was rejected. Update it in Crew’s Settings → Keys.' : r.setupNeeded ? 'App connections aren’t set up yet. Add a Composio key in Crew’s Settings → Keys on your computer.' : null);
    } catch (e) {
      setApps([]);
      setNotice((e as Error).message);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => void load(q), 250);
    return () => clearTimeout(t);
  }, [q, load]);

  const toggle = async (a: Toolkit) => {
    setBusy(a.slug);
    try {
      if (a.connected) await crew.disconnectApp(a.slug);
      else {
        const url = await crew.connectApp(a.slug);
        if (url) await WebBrowser.openBrowserAsync(url);
      }
      await load(q);
    } catch (e) {
      Alert.alert(a.name, (e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const sorted = (apps ?? []).slice().sort((a, b) => Number(!!b.connected) - Number(!!a.connected));

  return (
    <View style={[s.screen, { paddingTop: insets.top + 6 }]}>
      <View style={s.bar}>
        <Pressable onPress={() => router.back()} hitSlop={12} style={{ width: 40 }}><Icon name="back" size={24} /></Pressable>
        <Text style={s.title}>Connect apps</Text>
        <View style={{ width: 40 }} />
      </View>
      <View style={s.search}>
        <Icon name="search" size={18} color={C.faint} />
        <TextInput style={s.searchInput} value={q} onChangeText={setQ} placeholder="Search apps" placeholderTextColor={C.faint} autoCorrect={false} />
      </View>
      {notice && <Text style={s.notice}>{notice}</Text>}
      {apps === null ? (
        <ActivityIndicator style={{ marginTop: 40 }} color={C.muted} />
      ) : (
        <FlatList
          data={sorted}
          keyExtractor={(a) => a.slug}
          contentContainerStyle={{ padding: 12, gap: 6, paddingBottom: insets.bottom + 30 }}
          renderItem={({ item: a, index }) => {
            const logo = crew.appLogo(a);
            return (
              <View style={s.row}>
                {logo ? (
                  <Image source={{ uri: logo }} style={s.logo} contentFit="contain" />
                ) : (
                  <View style={[s.logo, { backgroundColor: TINTS[index % TINTS.length], alignItems: 'center', justifyContent: 'center' }]}>
                    <Text style={s.logoText}>{a.name[0]}</Text>
                  </View>
                )}
                <View style={{ flex: 1 }}>
                  <Text style={s.name}>{a.name}</Text>
                  {!!a.description && <Text style={s.sub} numberOfLines={1}>{a.description}</Text>}
                </View>
                <Pressable style={[s.btn, a.connected && s.btnOn]} disabled={busy === a.slug} onPress={() => void toggle(a)}>
                  {busy === a.slug ? <ActivityIndicator size="small" color={C.text} /> : <Text style={[s.btnText, a.connected && { color: C.success }]}>{a.connected ? 'Connected' : 'Connect'}</Text>}
                </Pressable>
              </View>
            );
          }}
          ListEmptyComponent={<Text style={s.empty}>No apps match “{q}”.</Text>}
        />
      )}
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  bar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingBottom: 10 },
  title: { color: C.text, fontSize: 17, fontWeight: '700', flex: 1, textAlign: 'center' },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 12, paddingHorizontal: 14, height: 42, borderRadius: 14, backgroundColor: C.surface },
  searchInput: { flex: 1, color: C.text, fontSize: 16 },
  notice: { color: C.warn, fontSize: 14, lineHeight: 20, marginHorizontal: 16, marginTop: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 14, backgroundColor: C.surface },
  logo: { width: 40, height: 40, borderRadius: 10, backgroundColor: '#fff' },
  logoText: { color: '#fff', fontWeight: '800', fontSize: 18 },
  name: { color: C.text, fontSize: 15, fontWeight: '600' },
  sub: { color: C.muted, fontSize: 13, marginTop: 2 },
  btn: { paddingHorizontal: 14, height: 34, borderRadius: 10, backgroundColor: C.surface3, alignItems: 'center', justifyContent: 'center', minWidth: 92 },
  btnOn: { backgroundColor: 'rgba(20,193,111,0.14)' },
  btnText: { color: C.text, fontWeight: '600', fontSize: 14 },
  empty: { color: C.muted, textAlign: 'center', marginTop: 40 },
});
