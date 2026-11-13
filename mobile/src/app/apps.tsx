import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, SectionList, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import * as WebBrowser from 'expo-web-browser';
import { crew } from '../data/store';
import type { Toolkit } from '../data/types';
import { Icon } from '../ui/Icon';
import { RoundButton, SectionLabel, SheetHeader, SmallPill } from '../ui/kit';
import { liftSmall, type Colors, useTheme } from '../ui/theme';

const TINTS = ['#8F59F9', '#1E86FC', '#13B7A2', '#F59312', '#FB2B3E', '#14C16F', '#F93498'];

/** Connect your apps so Bots can use Gmail, Calendar, Slack, Notion and more. */
export default function AppsScreen() {
  const { C, s } = useTheme(makeStyles);
  const insets = useSafeAreaInsets();
  const [q, setQ] = useState('');
  const [onlyConnected, setOnlyConnected] = useState(false);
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

  const connected = (apps ?? []).filter((a) => a.connected);
  const others = (apps ?? []).filter((a) => !a.connected);
  const sections = [
    ...(connected.length ? [{ title: 'Connected', data: connected }] : []),
    ...(!onlyConnected ? [{ title: q ? 'Results' : 'All apps', data: others }] : []),
  ];

  return (
    <View style={[s.screen, { paddingTop: insets.top }]}>
      <SheetHeader back title="Apps" />
      <View style={s.searchRow}>
        <View style={[s.search, liftSmall]}>
          <Icon name="search" size={18} color={C.faint} />
          <TextInput style={s.searchInput} value={q} onChangeText={setQ} placeholder="Search apps" placeholderTextColor={C.faint} autoCorrect={false} />
        </View>
        <RoundButton icon="filter" label={onlyConnected ? 'Show all apps' : 'Show connected only'} onPress={() => setOnlyConnected((x) => !x)} dark={onlyConnected} />
      </View>
      {notice && <Text style={s.notice}>{notice}</Text>}
      {apps === null ? (
        <ActivityIndicator style={{ marginTop: 40 }} color={C.muted} />
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={(a) => a.slug}
          stickySectionHeadersEnabled={false}
          contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: insets.bottom + 30 }}
          renderSectionHeader={({ section }) => <SectionLabel title={section.title} />}
          renderItem={({ item: a, index }) => {
            const logo = crew.appLogo(a);
            return (
              <View style={s.row}>
                <View style={[s.logoBox, liftSmall]}>
                  {logo ? (
                    <Image source={{ uri: logo }} style={s.logo} contentFit="contain" />
                  ) : (
                    <View style={[s.logo, { backgroundColor: TINTS[index % TINTS.length], borderRadius: 8, alignItems: 'center', justifyContent: 'center' }]}>
                      <Text style={s.logoText}>{a.name[0]}</Text>
                    </View>
                  )}
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={s.name}>{a.name}</Text>
                  {!!a.description && <Text style={s.sub} numberOfLines={2}>{a.description}</Text>}
                </View>
                <SmallPill title={a.connected ? 'Added' : 'Add'} on={a.connected} busy={busy === a.slug} onPress={() => void toggle(a)} />
              </View>
            );
          }}
          ListEmptyComponent={<Text style={s.empty}>{onlyConnected ? 'No apps connected yet.' : `No apps match “${q}”.`}</Text>}
        />
      )}
    </View>
  );
}

const makeStyles = (C: Colors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.sheet },
  searchRow: { flexDirection: 'row', gap: 10, paddingHorizontal: 18, alignItems: 'center' },
  search: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, height: 46, borderRadius: 23, backgroundColor: C.float },
  searchInput: { flex: 1, color: C.text, fontSize: 16 },
  notice: { color: C.warn, fontSize: 14, lineHeight: 20, marginHorizontal: 22, marginTop: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 11 },
  logoBox: { width: 48, height: 48, borderRadius: 14, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  logo: { width: 30, height: 30 },
  logoText: { color: '#fff', fontWeight: '800', fontSize: 16 },
  name: { color: C.text, fontSize: 17, fontWeight: '600' },
  sub: { color: C.muted, fontSize: 14, lineHeight: 19, marginTop: 1 },
  empty: { color: C.muted, textAlign: 'center', marginTop: 40 },
});
