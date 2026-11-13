import { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { crew, useCrew } from '../../data/store';
import type { BotDetails } from '../../data/types';
import { BotAvatar } from '../../ui/BotAvatar';
import { Icon } from '../../ui/Icon';
import { BackButton } from '../../ui/kit';
import { COLOR_ORDER, SHAPES, palette, type Colors, useTheme } from '../../ui/theme';
import { shortTime } from '../../ui/format';
import { NATURAL_VOICES, speakAsBot, stopSpeaking } from '../../data/voice';

const SPEEDS = [0.8, 1, 1.2, 1.4];

/** Everything about one Bot: its setup, what it remembers, its skills, routines, tasks and files. */
export default function BotDetailsScreen() {
  const { C, s } = useTheme(makeStyles);
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const bot = useCrew((s) => s.bots.find((b) => b.id === id));
  const mode = useCrew((s) => s.mode);
  const [d, setD] = useState<BotDetails | null>(null);
  const [name, setName] = useState(bot?.name ?? '');
  const [label, setLabel] = useState(bot?.label ?? '');
  const [instructions, setInstructions] = useState(bot?.instructions ?? '');
  const [skillName, setSkillName] = useState('');
  const [skillBody, setSkillBody] = useState('');
  const [addingSkill, setAddingSkill] = useState(false);

  const load = useCallback(() => {
    crew.details(id).then(setD).catch((e) => Alert.alert('Couldn’t load', (e as Error).message));
  }, [id]);
  useEffect(() => { load(); }, [load]);

  if (!bot) return <View style={s.screen} />;
  const isRoom = bot.kind === 'room';
  const dirty = name.trim() !== bot.name || label.trim() !== bot.label || instructions.trim() !== (bot.instructions ?? '');

  const save = async () => {
    try {
      await crew.updateBot(bot.id, { name: name.trim() || bot.name, label: label.trim(), instructions: instructions.trim() });
    } catch (e) {
      Alert.alert('Not saved', (e as Error).message);
    }
  };
  const safe = (fn: () => Promise<unknown>) => async () => {
    try { await fn(); load(); } catch (e) { Alert.alert('Something went wrong', (e as Error).message); }
  };

  return (
    <View style={s.screen}>
      <View style={[s.bar, { paddingTop: insets.top + 6 }]}>
        <BackButton />
        <Text style={s.barTitle}>{isRoom ? 'Group' : 'Bot'} details</Text>
        <Pressable onPress={save} disabled={!dirty} hitSlop={10} style={{ width: 50, alignItems: 'flex-end' }}>
          <Text style={[s.saveText, !dirty && { opacity: 0.3 }]}>Save</Text>
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={[s.body, { paddingBottom: insets.bottom + 30 }]} keyboardShouldPersistTaps="handled">
        {!isRoom && (
          <View style={s.hero}>
            <View style={[s.heroGlow, { backgroundColor: palette(bot.avatarColor).fill }]} />
            <BotAvatar shape={bot.avatarShape} color={bot.avatarColor} size={110} mood="happy" />
          </View>
        )}

        <Section title="About">
          <Field label="Name"><TextInput style={s.input} value={name} onChangeText={setName} placeholderTextColor={C.faint} /></Field>
          {!isRoom && <Field label="Job"><TextInput style={s.input} value={label} onChangeText={setLabel} placeholder="e.g. Research" placeholderTextColor={C.faint} /></Field>}
          {!isRoom && (
            <Field label="Instructions" hint="How it should work for you: tone, priorities, things to always or never do.">
              <TextInput style={[s.input, s.multi]} value={instructions} onChangeText={setInstructions} multiline placeholder="e.g. Keep replies short. Always check my calendar before booking." placeholderTextColor={C.faint} />
            </Field>
          )}
        </Section>

        {!isRoom && (
          <Section title="Look">
            <View style={s.grid}>
              {SHAPES.map((sh) => (
                <Pressable key={sh} style={[s.tile, bot.avatarShape === sh && s.tileOn]} onPress={() => void crew.updateBot(bot.id, { avatarShape: sh })}>
                  <BotAvatar shape={sh} color={bot.avatarColor} size={40} />
                </Pressable>
              ))}
            </View>
            <View style={[s.grid, { marginTop: 10 }]}>
              {COLOR_ORDER.map((c) => (
                <Pressable key={c} onPress={() => void crew.updateBot(bot.id, { avatarColor: c })} style={[s.swatchRing, bot.avatarColor === c && { borderColor: C.faint }]}>
                  <View style={[s.swatch, { backgroundColor: palette(c).fill }]} />
                </Pressable>
              ))}
            </View>
          </Section>
        )}

        {!isRoom && (
          <Section title="Voice">
            {mode === 'server' && (
              <>
                <Text style={s.hint}>{bot.name}’s voice on calls. Tap one to hear it.</Text>
                <View style={[s.grid, { marginBottom: 10 }]}>
                  {NATURAL_VOICES.map((v) => {
                    const on = (bot.voice ?? '') === v;
                    return (
                      <Pressable
                        key={v}
                        style={[s.voiceChip, on && s.segOn]}
                        onPress={() => {
                          void crew.updateBot(bot.id, { voice: v });
                          stopSpeaking();
                          void speakAsBot(`Hi, I’m ${bot.name}. This is how I’ll sound on our calls.`, bot.id, { voice: v });
                        }}
                      >
                        <Text style={[s.segText, on && { color: C.onPrimary }]}>{v}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              </>
            )}
            <Text style={s.hint}>How fast {bot.name} talks on calls.</Text>
            <View style={s.seg}>
              {SPEEDS.map((v) => (
                <Pressable key={v} style={[s.segItem, Math.abs((bot.voiceSpeed || 1) - v) < 0.01 && s.segOn]} onPress={() => void crew.updateBot(bot.id, { voiceSpeed: v })}>
                  <Text style={[s.segText, Math.abs((bot.voiceSpeed || 1) - v) < 0.01 && { color: C.onPrimary }]}>{v}×</Text>
                </Pressable>
              ))}
            </View>
          </Section>
        )}

        <Section title="Work">
          <Link icon="file" label="Library" sub="Files this Bot made for you" onPress={() => router.push({ pathname: '/library/[id]', params: { id: bot.id } })} />
          {mode === 'server' && !isRoom && <Link icon="globe" label="Browser" sub="Watch it work, or take over" onPress={() => router.push({ pathname: '/browser/[id]', params: { id: bot.id } })} />}
        </Section>

        {d && !isRoom && (
          <>
            <Section title={`Tasks · ${d.tasks.length}`}>
              {d.tasks.length === 0 ? <Text style={s.empty}>Nothing in progress.</Text> : d.tasks.map((t) => (
                <View key={t.id} style={s.row}>
                  <View style={[s.state, { backgroundColor: t.state === 'done' ? C.success : t.state === 'needs_input' ? C.warn : palette(bot.avatarColor).fill }]} />
                  <View style={{ flex: 1 }}>
                    <Text style={s.rowTitle}>{t.title}</Text>
                    <Text style={s.rowSub}>{t.state === 'done' ? 'Done' : t.state === 'needs_input' ? 'Needs you' : 'Working'}{t.note ? ` · ${t.note}` : ''}</Text>
                  </View>
                </View>
              ))}
            </Section>

            <Section title={`Routines · ${d.routines.length}`}>
              {d.routines.length === 0 ? <Text style={s.empty}>No schedules yet. Ask {bot.name} something like “every weekday at 8, send me a summary”.</Text> : d.routines.map((r) => (
                <View key={r.id} style={s.row}>
                  <View style={{ flex: 1 }}>
                    <Text style={s.rowTitle}>{r.name}</Text>
                    <Text style={s.rowSub}>{r.description}{r.nextRunAt && r.enabled ? ` · next ${new Date(r.nextRunAt).toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' })}` : ''}</Text>
                  </View>
                  <Pressable hitSlop={8} onPress={safe(() => crew.runRoutine(r.id))} style={s.iconBtn} accessibilityLabel="Run now"><Icon name="play" size={14} color={C.text} /></Pressable>
                  <Switch value={r.enabled} onValueChange={(v) => void safe(() => crew.setRoutine(bot.id, r.id, v))()} trackColor={{ true: palette(bot.avatarColor).action }} />
                  <Pressable hitSlop={8} onPress={() => Alert.alert('Delete routine?', r.name, [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: safe(() => crew.deleteRoutine(bot.id, r.id)) }])}>
                    <Icon name="trash" size={18} color={C.faint} />
                  </Pressable>
                </View>
              ))}
            </Section>

            <Section title={`Memories · ${d.memories.length}`}>
              {d.memories.length === 0 ? <Text style={s.empty}>{bot.name} hasn’t saved anything about you yet.</Text> : d.memories.map((m) => (
                <View key={m.id} style={s.row}>
                  <View style={{ flex: 1 }}>
                    <Text style={s.rowTitle}>{m.text}</Text>
                    <Text style={s.rowSub}>{shortTime(m.createdAt)}</Text>
                  </View>
                  <Pressable hitSlop={8} onPress={safe(() => crew.deleteMemory(bot.id, m.id))} accessibilityLabel="Forget"><Icon name="trash" size={18} color={C.faint} /></Pressable>
                </View>
              ))}
            </Section>

            <Section title={`Skills · ${d.skills.length}`}>
              {d.skills.map((k) => (
                <View key={k.id} style={s.row}>
                  <View style={{ flex: 1 }}>
                    <Text style={s.rowTitle}>{k.name}</Text>
                    <Text style={s.rowSub} numberOfLines={2}>{k.description || k.body}</Text>
                  </View>
                  <Pressable hitSlop={8} onPress={safe(() => crew.deleteSkill(bot.id, k.id))}><Icon name="trash" size={18} color={C.faint} /></Pressable>
                </View>
              ))}
              {addingSkill ? (
                <View style={{ gap: 8, marginTop: 6 }}>
                  <TextInput style={s.input} value={skillName} onChangeText={setSkillName} placeholder="Skill name, e.g. Weekly report" placeholderTextColor={C.faint} />
                  <TextInput style={[s.input, s.multi]} value={skillBody} onChangeText={setSkillBody} multiline placeholder="The steps to follow" placeholderTextColor={C.faint} />
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <Pressable style={[s.btn, s.btnGhost]} onPress={() => setAddingSkill(false)}><Text style={s.btnGhostText}>Cancel</Text></Pressable>
                    <Pressable
                      style={[s.btn, { backgroundColor: palette(bot.avatarColor).action }, !(skillName.trim() && skillBody.trim()) && { opacity: 0.4 }]}
                      disabled={!(skillName.trim() && skillBody.trim())}
                      onPress={safe(async () => { await crew.addSkill(bot.id, { name: skillName.trim(), body: skillBody.trim() }); setSkillName(''); setSkillBody(''); setAddingSkill(false); })}
                    >
                      <Text style={s.btnText}>Add skill</Text>
                    </Pressable>
                  </View>
                </View>
              ) : (
                <Pressable style={s.addRow} onPress={() => setAddingSkill(true)}><Icon name="plus" size={18} color={C.primary} /><Text style={s.addText}>Teach a skill</Text></Pressable>
              )}
            </Section>
          </>
        )}

        {!bot.isPrimary && (
          <Pressable
            style={s.delete}
            onPress={() => Alert.alert(`Delete ${bot.name}?`, 'Its chat, memories and routines are removed.', [
              { text: 'Cancel', style: 'cancel' },
              { text: 'Delete', style: 'destructive', onPress: async () => { try { await crew.deleteBot(bot.id); router.dismissAll(); } catch (e) { Alert.alert('Not deleted', (e as Error).message); } } },
            ])}
          >
            <Text style={s.deleteText}>Delete {isRoom ? 'group' : 'Bot'}</Text>
          </Pressable>
        )}
      </ScrollView>
    </View>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const { s } = useTheme(makeStyles);
  return (
    <View style={{ gap: 8 }}>
      <Text style={s.section}>{title}</Text>
      <View style={s.card}>{children}</View>
    </View>
  );
}
function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  const { s } = useTheme(makeStyles);
  return (
    <View style={{ gap: 6, marginBottom: 6 }}>
      <Text style={s.fieldLabel}>{label}</Text>
      {children}
      {hint && <Text style={s.hint}>{hint}</Text>}
    </View>
  );
}
function Link({ icon, label, sub, onPress }: { icon: 'file' | 'globe'; label: string; sub: string; onPress: () => void }) {
  const { C, s } = useTheme(makeStyles);
  return (
    <Pressable style={s.row} onPress={onPress}>
      <Icon name={icon} size={20} color={C.text} />
      <View style={{ flex: 1 }}>
        <Text style={s.rowTitle}>{label}</Text>
        <Text style={s.rowSub}>{sub}</Text>
      </View>
      <Icon name="chevron" size={18} color={C.faint} />
    </Pressable>
  );
}

const makeStyles = (C: Colors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, paddingBottom: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.border },
  back: { width: 50 },
  barTitle: { color: C.text, fontSize: 17, fontWeight: '700' },
  saveText: { color: C.primary, fontSize: 17, fontWeight: '700' },
  body: { padding: 18, gap: 18 },
  hero: { alignItems: 'center', justifyContent: 'center', height: 150 },
  heroGlow: { position: 'absolute', width: 150, height: 150, borderRadius: 75, opacity: 0.14 },
  section: { color: C.muted, fontSize: 13, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.6 },
  card: { backgroundColor: C.surface, borderRadius: 16, padding: 14, gap: 6 },
  fieldLabel: { color: C.muted, fontSize: 13, fontWeight: '600' },
  hint: { color: C.faint, fontSize: 13, lineHeight: 18 },
  input: { backgroundColor: C.surface2, color: C.text, fontSize: 16, borderRadius: 12, paddingHorizontal: 12, height: 46 },
  multi: { height: 110, paddingTop: 12, textAlignVertical: 'top' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tile: { width: 56, height: 56, borderRadius: 14, backgroundColor: C.surface2, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: 'transparent' },
  tileOn: { borderColor: C.text },
  swatchRing: { width: 40, height: 40, borderRadius: 20, borderWidth: 2, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center' },
  swatch: { width: 30, height: 30, borderRadius: 15 },
  seg: { flexDirection: 'row', backgroundColor: C.surface2, borderRadius: 12, padding: 3, gap: 3 },
  segItem: { flex: 1, height: 38, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  segOn: { backgroundColor: C.primary },
  segText: { color: C.text, fontWeight: '600' },
  voiceChip: { paddingHorizontal: 12, height: 36, borderRadius: 18, backgroundColor: C.surface2, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
  rowTitle: { color: C.text, fontSize: 15, fontWeight: '500' },
  rowSub: { color: C.muted, fontSize: 13, marginTop: 2 },
  state: { width: 9, height: 9, borderRadius: 5 },
  iconBtn: { width: 30, height: 30, borderRadius: 15, backgroundColor: C.surface3, alignItems: 'center', justifyContent: 'center' },
  empty: { color: C.muted, fontSize: 14, lineHeight: 20 },
  addRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8 },
  addText: { color: C.primary, fontSize: 15, fontWeight: '600' },
  btn: { flex: 1, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  btnGhost: { backgroundColor: C.surface3 },
  btnGhostText: { color: C.text, fontWeight: '600' },
  btnText: { color: '#fff', fontWeight: '700' },
  delete: { alignItems: 'center', paddingVertical: 15, borderRadius: 27, backgroundColor: C.dangerBg },
  deleteText: { color: C.danger, fontSize: 16, fontWeight: '600' },
});
