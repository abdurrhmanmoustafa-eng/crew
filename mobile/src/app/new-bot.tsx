import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { crew } from '../data/store';
import { BotAvatar } from '../ui/BotAvatar';
import { PillButton, SheetHeader } from '../ui/kit';
import { COLOR_ORDER, SHAPES, palette, type AvatarColor, type AvatarShape, type Colors, useTheme } from '../ui/theme';

const JOBS = ['Research', 'Inbox', 'Sales', 'Design', 'Finance', 'Support', 'Writing', 'Scheduling'];

/** Create New Bot: pick its look, then give it a role. */
export default function NewBotScreen() {
  const { C, s } = useTheme(makeStyles);
  const insets = useSafeAreaInsets();
  const [name, setName] = useState('');
  const [label, setLabel] = useState('');
  const [shape, setShape] = useState<AvatarShape>('dome');
  const [color, setColor] = useState<AvatarColor>('orange');
  const [busy, setBusy] = useState(false);
  const ok = name.trim().length > 0;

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
    <KeyboardAvoidingView style={s.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <SheetHeader title="Create New Bot" />
      <ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled">
        <View style={s.hero}>
          <BotAvatar shape={shape} color={color} size={150} />
        </View>

        <TextInput style={s.name} value={name} onChangeText={setName} placeholder="Name your Bot" placeholderTextColor={C.faint} maxLength={30} textAlign="center" />
        <TextInput style={s.role} value={label} onChangeText={setLabel} placeholder="Its role, e.g. Personal Shopper" placeholderTextColor={C.faint} maxLength={40} textAlign="center" />
        <View style={s.chips}>
          {JOBS.map((j) => (
            <Pressable key={j} style={[s.chip, label === j && s.chipOn]} onPress={() => setLabel(j)}>
              <Text style={[s.chipText, label === j && { color: C.onPrimary }]}>{j}</Text>
            </Pressable>
          ))}
        </View>

        <View style={s.shapes}>
          {SHAPES.map((sh) => (
            <Pressable key={sh} style={[s.shape, shape === sh && s.shapeOn]} onPress={() => setShape(sh)} accessibilityLabel={sh}>
              <BotAvatar shape={sh} color={color} size={48} />
            </Pressable>
          ))}
        </View>

        <View style={s.colors}>
          {COLOR_ORDER.map((c) => (
            <Pressable key={c} onPress={() => setColor(c)} accessibilityLabel={c} style={[s.ring, color === c && { borderColor: C.faint }]}>
              <View style={[s.dot, { backgroundColor: palette(c).fill }]} />
            </Pressable>
          ))}
        </View>
      </ScrollView>
      <View style={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 14, paddingTop: 8 }}>
        <PillButton title="Create" onPress={create} disabled={!ok} busy={busy} />
      </View>
    </KeyboardAvoidingView>
  );
}

const makeStyles = (C: Colors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.sheet },
  body: { paddingHorizontal: 22, paddingBottom: 20, gap: 14 },
  hero: { alignItems: 'center', justifyContent: 'center', height: 190 },
  name: { backgroundColor: C.surface2, color: C.text, fontSize: 22, fontWeight: '600', borderRadius: 18, height: 60, paddingHorizontal: 16 },
  role: { backgroundColor: 'transparent', color: C.muted, fontSize: 16, height: 36 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 99, backgroundColor: C.surface2 },
  chipOn: { backgroundColor: C.primary },
  chipText: { color: C.text, fontSize: 14, fontWeight: '500' },
  shapes: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 12, marginTop: 14 },
  shape: { width: 62, height: 62, borderRadius: 31, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: 'transparent' },
  shapeOn: { borderColor: C.surface3, backgroundColor: C.float },
  colors: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 10, marginTop: 10, paddingHorizontal: 10 },
  ring: { width: 46, height: 46, borderRadius: 23, borderWidth: 2, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center' },
  dot: { width: 34, height: 34, borderRadius: 17, borderWidth: 1, borderColor: 'rgba(0,0,0,0.06)' },
});
