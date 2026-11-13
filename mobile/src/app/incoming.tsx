import { useEffect, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { useCrew } from '../data/store';
import { BotAvatar } from '../ui/BotAvatar';
import { Icon } from '../ui/Icon';
import { palette, type Colors, useTheme } from '../ui/theme';

/** A Bot is calling you. (In the finished app this rings on the lock screen through the phone's call system.) */
export default function IncomingScreen() {
  const { C, s } = useTheme(makeStyles);
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const bot = useCrew((s) => s.bots.find((b) => b.id === id) ?? s.bots.find((b) => b.isPrimary) ?? s.bots[0]);
  const [ring] = useState(() => new Animated.Value(0));

  useEffect(() => {
    const loop = Animated.loop(Animated.timing(ring, { toValue: 1, duration: 1400, easing: Easing.out(Easing.quad), useNativeDriver: true }));
    loop.start();
    // Buzz like a ringing phone.
    const buzz = setInterval(() => void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {}), 1200);
    return () => { loop.stop(); clearInterval(buzz); };
  }, [ring]);

  if (!bot) return <View style={s.screen} />;
  const p = palette(bot.avatarColor);
  const wave = (delay: number) => ({
    transform: [{ scale: ring.interpolate({ inputRange: [0, 1], outputRange: [1, 1.9 + delay] }) }],
    opacity: ring.interpolate({ inputRange: [0, 1], outputRange: [0.35, 0] }),
  });

  return (
    <View style={[s.screen, { paddingTop: insets.top + 60, paddingBottom: insets.bottom + 50 }]}>
      <View style={[s.glow, { backgroundColor: p.fill }]} />
      <Text style={s.kicker}>Crew call</Text>
      <Text style={s.name}>{bot.name}</Text>
      <Text style={s.sub}>{bot.label} · wants to talk</Text>

      <View style={s.center}>
        <Animated.View style={[s.wave, { backgroundColor: p.fill }, wave(0)]} />
        <Animated.View style={[s.wave, { backgroundColor: p.fill }, wave(0.4)]} />
        <BotAvatar shape={bot.avatarShape} color={bot.avatarColor} size={150} mood="happy" />
      </View>

      <View style={s.buttons}>
        <View style={s.btnWrap}>
          <Pressable style={[s.btn, { backgroundColor: C.danger }]} onPress={() => router.back()} accessibilityLabel="Decline">
            <Icon name="phoneDown" size={34} color="#fff" />
          </Pressable>
          <Text style={s.btnLabel}>Decline</Text>
        </View>
        <View style={s.btnWrap}>
          <Pressable
            style={[s.btn, { backgroundColor: C.success }]}
            onPress={() => router.replace({ pathname: '/call/[id]', params: { id: bot.id, incoming: '1' } })}
            accessibilityLabel="Accept"
          >
            <Icon name="phone" size={30} color="#fff" />
          </Pressable>
          <Text style={s.btnLabel}>Accept</Text>
        </View>
      </View>
    </View>
  );
}

const makeStyles = (C: Colors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg, alignItems: 'center' },
  glow: { position: 'absolute', top: -220, width: 640, height: 640, borderRadius: 320, opacity: 0.12 },
  kicker: { color: C.muted, fontSize: 15, letterSpacing: 0.5 },
  name: { color: C.text, fontSize: 40, fontWeight: '700', marginTop: 6 },
  sub: { color: C.muted, fontSize: 17, marginTop: 4 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  wave: { position: 'absolute', width: 170, height: 170, borderRadius: 85 },
  buttons: { flexDirection: 'row', justifyContent: 'space-around', width: '100%' },
  btnWrap: { alignItems: 'center', gap: 10 },
  btn: { width: 78, height: 78, borderRadius: 39, alignItems: 'center', justifyContent: 'center' },
  btnLabel: { color: C.text, fontSize: 15 },
});
