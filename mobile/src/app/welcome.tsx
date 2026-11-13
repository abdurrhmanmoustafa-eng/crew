import { useEffect, useState } from 'react';
import { Animated, Easing, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { normalizeUrl } from '../data/api';
import { crew } from '../data/store';
import { BotAvatar } from '../ui/BotAvatar';
import { PillButton, SheetHeader } from '../ui/kit';
import { type Colors, useTheme } from '../ui/theme';

type Step = 'start' | 'pc' | 'cloud';

// Crew's robots floating around the title (position as a share of the screen, size, look, drift).
const FLOATERS = [
  { x: 0.08, y: 0.1, size: 78, shape: 'bean', color: 'green', r: -8, d: 0 },
  { x: 0.7, y: 0.2, size: 70, shape: 'hex', color: 'orange', r: 10, d: 400 },
  { x: -0.02, y: 0.7, size: 84, shape: 'tv', color: 'red', r: -12, d: 800 },
  { x: 0.74, y: 0.74, size: 82, shape: 'dome', color: 'blue', r: 8, d: 200 },
  { x: 0.4, y: 0.92, size: 76, shape: 'pod', color: 'magenta', r: -4, d: 600 },
];

function Floater({ f, w, h }: { f: (typeof FLOATERS)[number]; w: number; h: number }) {
  const [t] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(t, { toValue: 1, duration: 2600, delay: f.d, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(t, { toValue: 0, duration: 2600, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [t, f.d]);
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute',
        left: f.x * w,
        top: f.y * h,
        transform: [{ translateY: t.interpolate({ inputRange: [0, 1], outputRange: [0, -10] }) }, { rotate: `${f.r}deg` }],
      }}
    >
      <BotAvatar shape={f.shape} color={f.color} size={f.size} />
    </Animated.View>
  );
}

/** First screen: Crew with floating Bots, then connect to your computer, sign in to the cloud, or try the demo. */
export default function WelcomeScreen() {
  const { C, s } = useTheme(makeStyles);
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [step, setStep] = useState<Step>('start');
  const [address, setAddress] = useState('');
  const [code, setCode] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const go = async () => {
    setError(null);
    const url = normalizeUrl(address);
    if (!url) return setError(step === 'pc' ? 'Enter your computer’s address (shown in Crew).' : 'Enter your Crew address.');
    setBusy(true);
    try {
      if (step === 'pc') await crew.pair(url, code);
      else await crew.login(url, email.trim(), password);
      router.replace('/');
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  if (step === 'start')
    return (
      <View style={[s.screen, { paddingTop: insets.top, paddingBottom: insets.bottom + 24 }]}>
        {FLOATERS.map((f, i) => <Floater key={i} f={f} w={width} h={height} />)}
        <View style={s.center}>
          <Text style={s.brand}>Crew</Text>
          <Text style={s.tagline}>Your team of always-on Bots{'\n'}that get the work done.</Text>
          <View style={s.buttons}>
            <PillButton title="Connect my computer" onPress={() => setStep('pc')} />
            <PillButton title="Sign in" kind="secondary" onPress={() => setStep('cloud')} />
            <Text style={s.demo} onPress={() => { crew.startDemo(); router.replace('/'); }}>Try the demo</Text>
          </View>
        </View>
      </View>
    );

  const ready = step === 'pc' ? address.trim() && code.replace(/\D/g, '').length === 6 : address.trim() && email.trim() && password;

  return (
    <KeyboardAvoidingView style={[s.screen, { paddingTop: insets.top }]} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <SheetHeader back title={step === 'pc' ? 'Connect my computer' : 'Sign in'} onClose={() => { setStep('start'); setError(null); }} />
      <ScrollView contentContainerStyle={[s.form, { paddingBottom: insets.bottom + 24 }]} keyboardShouldPersistTaps="handled">
        <View style={s.formBots}>
          <BotAvatar shape="dome" color="blue" size={54} />
          <BotAvatar shape="pod" color="black" size={70} mood="happy" />
          <BotAvatar shape="hex" color="orange" size={54} />
        </View>
        {step === 'pc' ? (
          <>
            <Text style={s.help}>Open Crew on your computer and look for “Connect your phone”. Your phone needs to be on the same Wi-Fi.</Text>
            <TextInput style={s.input} value={address} onChangeText={setAddress} placeholder="Computer address, e.g. 192.168.1.20:47822" placeholderTextColor={C.faint} autoCapitalize="none" autoCorrect={false} keyboardType="url" />
            <TextInput style={[s.input, s.code]} value={code} onChangeText={(v) => setCode(v.replace(/\D/g, '').slice(0, 6))} placeholder="6-digit code" placeholderTextColor={C.faint} keyboardType="number-pad" maxLength={6} />
          </>
        ) : (
          <>
            <Text style={s.help}>Sign in to your Crew account.</Text>
            <TextInput style={s.input} value={address} onChangeText={setAddress} placeholder="Crew address, e.g. app.yourcrew.com" placeholderTextColor={C.faint} autoCapitalize="none" autoCorrect={false} keyboardType="url" />
            <TextInput style={s.input} value={email} onChangeText={setEmail} placeholder="Email" placeholderTextColor={C.faint} autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
            <TextInput style={s.input} value={password} onChangeText={setPassword} placeholder="Password" placeholderTextColor={C.faint} secureTextEntry autoComplete="password" />
          </>
        )}
        {error && <Text style={s.error}>{error}</Text>}
        <PillButton title={step === 'pc' ? 'Connect' : 'Log in'} onPress={go} disabled={!ready} busy={busy} style={{ marginTop: 6 }} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const makeStyles = (C: Colors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.sheet },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 28 },
  brand: { color: C.text, fontSize: 44, fontWeight: '700', letterSpacing: -1 },
  tagline: { color: C.muted, fontSize: 18, lineHeight: 25, textAlign: 'center', marginTop: 8 },
  buttons: { alignSelf: 'stretch', gap: 12, marginTop: 34 },
  demo: { color: C.muted, fontSize: 15, textAlign: 'center', paddingVertical: 10 },
  form: { paddingHorizontal: 22, gap: 12 },
  formBots: { flexDirection: 'row', justifyContent: 'center', alignItems: 'flex-end', gap: 10, marginVertical: 18 },
  help: { color: C.muted, fontSize: 15, lineHeight: 21, textAlign: 'center', marginBottom: 6 },
  input: { backgroundColor: C.surface, color: C.text, fontSize: 16, borderRadius: 16, paddingHorizontal: 16, height: 54 },
  code: { fontSize: 24, letterSpacing: 8, textAlign: 'center', fontWeight: '700' },
  error: { color: C.danger, fontSize: 14, lineHeight: 20, textAlign: 'center' },
});
