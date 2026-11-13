import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Speech from 'expo-speech';
import * as Haptics from 'expo-haptics';
import { File } from 'expo-file-system';
import { AudioModule, RecordingPresets, setAudioModeAsync, useAudioRecorder, useAudioRecorderState } from 'expo-audio';
import { crew, getState, useCrew } from '../data/store';
import type { Bot } from '../data/types';
import { BotAvatar } from './BotAvatar';
import { Icon } from './Icon';
import { C, palette } from './theme';

type Phase = 'connecting' | 'speaking' | 'listening' | 'thinking' | 'ended';
const LABEL: Record<Phase, string> = { connecting: 'Connecting…', speaking: 'Speaking', listening: 'Listening', thinking: 'Thinking…', ended: 'Call ended' };
type Caption = { who: 'you' | 'bot'; text: string };

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Spoken text: no markdown, not too long. */
function forSpeech(md: string) {
  let t = md.replace(/```[\s\S]*?```/g, ' ').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/https?:\/\/\S+/g, 'the link in the chat').replace(/[*_`#>|]/g, '').replace(/^\s*[-•]\s+/gm, '').replace(/\n{2,}/g, '. ').replace(/\s+/g, ' ').trim();
  if (t.length > 600) t = `${t.slice(0, t.lastIndexOf('. ', 600) + 1 || 600)} The rest is in the chat.`;
  return t;
}

/** A voice call with a Bot. With your Crew connected it's a real conversation; in demo mode it plays a short script. */
export function CallView({ bot, incoming }: { bot: Bot; incoming: boolean }) {
  const insets = useSafeAreaInsets();
  const real = useCrew((s) => s.mode === 'server');
  const p = palette(bot.avatarColor);
  const [phase, setPhase] = useState<Phase>('connecting');
  const [captions, setCaptions] = useState<Caption[]>([]);
  const [muted, setMuted] = useState(false);
  const [speaker, setSpeaker] = useState(true);
  const [secs, setSecs] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const alive = useRef(true);
  const mutedRef = useRef(false);
  const doneTalking = useRef<(() => void) | null>(null);
  const recorder = useAudioRecorder({ ...RecordingPresets.HIGH_QUALITY, isMeteringEnabled: true });
  const recState = useAudioRecorderState(recorder, 120);
  const meter = useRef<number | undefined>(undefined);
  useEffect(() => { meter.current = recState.metering; }, [recState.metering]);
  useEffect(() => { mutedRef.current = muted; }, [muted]);

  useEffect(() => {
    const t = setInterval(() => setSecs((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    alive.current = true;
    const say = (text: string) =>
      new Promise<void>((resolve) => {
        let done = false;
        const finish = () => { if (!done) { done = true; resolve(); } };
        const guard = setTimeout(finish, 2500 + text.length * 75);
        Speech.speak(text, { rate: bot.voiceSpeed || 1, onDone: () => { clearTimeout(guard); finish(); }, onStopped: finish, onError: finish });
      });
    const botSays = async (text: string) => {
      if (!alive.current) return;
      setPhase('speaking');
      setCaptions((c) => [...c, { who: 'bot', text }]);
      await say(forSpeech(text));
    };

    // ---- demo: a short scripted conversation ----
    const demo = async () => {
      await wait(1100);
      for (const turn of crew.callScript(bot.id, incoming)) {
        if (!alive.current) return;
        if (turn.you) {
          setPhase('listening');
          for (let i = 1; i <= turn.you.length && alive.current; i += 2) {
            setCaptions((c) => upsertLast(c, 'you', turn.you.slice(0, i)));
            await wait(45);
          }
          setCaptions((c) => upsertLast(c, 'you', turn.you));
          await wait(500);
          setPhase('thinking');
          await wait(800);
        }
        await botSays(turn.bot);
        await wait(400);
      }
      if (alive.current) setPhase('listening');
    };

    // ---- real: listen → transcribe → your Bot works → it answers out loud ----
    const listenOnce = async (): Promise<string> => {
      await recorder.prepareToRecordAsync();
      recorder.record();
      setPhase('listening');
      const started = Date.now();
      let heard = false;
      let lastLoud = Date.now();
      await new Promise<void>((resolve) => {
        doneTalking.current = resolve;
        const t = setInterval(() => {
          if (!alive.current) { clearInterval(t); resolve(); return; }
          const db = meter.current;
          if (!mutedRef.current && typeof db === 'number' && db > -38) { heard = true; lastLoud = Date.now(); }
          // You stopped talking (1.3 s of quiet), or 45 s passed.
          if ((heard && Date.now() - lastLoud > 1300) || Date.now() - started > 45_000) { clearInterval(t); resolve(); }
        }, 120);
      });
      doneTalking.current = null;
      await recorder.stop();
      if (!alive.current || mutedRef.current) return '';
      const uri = recorder.uri;
      if (!uri) return '';
      setPhase('thinking');
      const audio = await new File(uri).base64();
      return crew.transcribe(bot.id, audio, 'audio/mp4');
    };

    const waitForReply = async (since: number): Promise<string> => {
      const startAt = Date.now();
      let settled = 0;
      while (alive.current && Date.now() - startAt < 150_000) {
        await wait(600);
        const st = getState();
        const live = st.live[bot.id];
        if (live?.awaiting) return `I need your OK on screen first: ${live.awaiting}.`;
        const replies = (st.rows[bot.id] ?? []).filter((r) => r.seq > since && r.body.type === 'message' && r.body.role === 'assistant');
        const streaming = replies.some((r) => r.body.type === 'message' && r.body.streaming);
        if (!live?.isRunning && !streaming && replies.length) {
          if (!settled) settled = Date.now();
          else if (Date.now() - settled > 900) return replies.map((r) => (r.body.type === 'message' ? r.body.text : '')).join('\n\n');
        } else settled = 0;
      }
      return 'This is taking a while. I’ll put the answer in our chat.';
    };

    const realCall = async () => {
      if (Platform.OS === 'web') { setError('Voice calls work in the phone app.'); return; }
      const perm = await AudioModule.requestRecordingPermissionsAsync();
      if (!perm.granted) { setError('Allow microphone access in Settings to call your Bots.'); return; }
      await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: true });
      crew.setActive(bot.id);
      await wait(600);
      await botSays(incoming ? `Hi, it’s ${bot.name}. You picked up! What can I do for you?` : `Hey, it’s ${bot.name}. What can I do for you?`);
      while (alive.current) {
        let heard = '';
        try { heard = (await listenOnce()).trim(); } catch (err) { setError((err as Error).message); await wait(1500); continue; }
        if (!alive.current) break;
        if (!heard) continue;
        setCaptions((c) => [...c, { who: 'you', text: heard }]);
        if (/^(bye|goodbye|hang up|end (the )?call|that'?s all)[.!]?$/i.test(heard)) { await botSays('Talk soon!'); break; }
        const before = Math.max(0, ...(getState().rows[bot.id] ?? []).map((r) => r.seq));
        try { await crew.send(bot.id, heard); } catch { await botSays('Sorry, I couldn’t reach your computer.'); continue; }
        setPhase('thinking');
        const reply = await waitForReply(before);
        await botSays(reply);
      }
      if (alive.current) end();
    };

    void (real ? realCall() : demo());
    return () => {
      alive.current = false;
      doneTalking.current?.();
      void Speech.stop();
      void recorder.stop().catch(() => {});
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bot.id, real, incoming]);

  function end() {
    alive.current = false;
    doneTalking.current?.();
    void Speech.stop();
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    setPhase('ended');
    setTimeout(() => (router.canGoBack() ? router.back() : router.replace('/')), 350);
  }

  const mm = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;
  const last = captions.slice(-2);

  return (
    <View style={[s.screen, { paddingTop: insets.top + 20, paddingBottom: insets.bottom + 24 }]}>
      <View style={[s.glow, { backgroundColor: p.fill }]} />
      <View style={s.top}>
        <Text style={s.name}>{bot.name}</Text>
        <Text style={s.sub}>{phase === 'connecting' ? LABEL.connecting : `${mm} · ${muted && phase === 'listening' ? 'Muted' : LABEL[phase]}`}</Text>
      </View>

      <View style={s.center}>
        <Orb bot={bot} phase={phase} />
      </View>

      <View style={s.captions}>
        {error ? <Text style={[s.caption, { color: '#FF9DA0' }]}>{error}</Text> : last.map((c, i) => (
          <Text key={`${captions.length}-${i}`} style={[s.caption, c.who === 'you' ? s.captionYou : null, i === 0 && last.length > 1 ? { opacity: 0.45 } : null]} numberOfLines={4}>
            {c.who === 'you' ? 'You: ' : ''}
            {c.text}
          </Text>
        ))}
        {real && phase === 'listening' && !muted && (
          <Pressable style={s.doneBtn} onPress={() => doneTalking.current?.()}>
            <Text style={s.doneText}>Done talking</Text>
          </Pressable>
        )}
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

function upsertLast(c: Caption[], who: Caption['who'], text: string) {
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
  captions: { minHeight: 140, width: '100%', paddingHorizontal: 28, justifyContent: 'flex-end', alignItems: 'center', gap: 8, marginBottom: 22 },
  caption: { color: '#fff', fontSize: 19, lineHeight: 26, textAlign: 'center' },
  captionYou: { color: '#B9B9C6' },
  doneBtn: { marginTop: 6, paddingHorizontal: 18, paddingVertical: 9, borderRadius: 99, backgroundColor: 'rgba(255,255,255,0.12)' },
  doneText: { color: '#fff', fontWeight: '600' },
  controls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-evenly', width: '100%' },
  ctrlWrap: { alignItems: 'center', gap: 8, width: 90 },
  ctrl: { width: 66, height: 66, borderRadius: 33, backgroundColor: 'rgba(255,255,255,0.14)', alignItems: 'center', justifyContent: 'center' },
  ctrlLabel: { color: C.muted, fontSize: 13 },
  end: { width: 78, height: 78, borderRadius: 39, backgroundColor: C.danger, alignItems: 'center', justifyContent: 'center' },
});
