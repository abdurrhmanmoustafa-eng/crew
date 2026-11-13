import { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { crew, useCrew } from '../data/store';
import type { Checkins } from '../data/types';
import { Icon } from '../ui/Icon';
import { type Appearance, type Colors, setAppearance, useAppearance, useTheme } from '../ui/theme';

const TIMES = ['07:00', '08:00', '09:00', '12:00', '16:30', '18:00'];
const fmt = (t: string) => {
  const [h, m] = t.split(':').map(Number);
  return new Date(2000, 0, 1, h, m).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
};

/** Account: plan & usage, connection, check-ins, permissions. */
export default function AccountScreen() {
  const { C, s } = useTheme(makeStyles);
  const insets = useSafeAreaInsets();
  const user = useCrew((s) => s.user);
  const usage = useCrew((s) => s.usage);
  const mode = useCrew((s) => s.mode);
  const serverUrl = useCrew((s) => s.serverUrl);
  const online = useCrew((s) => s.online);
  const primary = useCrew((s) => s.bots.find((b) => b.isPrimary));
  const [check, setCheck] = useState<Checkins | null>(null);
  const appearance = useAppearance();

  useEffect(() => { crew.checkins().then(setCheck).catch(() => {}); }, []);

  const updateCheck = async (p: Partial<Checkins>) => {
    if (!check) return;
    setCheck({ ...check, ...p });
    try { setCheck(await crew.setCheckins({ ...p, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || check.timezone })); } catch (e) { Alert.alert('Not saved', (e as Error).message); }
  };

  const pct = usage ? usage.percent ?? Math.min(100, Math.round((usage.usedUsd / Math.max(usage.limitUsd, 0.0001)) * 100)) : 0;
  const resets = usage ? new Date(usage.resetsAt).toLocaleDateString(undefined, { month: 'long', day: 'numeric' }) : '';

  return (
    <View style={[s.screen, { paddingBottom: insets.bottom + 12 }]}>
      <View style={s.bar}>
        <View style={{ width: 60 }} />
        <Text style={s.barTitle}>Account</Text>
        <Pressable onPress={() => router.back()} hitSlop={10} style={{ width: 60, alignItems: 'flex-end' }}><Text style={s.done}>Done</Text></Pressable>
      </View>
      <ScrollView contentContainerStyle={s.body}>
        <View style={s.profile}>
          <View style={s.avatar}><Text style={s.avatarText}>{(user.name || 'Y')[0].toUpperCase()}</Text></View>
          <View style={{ flex: 1 }}>
            <Text style={s.name}>{user.name}</Text>
            <Text style={s.email}>{user.email}</Text>
          </View>
        </View>

        <Text style={s.section}>Appearance</Text>
        <View style={s.card}>
          <View style={s.seg}>
            {(['system', 'light', 'dark'] as Appearance[]).map((a) => (
              <Pressable key={a} style={[s.segItem, appearance === a && s.segOn]} onPress={() => setAppearance(a)} accessibilityLabel={`${a} appearance`}>
                <Text style={[s.segText, appearance === a && { color: C.onPrimary }]}>{a === 'system' ? 'System' : a === 'light' ? 'Light' : 'Dark'}</Text>
              </Pressable>
            ))}
          </View>
          <Text style={s.hint}>{appearance === 'system' ? 'Follows your phone’s light or dark setting.' : appearance === 'light' ? 'Always light.' : 'Always dark.'}</Text>
        </View>

        {usage && (
          <>
            <Text style={s.section}>Plan & usage</Text>
            <View style={s.card}>
              <View style={s.rowBetween}>
                <Text style={s.item}>{usage.enforced === false ? 'Your own keys' : `${usage.plan} plan`}</Text>
                <Text style={s.muted}>{usage.enforced === false ? `$${usage.usedUsd.toFixed(2)} this month` : `${pct}% used`}</Text>
              </View>
              {usage.enforced !== false && <View style={s.meter}><View style={[s.meterFill, { width: `${pct}%` }, pct >= 90 && { backgroundColor: C.danger }]} /></View>}
              <Text style={s.hint}>{usage.enforced === false ? 'AI runs on the keys saved on your computer, with no monthly cap.' : `This month’s AI allowance · resets ${resets}`}</Text>
            </View>
          </>
        )}

        <Text style={s.section}>Connection</Text>
        <View style={s.card}>
          <View style={s.rowBetween}>
            <Text style={s.item}>{mode === 'demo' ? 'Demo' : 'Your Crew'}</Text>
            <View style={[s.pill, mode === 'server' && { backgroundColor: online ? C.successBg : C.dangerBg }]}>
              <Text style={[s.pillText, mode === 'server' && { color: online ? C.success : C.danger }]}>{mode === 'demo' ? 'Sample Bots' : online ? 'Connected' : 'Offline'}</Text>
            </View>
          </View>
          <Text style={s.hint}>{mode === 'demo' ? 'Connect to Crew on your computer to use your real Bots.' : serverUrl?.replace(/^https?:\/\//, '')}</Text>
          <Pressable style={s.linkBtn} onPress={() => Alert.alert(mode === 'demo' ? 'Leave the demo?' : 'Sign out?', mode === 'demo' ? 'You can connect to your computer next.' : 'You can pair again any time.', [{ text: 'Cancel', style: 'cancel' }, { text: mode === 'demo' ? 'Leave' : 'Sign out', style: 'destructive', onPress: async () => { await crew.signOut(); router.dismissAll(); router.replace('/welcome'); } }])}>
            <Text style={s.linkText}>{mode === 'demo' ? 'Connect to my computer' : 'Sign out'}</Text>
          </Pressable>
        </View>

        {check && (
          <>
            <Text style={s.section}>Check-ins</Text>
            <View style={s.card}>
              <View style={s.rowBetween}>
                <View style={{ flex: 1 }}>
                  <Text style={s.item}>{primary?.name ?? 'Your main Bot'} checks in</Text>
                  <Text style={s.hint}>A short note with what’s coming up and anything waiting on you.</Text>
                </View>
                <Switch value={check.enabled} onValueChange={(v) => void updateCheck({ enabled: v })} trackColor={{ true: C.primary }} />
              </View>
              {check.enabled && (
                <View style={s.times}>
                  {TIMES.map((t) => {
                    const on = check.times.includes(t);
                    return (
                      <Pressable key={t} style={[s.time, on && s.timeOn]} onPress={() => void updateCheck({ times: on ? check.times.filter((x) => x !== t) : [...check.times, t].sort() })}>
                        <Text style={[s.timeText, on && { color: C.onPrimary }]}>{fmt(t)}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              )}
              <Pressable style={s.linkBtn} onPress={() => void crew.checkInNow().then(() => Alert.alert('On its way', `${primary?.name ?? 'Your Bot'} will message you in a moment.`))}>
                <Text style={s.linkText}>Check in now</Text>
              </Pressable>
            </View>
          </>
        )}

        <Text style={s.section}>Settings</Text>
        <View style={s.card}>
          <Row label="Connected apps" onPress={() => { router.back(); setTimeout(() => router.push('/apps'), 200); }} />
          <Row label="Permissions" onPress={() => { router.back(); setTimeout(() => router.push('/permissions'), 200); }} />
          <Row label="Try an incoming call" onPress={() => { router.back(); setTimeout(() => router.push({ pathname: '/incoming', params: { id: primary?.id ?? 'quinn' } }), 250); }} />
        </View>
      </ScrollView>
    </View>
  );
}

function Row({ label, onPress }: { label: string; onPress: () => void }) {
  const { C, s } = useTheme(makeStyles);
  return (
    <Pressable style={s.navRow} onPress={onPress}>
      <Text style={s.item}>{label}</Text>
      <Icon name="chevron" size={18} color={C.faint} />
    </Pressable>
  );
}

const makeStyles = (C: Colors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18, paddingVertical: 16, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.border },
  barTitle: { color: C.text, fontSize: 17, fontWeight: '700' },
  done: { color: C.primary, fontSize: 17, fontWeight: '700' },
  body: { padding: 20, gap: 10, paddingBottom: 40 },
  profile: { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 8 },
  avatar: { width: 56, height: 56, borderRadius: 28, backgroundColor: C.primary, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: C.onPrimary, fontSize: 24, fontWeight: '700' },
  name: { color: C.text, fontSize: 20, fontWeight: '700' },
  email: { color: C.muted, fontSize: 15 },
  section: { color: C.muted, fontSize: 13, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.6, marginTop: 14 },
  card: { backgroundColor: C.surface, borderRadius: 16, padding: 16, gap: 8 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  item: { color: C.text, fontSize: 16, fontWeight: '500' },
  muted: { color: C.muted, fontSize: 15 },
  meter: { height: 8, borderRadius: 4, backgroundColor: C.surface3, overflow: 'hidden' },
  meterFill: { height: '100%', borderRadius: 4, backgroundColor: C.primary },
  hint: { color: C.muted, fontSize: 14, lineHeight: 19 },
  pill: { backgroundColor: C.accentBg, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 99 },
  pillText: { color: C.accentText, fontSize: 13, fontWeight: '600' },
  linkBtn: { paddingTop: 4 },
  linkText: { color: C.primary, fontSize: 15, fontWeight: '600' },
  times: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  seg: { flexDirection: 'row', backgroundColor: C.surface2, borderRadius: 14, padding: 3, gap: 3 },
  segItem: { flex: 1, height: 40, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  segOn: { backgroundColor: C.primary },
  segText: { color: C.text, fontSize: 15, fontWeight: '600' },
  time: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 99, backgroundColor: C.surface2 },
  timeOn: { backgroundColor: C.primary },
  timeText: { color: C.text, fontSize: 14, fontWeight: '500' },
  navRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 8 },
});
