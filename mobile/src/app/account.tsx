import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useCrew } from '../data/store';
import { C } from '../ui/theme';

/** Account: plan, this month's AI allowance, and (later) the server connection. */
export default function AccountScreen() {
  const insets = useSafeAreaInsets();
  const user = useCrew((s) => s.user);
  const usage = useCrew((s) => s.usage);
  const pct = Math.min(100, Math.round((usage.usedUsd / usage.limitUsd) * 100));
  const resets = new Date(usage.resetsAt).toLocaleDateString(undefined, { month: 'long', day: 'numeric' });

  return (
    <View style={[s.screen, { paddingBottom: insets.bottom + 12 }]}>
      <View style={s.bar}>
        <View style={{ width: 60 }} />
        <Text style={s.barTitle}>Account</Text>
        <Pressable onPress={() => router.back()} hitSlop={10} style={{ width: 60, alignItems: 'flex-end' }}><Text style={s.done}>Done</Text></Pressable>
      </View>
      <ScrollView contentContainerStyle={s.body}>
        <View style={s.profile}>
          <View style={s.avatar}><Text style={s.avatarText}>{user.name[0]}</Text></View>
          <View>
            <Text style={s.name}>{user.name}</Text>
            <Text style={s.email}>{user.email}</Text>
          </View>
        </View>

        <Text style={s.section}>Plan & usage</Text>
        <View style={s.card}>
          <View style={s.planRow}>
            <Text style={s.plan}>{usage.plan} plan</Text>
            <Text style={s.planPct}>{pct}% used</Text>
          </View>
          <View style={s.meter}><View style={[s.meterFill, { width: `${pct}%` }, pct >= 90 && { backgroundColor: C.danger }]} /></View>
          <Text style={s.hint}>This month’s AI allowance · resets {resets}</Text>
        </View>

        <Text style={s.section}>Connection</Text>
        <View style={s.card}>
          <View style={s.planRow}>
            <Text style={s.item}>Mode</Text>
            <View style={s.pill}><Text style={s.pillText}>Demo</Text></View>
          </View>
          <Text style={s.hint}>You’re using sample Bots. Once your Crew server is online, you’ll sign in here and your real Bots appear.</Text>
        </View>

        <Text style={s.section}>Calls</Text>
        <Pressable style={s.card} onPress={() => { router.back(); setTimeout(() => router.push({ pathname: '/incoming', params: { id: 'quinn' } }), 250); }}>
          <Text style={s.item}>Try an incoming call</Text>
          <Text style={s.hint}>See how a Bot rings you when it needs you.</Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18, paddingVertical: 16, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.border },
  barTitle: { color: C.text, fontSize: 17, fontWeight: '700' },
  done: { color: C.primary, fontSize: 17, fontWeight: '700' },
  body: { padding: 20, gap: 10 },
  profile: { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 8 },
  avatar: { width: 56, height: 56, borderRadius: 28, backgroundColor: C.primary, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: '#fff', fontSize: 24, fontWeight: '700' },
  name: { color: C.text, fontSize: 20, fontWeight: '700' },
  email: { color: C.muted, fontSize: 15 },
  section: { color: C.muted, fontSize: 13, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.6, marginTop: 14 },
  card: { backgroundColor: C.surface, borderRadius: 16, padding: 16, gap: 8 },
  planRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  plan: { color: C.text, fontSize: 17, fontWeight: '600' },
  planPct: { color: C.muted, fontSize: 15 },
  meter: { height: 8, borderRadius: 4, backgroundColor: C.surface3, overflow: 'hidden' },
  meterFill: { height: '100%', borderRadius: 4, backgroundColor: C.primary },
  hint: { color: C.muted, fontSize: 14, lineHeight: 19 },
  item: { color: C.text, fontSize: 16, fontWeight: '500' },
  pill: { backgroundColor: 'rgba(143,89,249,0.18)', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 99 },
  pillText: { color: '#C9B3FF', fontSize: 13, fontWeight: '600' },
});
