import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Speech from 'expo-speech';
import * as Haptics from 'expo-haptics';
import { crew } from '../data/store';
import type { Bot } from '../data/types';
import { BotAvatar } from './BotAvatar';
import { Icon } from './Icon';
import { C, palette } from './theme';

type Phase = 'connecting' | 'speaking' | 'listening' | 'thinking' | 'ended';
const LABEL: Record<Phase, string> = { connecting: 'Connecting…', speaking: 'Speaking', listening: 'Listening', thinking: 'Thinking…', ended: 'Call ended' };

/** A voice call with a Bot. In demo mode it plays a short scripted conversation with the phone's voice. */
export function CallView({ bot, incoming }: { bot: Bot; incoming: boolean }) {
  const insets = useSafeAreaInsets();
  const p = palette(bot.avatarColor);
  const [phase, setPhase] = useState<Phase>('connecting');
  const [captions, setCaptions] = useState<{ who: 'you' | 'bot'; text: string }[]>([]);
  const [muted, setMuted] = useState(false);
  const [speaker, setSpeaker] = useState(true);
  const [secs, setSecs] = useState(0);
  const alive = useRef(true);

  // Call timer
  useEffect(() => {
    const t = setInterval(() => setSecs((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, []);

  // The scripted conversation
  useEffect(() => {
    alive.current = true;
    const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
    const say = (text: string) =>
      new Promise<void>((resolve) => {
        let done = false;
        const finish = () => { if (!done) { done = true; resolve(); } };
        // Fallback in case the speech engine never reports the end.
        const guard = setTimeout(finish, 2500 + text.length * 75);
        Speech.speak(text, { rate: bot.voiceSpeed || 1, onDone: () => { clearTimeout(guard); finish(); }, onStopped: finish, onError: finish });
      });
    (async () => {
      await wait(1100);
      for (const turn of crew.callScript(bot.id, incoming)) {
        if (!alive.current) return;
        if (turn.you) {
          setPhase('listening');
          // Show your line appearing as if you're speaking it.
          for (let i = 1; i <= turn.you.length && alive.current; i += 2) {
            setCaptions((c) => upsertLast(c, 'you', turn.you.slice(0, i)));
            await wait(45);
          }
          setCaptions((c) => upsertLast(c, 'you', turn.you));
          await wait(500);
          setPhase('thinking');
          await wait(800);
        }
        if (!alive.current) return;
        setPhase('speaking');
        setCaptions((c) => [...c, { who: 'bot', text: turn.bot }]);
        await say(turn.bot);
        await wait(500);
      }
      if (alive.current) setPhase('listening');
    })();
    return () => {
      alive.current = false;
      void Speech.stop();
    };
  }, [bot.id, bot.voiceSpeed, incoming]);

  const end = () => {
    alive.current = false;
    void Speech.stop();
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    setPhase('ended');
    setTimeout(() => (router.canGoBack() ? router.back() : router.replace('/')), 350);
  };

  const mm = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;
  const last = captions.slice(-2);

  return (
    <View style={[s.screen, { paddingTop: insets.top + 20, paddingBottom: insets.bottom + 24 }]}>
      <View style={[s.glow, { backgroundColor: p.fill }]} />
      <View style={s.top}>
        <Text style={s.name}>{bot.name}</Text>
        <Text style={s.sub}>{phase === 'connecting' ? LABEL.connecting : `${mm} · ${LABEL[phase]}`}</Text>
      </View>

      <View style={s.center}>
        <Orb bot={bot} phase={phase} />
      </View>

      <View style={s.captions}>
        {last.map((c, i) => (
          <Text key={`${captions.length}-${i}`} style={[s.caption, c.who === 'you' ? s.captionYou : null, i === 0 && last.length > 1 ? { opacity: 0.45 } : null]}>
            {c.who === 'you' ? 'You: ' : ''}
            {c.text}
          </Text>
        ))}
      </View>

      <View style={s.controls}>
        <Control icon={muted ? 'micOff' : 'mic'} label={muted ? 'Unmute' : 'Mute'} on={muted} onPress={() => setMuted((m) => !m)} />
        <Pressable style={s.end} onPress={end} accessibilityLabel="End call">
          <Icon name="phoneDown" size={32} color="#fff" />
        </Pressable>
        <Control icon="speaker" label="Speaker" on={speaker} onPress={() => setSpeaker((x) => !x)} />
      </View>
    </View>
  );
}

function upsertLast(c: { who: 'you' | 'bot'; text: string }[], who: 'you' | 'bot', text: string) {
  if (c.length && c[c.length - 1].who === who) return [...c.slice(0, -1), { who, text }];
  return [...c, { who, text }];
}

function Control({ icon, label, on, onPress }: { icon: 'mic' | 'micOff' | 'speaker'; label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable style={s.ctrlWrap} onPress={onPress} accessibilityLabel={label}>
      <View style={[s.ctrl, on && { backgroundColor: '#fff' }]}>
        <Icon name={icon} size={26} color={on ? '#111' : '#fff'} />
      </View>
      <Text style={s.ctrlLabel}>{label}</Text>
    </Pressable>
  );
}

/** The Bot, breathing: bigger pulses while it talks, a gentle ring while it listens. */
function Orb({ bot, phase }: { bot: Bot; phase: Phase }) {
  const p = palette(bot.avatarColor);
  const [pulse] = useState(() => new Animated.Value(0));
  const [bob] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const speed = phase === 'speaking' ? 420 : phase === 'thinking' ? 700 : 1300;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: speed, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0, duration: speed, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    const bobLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(bob, { toValue: 1, duration: 1600, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(bob, { toValue: 0, duration: 1600, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    loop.start();
    bobLoop.start();
    return () => { loop.stop(); bobLoop.stop(); };
  }, [phase, pulse, bob]);
  const big = phase === 'speaking';
  const ring = (k: number) => ({
    transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, big ? 1.18 + k * 0.12 : 1.06 + k * 0.05] }) }],
    opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.18 - k * 0.05, big ? 0.38 - k * 0.1 : 0.22 - k * 0.06] }),
  });
  return (
    <View style={s.orb}>
      <Animated.View style={[s.ring, { backgroundColor: p.fill, width: 300, height: 300, borderRadius: 150 }, ring(1)]} />
      <Animated.View style={[s.ring, { backgroundColor: p.fill, width: 240, height: 240, borderRadius: 120 }, ring(0)]} />
      <Animated.View style={{ transform: [{ translateY: bob.interpolate({ inputRange: [0, 1], outputRange: [-6, 6] }) }] }}>
        <BotAvatar shape={bot.avatarShape} color={bot.avatarColor} size={170} mood={phase === 'speaking' ? 'happy' : 'idle'} />
      </Animated.View>
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#0B0B0D', alignItems: 'center' },
  glow: { position: 'absolute', top: -200, width: 600, height: 600, borderRadius: 300, opacity: 0.12 },
  top: { alignItems: 'center', gap: 6 },
  name: { color: '#fff', fontSize: 30, fontWeight: '700' },
  sub: { color: C.muted, fontSize: 16 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  orb: { width: 320, height: 320, alignItems: 'center', justifyContent: 'center' },
  ring: { position: 'absolute' },
  captions: { minHeight: 120, width: '100%', paddingHorizontal: 28, justifyContent: 'flex-end', gap: 8, marginBottom: 26 },
  caption: { color: '#fff', fontSize: 19, lineHeight: 26, textAlign: 'center' },
  captionYou: { color: '#B9B9C6' },
  controls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-evenly', width: '100%' },
  ctrlWrap: { alignItems: 'center', gap: 8, width: 90 },
  ctrl: { width: 66, height: 66, borderRadius: 33, backgroundColor: 'rgba(255,255,255,0.14)', alignItems: 'center', justifyContent: 'center' },
  ctrlLabel: { color: C.muted, fontSize: 13 },
  end: { width: 78, height: 78, borderRadius: 39, backgroundColor: C.danger, alignItems: 'center', justifyContent: 'center' },
});
