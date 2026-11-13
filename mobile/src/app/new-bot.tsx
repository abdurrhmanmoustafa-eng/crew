import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { crew } from '../data/store';
import { BotAvatar } from '../ui/BotAvatar';
import { C, COLOR_ORDER, SHAPES, palette, type AvatarColor, type AvatarShape } from '../ui/theme';

const JOBS = ['Research', 'Inbox', 'Sales', 'Design', 'Finance', 'Support', 'Writing', 'Scheduling'];

/** Create a Bot: pick its look, name and job. */
export default function NewBotScreen() {
  const insets = useSafeAreaInsets();
  const [name, setName] = useState('');
  const [label, setLabel] = useState('');
  const [shape, setShape] = useState<AvatarShape>('dome');
  const [color, setColor] = useState<AvatarColor>('green');
  const ok = name.trim().length > 0;

  const [busy, setBusy] = useState(false);
  const create = async () => {
    if (!ok || busy) return;
    setBusy(true);
    try {
      const id = await crew.createBot({ name: name.trim(), label: label.trim(), avatarShape: shape, avatarColor: color });
      router.dismiss();
      router.push({ pathname: '/chat/[id]', params: { id } });
    } catch (e) {
      Alert.alert('Couldn’t create the Bot', (e as Error).message);
      setBusy(false);
    }
  };

  return (
    <View style={[s.screen, { paddingBottom: insets.bottom + 12 }]}>
      <View style={s.bar}>
        <Pressable onPress={() => router.back()} hitSlop={10}><Text style={s.cancel}>Cancel</Text></Pressable>
        <Text style={s.barTitle}>New Bot</Text>
        <Pressable onPress={create} disabled={!ok} hitSlop={10}><Text style={[s.create, !ok && { opacity: 0.35 }]}>Create</Text></Pressable>
      </View>
      <ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled">
        <View style={s.preview}>
          <View style={[s.previewBg, { backgroundColor: palette(color).fill }]} />
          <BotAvatar shape={shape} color={color} size={120} mood="happy" />
        </View>

        <Text style={s.label}>Name</Text>
        <TextInput style={s.input} value={name} onChangeText={setName} placeholder="e.g. Scout" placeholderTextColor={C.faint} autoFocus maxLength={30} />

        <Text style={s.label}>Job</Text>
        <TextInput style={s.input} value={label} onChangeText={setLabel} placeholder="What should it do?" placeholderTextColor={C.faint} maxLength={40} />
        <View style={s.chips}>
          {JOBS.map((j) => (
            <Pressable key={j} style={[s.chip, label === j && s.chipOn]} onPress={() => setLabel(j)}>
              <Text style={[s.chipText, label === j && { color: '#111' }]}>{j}</Text>
            </Pressable>
          ))}
        </View>

        <Text style={s.label}>Shape</Text>
        <View style={s.grid}>
          {SHAPES.map((sh) => (
            <Pressable key={sh} style={[s.tile, shape === sh && s.tileOn]} onPress={() => setShape(sh)} accessibilityLabel={sh}>
              <BotAvatar shape={sh} color={color} size={46} />
            </Pressable>
          ))}
        </View>

        <Text style={s.label}>Color</Text>
        <View style={s.grid}>
          {COLOR_ORDER.map((c) => (
            <Pressable key={c} onPress={() => setColor(c)} accessibilityLabel={c} style={[s.swatchRing, color === c && { borderColor: '#fff' }]}>
              <View style={[s.swatch, { backgroundColor: palette(c).fill }]} />
            </Pressable>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18, paddingVertical: 16, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.border },
  barTitle: { color: C.text, fontSize: 17, fontWeight: '700' },
  cancel: { color: C.muted, fontSize: 17 },
  create: { color: C.primary, fontSize: 17, fontWeight: '700' },
  body: { padding: 20, gap: 10 },
  preview: { alignItems: 'center', justifyContent: 'center', height: 170, marginBottom: 8 },
  previewBg: { position: 'absolute', width: 160, height: 160, borderRadius: 80, opacity: 0.15 },
  label: { color: C.muted, fontSize: 13, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.6, marginTop: 10 },
  input: { backgroundColor: C.surface, color: C.text, fontSize: 17, borderRadius: 14, paddingHorizontal: 14, height: 50 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 99, backgroundColor: C.surface2 },
  chipOn: { backgroundColor: '#fff' },
  chipText: { color: C.text, fontSize: 14, fontWeight: '500' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: { width: 64, height: 64, borderRadius: 16, backgroundColor: C.surface, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: 'transparent' },
  tileOn: { borderColor: '#fff' },
  swatchRing: { width: 46, height: 46, borderRadius: 23, borderWidth: 2, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center' },
  swatch: { width: 36, height: 36, borderRadius: 18 },
});
