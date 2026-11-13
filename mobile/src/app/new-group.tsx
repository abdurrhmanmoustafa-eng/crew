import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { crew, useCrew } from '../data/store';
import { BotAvatar } from '../ui/BotAvatar';
import { Icon } from '../ui/Icon';
import { type Colors, useTheme } from '../ui/theme';

/** A group chat: message several Bots at once; the right ones answer. */
export default function NewGroupScreen() {
  const { C, s } = useTheme(makeStyles);
  const insets = useSafeAreaInsets();
  const bots = useCrew((s) => s.bots.filter((b) => b.kind !== 'room'));
  const [name, setName] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const ok = name.trim() && picked.length >= 2;

  const create = async () => {
    if (!ok) return;
    setBusy(true);
    try {
      const id = await crew.createGroup(name.trim(), picked);
      router.dismiss();
      router.push({ pathname: '/chat/[id]', params: { id } });
    } catch (e) {
      Alert.alert('Couldn’t create the group', (e as Error).message);
      setBusy(false);
    }
  };

  return (
    <View style={[s.screen, { paddingBottom: insets.bottom + 12 }]}>
      <View style={s.bar}>
        <Pressable onPress={() => router.back()} hitSlop={10}><Text style={s.cancel}>Cancel</Text></Pressable>
        <Text style={s.barTitle}>New group</Text>
        <Pressable onPress={create} disabled={!ok || busy} hitSlop={10}><Text style={[s.create, (!ok || busy) && { opacity: 0.35 }]}>Create</Text></Pressable>
      </View>
      <ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled">
        <TextInput style={s.input} value={name} onChangeText={setName} placeholder="Group name, e.g. Launch team" placeholderTextColor={C.faint} autoFocus />
        <Text style={s.label}>Bots in the group · pick at least 2</Text>
        {bots.map((b) => {
          const on = picked.includes(b.id);
          return (
            <Pressable key={b.id} style={[s.row, on && { borderColor: C.primary }]} onPress={() => setPicked((p) => (on ? p.filter((x) => x !== b.id) : [...p, b.id]))}>
              <BotAvatar shape={b.avatarShape} color={b.avatarColor} size={40} />
              <View style={{ flex: 1 }}>
                <Text style={s.name}>{b.name}</Text>
                <Text style={s.sub}>{b.label}</Text>
              </View>
              <View style={[s.check, on && { backgroundColor: C.primary, borderColor: C.primary }]}>{on && <Icon name="check" size={14} color={C.onPrimary} strokeWidth={3} />}</View>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const makeStyles = (C: Colors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18, paddingVertical: 16, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.border },
  barTitle: { color: C.text, fontSize: 17, fontWeight: '700' },
  cancel: { color: C.muted, fontSize: 17 },
  create: { color: C.primary, fontSize: 17, fontWeight: '700' },
  body: { padding: 18, gap: 10 },
  input: { backgroundColor: C.surface, color: C.text, fontSize: 17, borderRadius: 14, paddingHorizontal: 14, height: 50 },
  label: { color: C.muted, fontSize: 13, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.6, marginTop: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 14, backgroundColor: C.surface, borderWidth: 1.5, borderColor: 'transparent' },
  name: { color: C.text, fontSize: 16, fontWeight: '600' },
  sub: { color: C.muted, fontSize: 13 },
  check: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: C.faint, alignItems: 'center', justifyContent: 'center' },
});
