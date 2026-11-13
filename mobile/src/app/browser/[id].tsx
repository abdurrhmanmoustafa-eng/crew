import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View, type GestureResponderEvent, type LayoutChangeEvent } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { api } from '../../data/api';
import { crew, useCrew } from '../../data/store';
import { Icon } from '../../ui/Icon';
import { BackButton } from '../../ui/kit';
import { type Colors, useTheme } from '../../ui/theme';

// The Bot's browser screen is 1280x800; taps are scaled to it.
const W = 1280;
const H = 800;

/** Watch a Bot's browser live, and take over: tap to click, type, scroll. */
export default function BrowserScreen() {
  const { C, s } = useTheme(makeStyles);
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const bot = useCrew((s) => s.bots.find((b) => b.id === id));
  const live = useCrew((s) => s.live[id]);
  const [tick, setTick] = useState(0);
  const [box, setBox] = useState({ w: 1, h: 1 });
  const [typing, setTyping] = useState('');
  const [note, setNote] = useState<string | null>(null);

  // Refresh the picture about once a second.
  useEffect(() => {
    const t = setInterval(() => setTick((n) => n + 1), 900);
    return () => clearInterval(t);
  }, []);

  const tap = (e: GestureResponderEvent) => {
    const x = Math.round((e.nativeEvent.locationX / box.w) * W);
    const y = Math.round((e.nativeEvent.locationY / box.h) * H);
    crew.browserInput(id, { type: 'click', x, y }).catch((err) => setNote((err as Error).message));
  };

  return (
    <View style={[s.screen, { paddingTop: insets.top + 6, paddingBottom: insets.bottom + 10 }]}>
      <View style={s.bar}>
        <BackButton />
        <View style={{ flex: 1, alignItems: 'center' }}>
          <Text style={s.title}>{bot?.name}’s browser</Text>
          <Text style={s.sub}>{live?.isRunning ? live.activity : 'Idle'}</Text>
        </View>
        <View style={{ width: 40 }} />
      </View>

      <Pressable style={s.frame} onLayout={(e: LayoutChangeEvent) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })} onPress={tap}>
        <Image
          source={{ uri: `${crew.screenshotUrl(id)}?t=${tick}`, headers: api.headers() }}
          style={StyleSheet.absoluteFill}
          contentFit="fill"
          transition={0}
          cachePolicy="none"
          placeholder={null}
        />
      </Pressable>
      <Text style={s.hint}>Tap the picture to click. If it stays blank, the Bot’s browser isn’t open right now.</Text>
      {note && <Text style={s.note}>{note}</Text>}

      <View style={s.controls}>
        <Pressable style={s.ctrl} onPress={() => void crew.browserInput(id, { type: 'scroll', x: W / 2, y: H / 2, direction: 'up' })}><Text style={s.ctrlText}>▲ Scroll</Text></Pressable>
        <Pressable style={s.ctrl} onPress={() => void crew.browserInput(id, { type: 'scroll', x: W / 2, y: H / 2, direction: 'down' })}><Text style={s.ctrlText}>▼ Scroll</Text></Pressable>
        <Pressable style={s.ctrl} onPress={() => void crew.browserInput(id, { type: 'key', keys: 'Enter' })}><Text style={s.ctrlText}>Enter</Text></Pressable>
      </View>
      <View style={s.typeRow}>
        <TextInput style={s.input} value={typing} onChangeText={setTyping} placeholder="Type into the page" placeholderTextColor={C.faint} autoCapitalize="none" />
        <Pressable style={s.sendBtn} onPress={() => { if (typing) { void crew.browserInput(id, { type: 'type', text: typing }); setTyping(''); } }}>
          <Icon name="send" size={18} color={C.onPrimary} />
        </Pressable>
      </View>
    </View>
  );
}

const makeStyles = (C: Colors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg, gap: 10 },
  bar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12 },
  title: { color: C.text, fontSize: 17, fontWeight: '700' },
  sub: { color: C.muted, fontSize: 13 },
  frame: { marginHorizontal: 10, aspectRatio: W / H, borderRadius: 12, overflow: 'hidden', backgroundColor: '#000' },
  hint: { color: C.faint, fontSize: 13, textAlign: 'center', paddingHorizontal: 20 },
  note: { color: C.danger, fontSize: 13, textAlign: 'center' },
  controls: { flexDirection: 'row', gap: 8, paddingHorizontal: 12 },
  ctrl: { flex: 1, height: 42, borderRadius: 12, backgroundColor: C.surface2, alignItems: 'center', justifyContent: 'center' },
  ctrlText: { color: C.text, fontWeight: '600' },
  typeRow: { flexDirection: 'row', gap: 8, paddingHorizontal: 12 },
  input: { flex: 1, height: 44, borderRadius: 12, backgroundColor: C.surface, color: C.text, paddingHorizontal: 12, fontSize: 16 },
  sendBtn: { width: 44, height: 44, borderRadius: 12, backgroundColor: C.primary, alignItems: 'center', justifyContent: 'center' },
});
