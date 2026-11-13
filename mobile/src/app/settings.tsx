import { useEffect, useState, type ReactNode } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Constants from 'expo-constants';
import { crew, useCrew } from '../data/store';
import { setPref, usePrefs, type TextSize } from '../data/prefs';
import type { Checkins } from '../data/types';
import { Icon } from '../ui/Icon';
import { SheetHeader } from '../ui/kit';
import { type Appearance, type Colors, setAppearance, useAppearance, useTheme } from '../ui/theme';

const TIMES = ['07:00', '08:00', '09:00', '12:00', '16:30', '18:00'];
const fmt = (t: string) => {
  const [h, m] = t.split(':').map(Number);
  return new Date(2000, 0, 1, h, m).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
};

/** Settings: how the app looks and behaves on this phone. (Your account lives under Account.) */
export default function SettingsScreen() {
  const { C, s } = useTheme(makeStyles);
  const insets = useSafeAreaInsets();
  const prefs = usePrefs();
  const appearance = useAppearance();
  const mode = useCrew((st) => st.mode);
  const serverUrl = useCrew((st) => st.serverUrl);
  const primary = useCrew((st) => st.bots.find((b) => b.isPrimary));
  const [check, setCheck] = useState<Checkins | null>(null);

  useEffect(() => { crew.checkins().then(setCheck).catch(() => {}); }, []);

  const updateCheck = async (p: Partial<Checkins>) => {
    if (!check) return;
    setCheck({ ...check, ...p });
    try { setCheck(await crew.setCheckins({ ...p, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || check.timezone })); } catch (e) { Alert.alert('Not saved', (e as Error).message); }
  };
  const go = (fn: () => void) => { router.back(); setTimeout(fn, 220); };

  return (
    <View style={[s.screen, { paddingTop: Math.max(insets.top - 30, 0) }]}>
      <SheetHeader title="Settings" />
      <ScrollView contentContainerStyle={[s.body, { paddingBottom: insets.bottom + 30 }]}>
        <Section title="Appearance">
          <Segmented
            value={appearance}
            options={[['system', 'System'], ['light', 'Light'], ['dark', 'Dark']]}
            onChange={(v) => setAppearance(v as Appearance)}
          />
          <Text style={s.hint}>{appearance === 'system' ? 'Follows your phone’s light or dark setting.' : appearance === 'light' ? 'Always light.' : 'Always dark.'}</Text>
        </Section>

        <Section title="Chat">
          <Text style={s.label}>Text size</Text>
          <Segmented value={prefs.textSize} options={[['small', 'Small'], ['default', 'Default'], ['large', 'Large']]} onChange={(v) => setPref('textSize', v as TextSize)} />
          <Toggle label="Show work steps" hint="See what a Bot does while it works, like “Searched the web”." value={prefs.showSteps} onChange={(v) => setPref('showSteps', v)} />
        </Section>

        <Section title="Notifications">
          <Toggle label="Bot messages" hint="Get notified when a Bot replies or needs your OK." value={prefs.notifications} onChange={(v) => setPref('notifications', v)} />
          <Toggle label="Vibration" hint="Small vibrations on taps, approvals and calls." value={prefs.haptics} onChange={(v) => setPref('haptics', v)} />
        </Section>

        <Section title="Calls">
          <Toggle label="Natural AI voices" hint="Bots sound like real people on calls. Off uses your phone’s built-in voice." value={prefs.naturalVoice} onChange={(v) => setPref('naturalVoice', v)} />
          <Toggle label="Hands-free" hint="Notices when you stop talking. Off: tap “Done talking” after each thing you say." value={prefs.handsFree} onChange={(v) => setPref('handsFree', v)} />
          <NavRow label="Try an incoming call" onPress={() => go(() => router.push({ pathname: '/incoming', params: { id: primary?.id ?? 'quinn' } }))} />
        </Section>

        {check && (
          <Section title="Check-ins">
            <Toggle label={`${primary?.name ?? 'Your main Bot'} checks in`} hint="A short note with what’s coming up and anything waiting on you." value={check.enabled} onChange={(v) => void updateCheck({ enabled: v })} />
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
            <NavRow label="Check in now" onPress={() => void crew.checkInNow().then(() => Alert.alert('On its way', `${primary?.name ?? 'Your Bot'} will message you in a moment.`))} />
          </Section>
        )}

        <Section title="Apps & permissions">
          <NavRow label="Connected apps" onPress={() => go(() => router.push('/apps'))} />
          <NavRow label="Permissions" sub="Actions your Bots may take without asking" onPress={() => go(() => router.push('/permissions'))} />
        </Section>

        <Section title="About">
          <View style={s.aboutRow}><Text style={s.item}>Version</Text><Text style={s.muted}>{Constants.expoConfig?.version ?? '1.0.0'}</Text></View>
          <View style={s.aboutRow}><Text style={s.item}>Connected to</Text><Text style={s.muted} numberOfLines={1}>{mode === 'demo' ? 'Demo' : serverUrl?.replace(/^https?:\/\//, '') ?? '—'}</Text></View>
        </Section>
      </ScrollView>
    </View>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const { s } = useTheme(makeStyles);
  return (
    <>
      <Text style={s.section}>{title}</Text>
      <View style={s.card}>{children}</View>
    </>
  );
}

function Segmented({ value, options, onChange }: { value: string; options: [string, string][]; onChange: (v: string) => void }) {
  const { C, s } = useTheme(makeStyles);
  return (
    <View style={s.seg}>
      {options.map(([v, label]) => (
        <Pressable key={v} style={[s.segItem, value === v && s.segOn]} onPress={() => onChange(v)} accessibilityRole="radio" accessibilityState={{ checked: value === v }}>
          <Text style={[s.segText, value === v && { color: C.onPrimary }]}>{label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

function Toggle({ label, hint, value, onChange }: { label: string; hint?: string; value: boolean; onChange: (v: boolean) => void }) {
  const { C, s } = useTheme(makeStyles);
  return (
    <View style={s.toggle}>
      <View style={{ flex: 1 }}>
        <Text style={s.item}>{label}</Text>
        {hint && <Text style={s.hint}>{hint}</Text>}
      </View>
      <Switch value={value} onValueChange={onChange} trackColor={{ true: C.primary, false: C.surface3 }} thumbColor={C.dark && value ? C.onPrimary : undefined} />
    </View>
  );
}

function NavRow({ label, sub, onPress }: { label: string; sub?: string; onPress: () => void }) {
  const { C, s } = useTheme(makeStyles);
  return (
    <Pressable style={s.navRow} onPress={onPress}>
      <View style={{ flex: 1 }}>
        <Text style={s.item}>{label}</Text>
        {sub && <Text style={s.hint}>{sub}</Text>}
      </View>
      <Icon name="chevron" size={18} color={C.faint} />
    </Pressable>
  );
}

const makeStyles = (C: Colors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.sheet },
  body: { paddingHorizontal: 18, gap: 8 },
  section: { color: C.muted, fontSize: 13, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.6, marginTop: 16, marginLeft: 4 },
  card: { backgroundColor: C.float, borderRadius: 20, padding: 16, gap: 12 },
  label: { color: C.muted, fontSize: 14, fontWeight: '600' },
  item: { color: C.text, fontSize: 16, fontWeight: '500' },
  muted: { color: C.muted, fontSize: 15, flexShrink: 1, textAlign: 'right' },
  hint: { color: C.muted, fontSize: 13, lineHeight: 18, marginTop: 2 },
  seg: { flexDirection: 'row', backgroundColor: C.surface, borderRadius: 14, padding: 3, gap: 3 },
  segItem: { flex: 1, height: 40, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  segOn: { backgroundColor: C.primary },
  segText: { color: C.text, fontSize: 15, fontWeight: '600' },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  navRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 2 },
  aboutRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  times: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  time: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 99, backgroundColor: C.surface },
  timeOn: { backgroundColor: C.primary },
  timeText: { color: C.text, fontSize: 14, fontWeight: '500' },
});
