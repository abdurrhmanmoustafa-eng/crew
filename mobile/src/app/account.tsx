import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { crew, useCrew } from '../data/store';
import { Icon } from '../ui/Icon';
import { PillButton, SheetHeader } from '../ui/kit';
import { type Colors, useTheme } from '../ui/theme';

/** Account: who you are, your plan and usage, and where you're signed in. (App settings live under Settings.) */
export default function AccountScreen() {
  const { C, s } = useTheme(makeStyles);
  const insets = useSafeAreaInsets();
  const user = useCrew((st) => st.user);
  const usage = useCrew((st) => st.usage);
  const mode = useCrew((st) => st.mode);
  const serverUrl = useCrew((st) => st.serverUrl);
  const online = useCrew((st) => st.online);
  const bots = useCrew((st) => st.bots.filter((b) => b.kind !== 'room').length);

  const pct = usage ? usage.percent ?? Math.min(100, Math.round((usage.usedUsd / Math.max(usage.limitUsd, 0.0001)) * 100)) : 0;
  const resets = usage ? new Date(usage.resetsAt).toLocaleDateString(undefined, { month: 'long', day: 'numeric' }) : '';
  const initials = (user.name || user.email || 'Y').trim().split(/\s+/).map((p) => p[0]).slice(0, 2).join('').toUpperCase();

  const signOut = () =>
    Alert.alert(mode === 'demo' ? 'Leave the demo?' : 'Log out?', mode === 'demo' ? 'You can connect to your computer next.' : 'You can pair this phone again any time.', [
      { text: 'Cancel', style: 'cancel' },
      { text: mode === 'demo' ? 'Leave' : 'Log out', style: 'destructive', onPress: async () => { await crew.signOut(); router.dismissAll(); router.replace('/welcome'); } },
    ]);

  return (
    <View style={[s.screen, { paddingTop: Math.max(insets.top - 30, 0) }]}>
      <SheetHeader title="Account" />
      <ScrollView contentContainerStyle={[s.body, { paddingBottom: insets.bottom + 30 }]}>
        <View style={s.profile}>
          <View style={s.avatar}><Text style={s.avatarText}>{initials}</Text></View>
          <Text style={s.name}>{user.name}</Text>
          <Text style={s.email}>{user.email || (mode === 'demo' ? 'Demo account' : '')}</Text>
        </View>

        <Text style={s.section}>Plan & usage</Text>
        <View style={s.card}>
          {usage ? (
            <>
              <View style={s.rowBetween}>
                <Text style={s.item}>{usage.enforced === false ? 'Your own keys' : `${usage.plan} plan`}</Text>
                <Text style={s.muted}>{usage.enforced === false ? `$${usage.usedUsd.toFixed(2)} this month` : `${pct}% used`}</Text>
              </View>
              {usage.enforced !== false && <View style={s.meter}><View style={[s.meterFill, { width: `${pct}%` }, pct >= 90 && { backgroundColor: C.danger }]} /></View>}
              <Text style={s.hint}>{usage.enforced === false ? 'AI runs on the keys saved on your computer, with no monthly cap.' : `This month’s AI allowance · resets ${resets}`}</Text>
            </>
          ) : (
            <Text style={s.hint}>Usage shows here once you’re connected.</Text>
          )}
          <View style={s.stats}>
            <Stat label="Bots" value={String(bots)} />
            {usage && <Stat label="AI this month" value={`$${usage.usedUsd.toFixed(2)}`} />}
          </View>
        </View>

        <Text style={s.section}>Signed in</Text>
        <View style={s.card}>
          <View style={s.rowBetween}>
            <Text style={s.item}>{mode === 'demo' ? 'Demo' : 'Your Crew'}</Text>
            <View style={[s.pill, mode === 'server' && { backgroundColor: online ? C.successBg : C.dangerBg }]}>
              <Text style={[s.pillText, mode === 'server' && { color: online ? C.success : C.danger }]}>{mode === 'demo' ? 'Sample Bots' : online ? 'Connected' : 'Offline'}</Text>
            </View>
          </View>
          <Text style={s.hint}>{mode === 'demo' ? 'Connect to Crew on your computer to use your real Bots.' : serverUrl?.replace(/^https?:\/\//, '')}</Text>
        </View>

        <Pressable style={s.settingsLink} onPress={() => { router.back(); setTimeout(() => router.push('/settings'), 220); }}>
          <Icon name="settings" size={20} color={C.text} />
          <Text style={[s.item, { flex: 1 }]}>Settings</Text>
          <Icon name="chevron" size={18} color={C.faint} />
        </Pressable>

        <PillButton title={mode === 'demo' ? 'Connect my computer' : 'Log out'} kind={mode === 'demo' ? 'primary' : 'danger'} onPress={signOut} style={{ marginTop: 18 }} />
      </ScrollView>
    </View>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  const { s } = useTheme(makeStyles);
  return (
    <View style={s.stat}>
      <Text style={s.statValue}>{value}</Text>
      <Text style={s.statLabel}>{label}</Text>
    </View>
  );
}

const makeStyles = (C: Colors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.sheet },
  body: { paddingHorizontal: 18, gap: 8 },
  profile: { alignItems: 'center', gap: 4, marginTop: 4, marginBottom: 6 },
  avatar: { width: 84, height: 84, borderRadius: 42, backgroundColor: C.primary, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  avatarText: { color: C.onPrimary, fontSize: 30, fontWeight: '700' },
  name: { color: C.text, fontSize: 22, fontWeight: '700' },
  email: { color: C.muted, fontSize: 15 },
  section: { color: C.muted, fontSize: 13, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.6, marginTop: 16, marginLeft: 4 },
  card: { backgroundColor: C.float, borderRadius: 20, padding: 16, gap: 10 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  item: { color: C.text, fontSize: 16, fontWeight: '500' },
  muted: { color: C.muted, fontSize: 15 },
  meter: { height: 8, borderRadius: 4, backgroundColor: C.surface3, overflow: 'hidden' },
  meterFill: { height: '100%', borderRadius: 4, backgroundColor: C.primary },
  hint: { color: C.muted, fontSize: 14, lineHeight: 19 },
  stats: { flexDirection: 'row', gap: 10, marginTop: 4 },
  stat: { flex: 1, backgroundColor: C.surface, borderRadius: 14, padding: 12 },
  statValue: { color: C.text, fontSize: 20, fontWeight: '700' },
  statLabel: { color: C.muted, fontSize: 13, marginTop: 2 },
  pill: { backgroundColor: C.accentBg, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 99 },
  pillText: { color: C.accentText, fontSize: 13, fontWeight: '600' },
  settingsLink: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.float, borderRadius: 20, padding: 16, marginTop: 16 },
});
