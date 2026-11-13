import { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { normalizeUrl } from '../data/api';
import { crew } from '../data/store';
import { BotAvatar } from '../ui/BotAvatar';
import { C } from '../ui/theme';

type Tab = 'pc' | 'cloud';

/** First screen: connect to Crew on your PC (Wi-Fi + pairing code), sign in to Crew in the cloud, or try the demo. */
export default function WelcomeScreen() {
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<Tab>('pc');
  const [address, setAddress] = useState('');
  const [code, setCode] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const go = async () => {
    setError(null);
    const url = normalizeUrl(address);
    if (!url) return setError(tab === 'pc' ? 'Enter your computer’s address (shown in Crew).' : 'Enter your Crew address.');
    setBusy(true);
    try {
      if (tab === 'pc') await crew.pair(url, code);
      else await crew.login(url, email.trim(), password);
      router.replace('/');
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  const ready = tab === 'pc' ? address.trim() && code.replace(/\D/g, '').length === 6 : address.trim() && email.trim() && password;

  return (
    <KeyboardAvoidingView style={s.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={[s.body, { paddingTop: insets.top + 40, paddingBottom: insets.bottom + 24 }]} keyboardShouldPersistTaps="handled">
        <View style={s.crew}>
          <BotAvatar shape="dome" color="cyan" size={52} />
          <BotAvatar shape="pod" color="violet" size={68} mood="happy" />
          <BotAvatar shape="tv" color="orange" size={52} />
        </View>
        <Text style={s.title}>Welcome to Crew</Text>
        <Text style={s.sub}>AI teammates you hand real work to.</Text>

        <View style={s.tabs}>
          {(['pc', 'cloud'] as Tab[]).map((t) => (
            <Pressable key={t} style={[s.tab, tab === t && s.tabOn]} onPress={() => { setTab(t); setError(null); }}>
              <Text style={[s.tabText, tab === t && { color: '#111' }]}>{t === 'pc' ? 'My computer' : 'Crew cloud'}</Text>
            </Pressable>
          ))}
        </View>

        {tab === 'pc' ? (
          <>
            <Text style={s.help}>Open Crew on your computer and look for “Connect your phone”. Your phone must be on the same Wi-Fi.</Text>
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
        <Pressable style={[s.primary, !ready && { opacity: 0.4 }]} disabled={!ready || busy} onPress={go}>
          {busy ? <ActivityIndicator color="#fff" /> : <Text style={s.primaryText}>{tab === 'pc' ? 'Connect' : 'Sign in'}</Text>}
        </Pressable>

        <Pressable style={s.demo} onPress={() => { crew.startDemo(); router.replace('/'); }}>
          <Text style={s.demoText}>Try the demo instead</Text>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  body: { paddingHorizontal: 24, gap: 12 },
  crew: { flexDirection: 'row', justifyContent: 'center', alignItems: 'flex-end', gap: 10, marginBottom: 6 },
  title: { color: C.text, fontSize: 30, fontWeight: '700', textAlign: 'center' },
  sub: { color: C.muted, fontSize: 16, textAlign: 'center', marginBottom: 14 },
  tabs: { flexDirection: 'row', backgroundColor: C.surface, borderRadius: 14, padding: 4, gap: 4 },
  tab: { flex: 1, height: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  tabOn: { backgroundColor: '#fff' },
  tabText: { color: C.text, fontSize: 15, fontWeight: '600' },
  help: { color: C.muted, fontSize: 14, lineHeight: 20, marginTop: 4 },
  input: { backgroundColor: C.surface, color: C.text, fontSize: 16, borderRadius: 14, paddingHorizontal: 14, height: 52 },
  code: { fontSize: 24, letterSpacing: 8, textAlign: 'center', fontWeight: '700' },
  error: { color: '#FF8A8E', fontSize: 14, lineHeight: 20 },
  primary: { height: 52, borderRadius: 14, backgroundColor: C.primary, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  primaryText: { color: '#fff', fontSize: 17, fontWeight: '700' },
  demo: { alignItems: 'center', paddingVertical: 14 },
  demoText: { color: C.muted, fontSize: 15 },
});
