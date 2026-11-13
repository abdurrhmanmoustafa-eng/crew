import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { crew } from '../data/store';
import type { Policy } from '../data/types';
import { Icon } from '../ui/Icon';
import { C } from '../ui/theme';

const human = (slug: string) => {
  const parts = slug.split(/[_:]/).filter(Boolean);
  const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1).toLowerCase();
  return parts.length < 2 ? { app: cap(slug), action: '' } : { app: cap(parts[0]), action: parts.slice(1).map((p) => p.toLowerCase()).join(' ') };
};

/** Actions your Bots may take without asking first. Remove one and they ask again. */
export default function PermissionsScreen() {
  const insets = useSafeAreaInsets();
  const [list, setList] = useState<Policy[] | null>(null);
  const load = useCallback(() => { crew.policies().then(setList).catch(() => setList([])); }, []);
  useEffect(() => { load(); }, [load]);

  return (
    <View style={[s.screen, { paddingTop: insets.top + 6 }]}>
      <View style={s.bar}>
        <Pressable onPress={() => router.back()} hitSlop={12} style={{ width: 40 }}><Icon name="back" size={24} /></Pressable>
        <Text style={s.title}>Permissions</Text>
        <View style={{ width: 40 }} />
      </View>
      <ScrollView contentContainerStyle={[s.body, { paddingBottom: insets.bottom + 30 }]}>
        <Text style={s.help}>When you tap “Always” on an approval, the action shows up here. Remove it and your Bots will ask first again.</Text>
        {list === null ? <ActivityIndicator color={C.muted} /> : list.length === 0 ? (
          <Text style={s.empty}>Nothing is always allowed yet.</Text>
        ) : list.map((p) => {
          const h = human(p.tool);
          return (
            <View key={p.tool} style={s.row}>
              <View style={{ flex: 1 }}>
                <Text style={s.name}>{h.app}{h.action ? ` · ${h.action}` : ''}</Text>
                <Text style={s.sub}>{p.mode === 'always_allow' ? 'Always allowed' : p.mode === 'blocked' ? 'Never allowed' : 'Asks first'}</Text>
              </View>
              <Pressable style={s.btn} onPress={() => void crew.deletePolicy(p.tool).then(load)}><Text style={s.btnText}>Ask again</Text></Pressable>
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  bar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingBottom: 10 },
  title: { color: C.text, fontSize: 17, fontWeight: '700', flex: 1, textAlign: 'center' },
  body: { padding: 16, gap: 8 },
  help: { color: C.muted, fontSize: 14, lineHeight: 20, marginBottom: 6 },
  empty: { color: C.muted, fontSize: 15, textAlign: 'center', marginTop: 30 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 14, backgroundColor: C.surface },
  name: { color: C.text, fontSize: 15, fontWeight: '600' },
  sub: { color: C.muted, fontSize: 13, marginTop: 2 },
  btn: { paddingHorizontal: 12, height: 34, borderRadius: 10, backgroundColor: C.surface3, alignItems: 'center', justifyContent: 'center' },
  btnText: { color: C.text, fontWeight: '600', fontSize: 14 },
});
