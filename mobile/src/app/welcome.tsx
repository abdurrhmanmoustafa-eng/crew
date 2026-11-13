import { useEffect, useState } from 'react';
import { Animated, Easing, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { normalizeUrl } from '../data/api';
import { crew } from '../data/store';
import { BotAvatar } from '../ui/BotAvatar';
import { PillButton, SheetHeader } from '../ui/kit';
import { type Colors, useTheme } from '../ui/theme';

type Step = 'start' | 'login' | 'signup';
type LoginWay = 'computer' | 'email';

// Crew's robots drifting around the page (position as a share of the screen, size, look, tilt, timing).
const FLOATERS = [
  { x: 0.06, y: 0.1, size: 96, shape: 'bean', color: 'green', r: -10, d: 0 },
  { x: 0.68, y: 0.22, size: 84, shape: 'hex', color: 'orange', r: 12, d: 500 },
  { x: -0.05, y: 0.68, size: 104, shape: 'tv', color: 'red', r: -14, d: 900 },
  { x: 0.7, y: 0.74, size: 100, shape: 'dome', color: 'blue', r: 8, d: 250 },
  { x: 0.4, y: 0.93, size: 96, shape: 'pod', color: 'magenta', r: -4, d: 700 },
];

function Floater({ f, w, h }: { f: (typeof FLOATERS)[number]; w: number; h: number }) {
  const [t] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(t, { toValue: 1, duration: 2800, delay: f.d, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(t, { toValue: 0, duration: 2800, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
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
        transform: [
          { translateY: t.interpolate({ inputRange: [0, 1], outputRange: [0, -12] }) },
          { rotate: t.interpolate({ inputRange: [0, 1], outputRange: [`${f.r}deg`, `${f.r + 4}deg`] }) },
        ],
      }}
    >
      <BotAvatar shape={f.shape} color={f.color} size={f.size} />
    </Animated.View>
  );
}

/** The login page: Crew with floating Bots, Log in, Sign up, or try the demo. */
export default function WelcomeScreen() {
  const { C, s } = useTheme(makeStyles);
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [step, setStep] = useState<Step>('start');
  const [way, setWay] = useState<LoginWay>('computer');
  const [address, setAddress] = useState('');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [invite, setInvite] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const back = () => { setStep('start'); setError(null); };

  const submit = async () => {
    setError(null);
    const url = normalizeUrl(address);
    if (!url) return setError(step === 'login' && way === 'computer' ? 'Enter your computer’s address (shown in Crew).' : 'Enter your Crew address.');
    setBusy(true);
    try {
      if (step === 'signup') await crew.signup(url, { name: name.trim(), email: email.trim(), password, code: invite.trim() || undefined });
      else if (way === 'computer') await crew.pair(url, code);
      else await crew.login(url, email.trim(), password);
      router.replace('/');
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  if (step === 'start')
    return (
      <View style={[s.screen, { paddingTop: insets.top, paddingBottom: insets.bottom + 20 }]}>
        {FLOATERS.map((f, i) => <Floater key={i} f={f} w={width} h={height} />)}
        <View style={s.center}>
          <Text style={s.brand}>Crew</Text>
          <Text style={s.tagline}>Your team of always-on Bots{'\n'}that get the work done.</Text>
          <View style={s.buttons}>
            <PillButton title="Log in" onPress={() => setStep('login')} />
            <PillButton title="Sign up" kind="secondary" onPress={() => setStep('signup')} />
            <Text style={s.demo} onPress={() => { crew.startDemo(); router.replace('/'); }}>Try the demo</Text>
          </View>
        </View>
      </View>
    );

  const ready =
    step === 'signup'
      ? address.trim() && name.trim() && email.trim() && password.length >= 8
      : way === 'computer'
        ? address.trim() && code.replace(/\D/g, '').length === 6
        : address.trim() && email.trim() && password;

  return (
    <KeyboardAvoidingView style={[s.form, { paddingTop: insets.top }]} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <SheetHeader back title={step === 'signup' ? 'Sign up' : 'Log in'} onClose={back} />
      <ScrollView contentContainerStyle={[s.formBody, { paddingBottom: insets.bottom + 24 }]} keyboardShouldPersistTaps="handled">
        <View style={s.formBots}>
          <BotAvatar shape="dome" color="blue" size={56} />
          <BotAvatar shape="pod" color={C.dark ? 'violet' : 'black'} size={74} mood="happy" />
          <BotAvatar shape="hex" color="orange" size={56} />
        </View>

        {step === 'login' && (
          <View style={s.seg}>
            {(['computer', 'email'] as LoginWay[]).map((w) => (
              <Pressable key={w} style={[s.segItem, way === w && s.segOn]} onPress={() => { setWay(w); setError(null); }}>
                <Text style={[s.segText, way === w && { color: C.onPrimary }]}>{w === 'computer' ? 'My computer' : 'Email'}</Text>
              </Pressable>
            ))}
          </View>
        )}

        {step === 'login' && way === 'computer' ? (
          <>
            <Text style={s.help}>Open Crew on your computer and look for “Connect your phone”. Your phone needs to be on the same Wi-Fi.</Text>
            <TextInput style={s.input} value={address} onChangeText={setAddress} placeholder="Computer address, e.g. 192.168.1.20:47822" placeholderTextColor={C.faint} autoCapitalize="none" autoCorrect={false} keyboardType="url" />
            <TextInput style={[s.input, s.code]} value={code} onChangeText={(v) => setCode(v.replace(/\D/g, '').slice(0, 6))} placeholder="6-digit code" placeholderTextColor={C.faint} keyboardType="number-pad" maxLength={6} />
          </>
        ) : (
          <>
            <Text style={s.help}>{step === 'signup' ? 'Create your Crew account.' : 'Log in to your Crew account.'}</Text>
            <TextInput style={s.input} value={address} onChangeText={setAddress} placeholder="Crew address, e.g. app.yourcrew.com" placeholderTextColor={C.faint} autoCapitalize="none" autoCorrect={false} keyboardType="url" />
            {step === 'signup' && <TextInput style={s.input} value={name} onChangeText={setName} placeholder="Your name" placeholderTextColor={C.faint} autoComplete="name" />}
            <TextInput style={s.input} value={email} onChangeText={setEmail} placeholder="Email" placeholderTextColor={C.faint} autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
            <TextInput style={s.input} value={password} onChangeText={setPassword} placeholder={step === 'signup' ? 'Password (8+ characters)' : 'Password'} placeholderTextColor={C.faint} secureTextEntry autoComplete={step === 'signup' ? 'new-password' : 'password'} />
            {step === 'signup' && <TextInput style={s.input} value={invite} onChangeText={setInvite} placeholder="Invite code (if you have one)" placeholderTextColor={C.faint} autoCapitalize="none" />}
          </>
        )}

        {error && <Text style={s.error}>{error}</Text>}
        <PillButton title={step === 'signup' ? 'Create account' : way === 'computer' ? 'Connect' : 'Log in'} onPress={submit} disabled={!ready} busy={busy} style={{ marginTop: 6 }} />
        <Text style={s.switch} onPress={() => { setStep(step === 'signup' ? 'login' : 'signup'); setError(null); }}>
          {step === 'signup' ? 'Already have an account? Log in' : 'New to Crew? Sign up'}
        </Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const makeStyles = (C: Colors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.dark ? C.bg : '#FAFAFA', overflow: 'hidden' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 30 },
  brand: { color: C.text, fontSize: 40, fontWeight: '700', letterSpacing: -1 },
  tagline: { color: C.muted, fontSize: 17, lineHeight: 24, textAlign: 'center', marginTop: 10 },
  buttons: { alignSelf: 'stretch', gap: 10, marginTop: 30 },
  demo: { color: C.muted, fontSize: 14, textAlign: 'center', paddingVertical: 8 },
  form: { flex: 1, backgroundColor: C.sheet },
  formBody: { paddingHorizontal: 22, gap: 12 },
  formBots: { flexDirection: 'row', justifyContent: 'center', alignItems: 'flex-end', gap: 10, marginTop: 10, marginBottom: 8 },
  seg: { flexDirection: 'row', backgroundColor: C.surface, borderRadius: 16, padding: 4, gap: 4 },
  segItem: { flex: 1, height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  segOn: { backgroundColor: C.primary },
  segText: { color: C.text, fontSize: 15, fontWeight: '600' },
  help: { color: C.muted, fontSize: 15, lineHeight: 21, textAlign: 'center', marginVertical: 4 },
  input: { backgroundColor: C.float, color: C.text, fontSize: 16, borderRadius: 16, paddingHorizontal: 16, height: 54, borderWidth: 1, borderColor: C.border },
  code: { fontSize: 24, letterSpacing: 8, textAlign: 'center', fontWeight: '700' },
  error: { color: C.danger, fontSize: 14, lineHeight: 20, textAlign: 'center' },
  switch: { color: C.muted, fontSize: 15, textAlign: 'center', paddingVertical: 10 },
});
