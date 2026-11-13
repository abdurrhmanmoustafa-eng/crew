import { Fragment, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type ScrollViewInstance } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { haptic, textScale, usePrefs } from '../../data/prefs';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import * as WebBrowser from 'expo-web-browser';
import { File } from 'expo-file-system';
import { AudioModule, RecordingPresets, setAudioModeAsync, useAudioRecorder } from 'expo-audio';
import { crew, useCrew } from '../../data/store';
import type { Attachment, Bot, Row } from '../../data/types';
import { BotAvatar } from '../../ui/BotAvatar';
import { Icon } from '../../ui/Icon';
import { Markdown } from '../../ui/Markdown';
import { lift, palette, type Colors, useTheme } from '../../ui/theme';
import { BackButton, RoundButton } from '../../ui/kit';

const EMPTY: Row[] = [];
const MAX_BYTES = 8 * 1024 * 1024;

async function readBase64(uri: string): Promise<string> {
  if (Platform.OS === 'web') {
    const blob = await (await fetch(uri)).blob();
    return await new Promise((res, rej) => {
      const r = new FileReader();
      r.onload = () => res(String(r.result).replace(/^data:[^,]*,/, ''));
      r.onerror = () => rej(new Error('Couldn’t read the file'));
      r.readAsDataURL(blob);
    });
  }
  return new File(uri).base64();
}

export default function ChatScreen() {
  const { C, s: st } = useTheme(makeStyles);
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const bot = useCrew((s) => s.bots.find((b) => b.id === id));
  const rows = useCrew((s) => s.rows[id] ?? EMPTY);
  const live = useCrew((s) => s.live[id]);
  const mode = useCrew((s) => s.mode);
  const [text, setText] = useState('');
  const [files, setFiles] = useState<Attachment[]>([]);
  const [menu, setMenu] = useState(false);
  const [sending, setSending] = useState(false);
  const [rec, setRec] = useState<'idle' | 'recording' | 'transcribing'>('idle');
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const scroll = useRef<ScrollViewInstance>(null);

  useEffect(() => {
    crew.setActive(id);
    return () => crew.setActive(null);
  }, [id]);
  useEffect(() => { if (bot?.unread) crew.markRead(bot.id); }, [bot?.unread, bot?.id]);

  if (!bot) return <View style={st.screen} />;
  const p = palette(bot.avatarColor);
  const isRoom = bot.kind === 'room';

  const send = async () => {
    if ((!text.trim() && !files.length) || sending) return;
    haptic.light();
    const t = text;
    const f = files;
    setText('');
    setFiles([]);
    setSending(true);
    try {
      await crew.send(bot.id, t, f);
    } catch (e) {
      Alert.alert('Not sent', (e as Error).message);
      setText(t);
      setFiles(f);
    } finally {
      setSending(false);
    }
  };

  const addPhoto = async () => {
    setMenu(false);
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], base64: true, quality: 0.7 });
    if (r.canceled || !r.assets?.length) return;
    const a = r.assets[0];
    const data = a.base64 ?? (await readBase64(a.uri));
    if (data.length * 0.75 > MAX_BYTES) return Alert.alert('Too large', 'Pick a photo under 8 MB.');
    setFiles((fs) => [...fs, { name: a.fileName ?? 'photo.jpg', mime: a.mimeType ?? 'image/jpeg', data, uri: a.uri }]);
  };

  const addFile = async () => {
    setMenu(false);
    const r = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true, multiple: false });
    if (r.canceled || !r.assets?.length) return;
    const a = r.assets[0];
    if ((a.size ?? 0) > MAX_BYTES) return Alert.alert('Too large', 'Pick a file under 8 MB.');
    const data = await readBase64(a.uri);
    setFiles((fs) => [...fs, { name: a.name, mime: a.mimeType ?? 'application/octet-stream', data, uri: a.uri }]);
  };

  /** Voice message: tap to record, tap again to stop; your words land in the message box. */
  const toggleRecording = async () => {
    if (Platform.OS === 'web') return Alert.alert('Voice messages', 'Voice messages work in the phone app.');
    if (rec === 'recording') {
      setRec('transcribing');
      try {
        await recorder.stop();
        const uri = recorder.uri;
        if (!uri) throw new Error('Nothing was recorded');
        const audio = await readBase64(uri);
        const words = await crew.transcribe(bot.id, audio, 'audio/mp4');
        if (words) setText((t) => (t ? `${t} ${words}` : words));
        else Alert.alert('Didn’t catch that', 'Try again a little closer to the mic.');
      } catch (e) {
        Alert.alert('Voice message', (e as Error).message);
      } finally {
        setRec('idle');
      }
      return;
    }
    const perm = await AudioModule.requestRecordingPermissionsAsync();
    if (!perm.granted) return Alert.alert('Microphone', 'Allow microphone access in Settings to send voice messages.');
    await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: true });
    await recorder.prepareToRecordAsync();
    recorder.record();
    haptic.medium();
    setRec('recording');
  };

  const streaming = rows.some((r) => r.body.type === 'message' && r.body.streaming);

  return (
    <KeyboardAvoidingView style={st.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      {/* Header */}
      <View style={[st.header, { paddingTop: insets.top + 6 }]}>
        <BackButton />
        <View style={st.pillWrap}>
        <Pressable style={[st.namePill, lift]} onPress={() => router.push({ pathname: '/bot/[id]', params: { id: bot.id } })} accessibilityLabel={`${bot.name} details`}>
          {isRoom ? <Icon name="users" size={22} color={C.text} /> : <BotAvatar shape={bot.avatarShape} color={bot.avatarColor} size={30} />}
          <View style={{ flexShrink: 1 }}>
            <Text style={st.hName} numberOfLines={1}>{bot.name}</Text>
            {(live?.isRunning || live?.awaiting) && (
              <Text style={[st.hSub, live?.awaiting ? { color: C.warn } : { color: p.action }]} numberOfLines={1}>
                {live?.awaiting ? `Needs you · ${live.awaiting}` : live?.activity ?? 'Working…'}
              </Text>
            )}
          </View>
        </Pressable>
        </View>
        {live?.isRunning ? (
          <RoundButton icon="stop" label="Stop" onPress={() => void crew.stop(bot.id)} />
        ) : !isRoom ? (
          <View style={{ flexDirection: 'row', gap: 10 }}>
            {mode === 'server' && <RoundButton icon="monitor" label={`${bot.name}’s browser`} onPress={() => router.push({ pathname: '/browser/[id]', params: { id: bot.id } })} />}
            <RoundButton icon="phone" label={`Call ${bot.name}`} onPress={() => router.push({ pathname: '/call/[id]', params: { id: bot.id } })} />
          </View>
        ) : null}
      </View>

      {/* Transcript */}
      <ScrollView
        ref={scroll}
        style={{ flex: 1 }}
        contentContainerStyle={st.list}
        onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })}
        keyboardDismissMode="interactive"
      >
        {rows.length === 0 && (
          <View style={st.empty}>
            {isRoom ? <Icon name="users" size={56} color={C.muted} /> : <BotAvatar shape={bot.avatarShape} color={bot.avatarColor} size={72} mood="happy" />}
            <Text style={st.emptyText}>{isRoom ? 'Message the group' : `Say hi to ${bot.name}`}</Text>
          </View>
        )}
        {rows.map((r, i) => (
          <Fragment key={r.seq}>
            {(i === 0 || r.createdAt - rows[i - 1].createdAt > 3600_000) && <Text style={st.when}>{dayTime(r.createdAt)}</Text>}
            <RowView row={r} bot={bot} />
          </Fragment>
        ))}
        {live?.isRunning && !streaming && <Typing color={p.fill} />}
      </ScrollView>

      {/* Attachments waiting to send */}
      {files.length > 0 && (
        <ScrollView horizontal style={st.pending} contentContainerStyle={{ gap: 8, paddingHorizontal: 12 }}>
          {files.map((f, i) => (
            <View key={i} style={st.fileChip}>
              <Icon name={f.mime.startsWith('image/') ? 'image' : 'file'} size={16} color={C.muted} />
              <Text style={st.fileChipText} numberOfLines={1}>{f.name}</Text>
              <Pressable hitSlop={8} onPress={() => setFiles((fs) => fs.filter((_, j) => j !== i))}><Icon name="close" size={14} color={C.muted} /></Pressable>
            </View>
          ))}
        </ScrollView>
      )}

      {/* + menu */}
      {menu && (
        <View style={st.menu}>
          <Pressable style={st.menuItem} onPress={addPhoto}><Icon name="image" size={20} /><Text style={st.menuText}>Photo</Text></Pressable>
          <Pressable style={st.menuItem} onPress={addFile}><Icon name="file" size={20} /><Text style={st.menuText}>File</Text></Pressable>
        </View>
      )}

      {/* Composer */}
      <View style={[st.composer, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        <RoundButton icon={menu ? 'close' : 'plus'} label="Add a photo or file" size={48} onPress={() => setMenu((m) => !m)} />
        <View style={[st.inputPill, lift]}>
          {rec === 'idle' ? (
            <TextInput
              style={st.input}
              value={text}
              onChangeText={setText}
              placeholder={`Ask ${bot.name}`}
              placeholderTextColor={C.faint}
              multiline
              onFocus={() => setMenu(false)}
            />
          ) : (
            <View style={[st.input, st.recording]}>
              {rec === 'recording' ? <View style={st.recDot} /> : <ActivityIndicator size="small" color={C.muted} />}
              <Text style={st.recText}>{rec === 'recording' ? 'Listening… tap ■ when done' : 'Turning your voice into text…'}</Text>
            </View>
          )}
          {text.trim() || files.length ? (
            <Pressable style={[st.send, sending && { opacity: 0.5 }]} onPress={send} accessibilityLabel="Send">
              <Icon name="send" size={17} color={C.onPrimary} />
            </Pressable>
          ) : (
            <Pressable style={[st.mic, rec === 'recording' && { backgroundColor: C.danger }]} onPress={toggleRecording} disabled={rec === 'transcribing'} accessibilityLabel={rec === 'recording' ? 'Stop recording' : 'Voice message'}>
              <Icon name={rec === 'recording' ? 'stop' : 'mic'} size={18} color={rec === 'recording' ? '#fff' : C.muted} />
            </Pressable>
          )}
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

function RowView({ row, bot }: { row: Row; bot: Bot }) {
  const { C, s: st } = useTheme(makeStyles);
  const prefs = usePrefs();
  const k = textScale(prefs.textSize);
  const b = row.body;
  const p = palette(bot.avatarColor);
  const [busy, setBusy] = useState(false);
  const act = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    try { await fn(); } catch (e) { Alert.alert('Something went wrong', (e as Error).message); } finally { setBusy(false); }
  };

  if (b.type === 'message' && b.role === 'user')
    return (
      <View style={st.userWrap}>
        {b.from && <Text style={st.from}>{b.from.kind === 'voice' ? 'From a voice call' : `From ${b.from.name}`}</Text>}
        <View style={st.userBubble}>
          {b.attachments?.map((a, i) => (
            <View key={i} style={st.attach}><Icon name={a.mime.startsWith('image/') ? 'image' : 'file'} size={14} color={C.onPrimary} /><Text style={st.attachText} numberOfLines={1}>{a.name}</Text></View>
          ))}
          <Text style={[st.userText, { fontSize: 16 * k, lineHeight: 22 * k }]}>{b.text}</Text>
        </View>
      </View>
    );
  if (b.type === 'message')
    return (
      <View style={st.botWrap}>
        {b.from && <Text style={st.from}>{b.from.name}</Text>}
        <View style={st.botBubble}><Markdown text={b.text || ' '} size={16 * k} /></View>
      </View>
    );
  if (b.type === 'tool-call' && !prefs.showSteps) return null;
  if (b.type === 'tool-call')
    return (
      <View style={st.step}>
        <View style={[st.stepDot, { backgroundColor: b.status === 'running' ? p.fill : b.status === 'error' || b.status === 'denied' ? C.danger : C.faint }]} />
        <Text style={st.stepText} numberOfLines={2}>
          {b.label}
          {b.status === 'running' ? '…' : ''}
          {b.summary ? <Text style={{ color: C.faint }}> · {b.summary}</Text> : null}
        </Text>
      </View>
    );
  if (b.type === 'card' && b.card === 'approval') {
    const done = b.status !== 'pending';
    return (
      <View style={st.card}>
        <Text style={[st.cardKicker, done && { color: b.status === 'denied' || b.status === 'expired' ? C.faint : C.success }]}>
          {done ? ({ allowed: 'Approved', always: 'Always allowed', denied: 'Declined', expired: 'Expired' } as const)[b.status as 'allowed'] : 'Needs your OK'}
        </Text>
        <Text style={st.cardTitle}>{b.title}</Text>
        {!!b.detail && <Text style={st.cardDetail} numberOfLines={6}>{b.detail}</Text>}
        {!done && (
          <View style={st.cardBtns}>
            <Pressable style={[st.cardBtn, st.cardGhost]} disabled={busy} onPress={() => act(() => crew.decide(bot.id, row, 'deny'))}><Text style={st.cardGhostText}>Deny</Text></Pressable>
            <Pressable style={[st.cardBtn, st.cardGhost]} disabled={busy} onPress={() => act(() => crew.decide(bot.id, row, 'always'))}><Text style={st.cardGhostText}>Always</Text></Pressable>
            <Pressable
              style={[st.cardBtn, st.cardPrimary]}
              disabled={busy}
              onPress={() => { haptic.success(); void act(() => crew.decide(bot.id, row, 'allow')); }}
            >
              <Text style={st.cardPrimaryText}>Allow</Text>
            </Pressable>
          </View>
        )}
      </View>
    );
  }
  if (b.type === 'card' && b.card === 'question') {
    const done = b.status !== 'pending';
    return (
      <View style={st.card}>
        <Text style={st.cardKicker}>{done ? (b.status === 'answered' ? 'Answered' : 'Skipped') : 'Question'}</Text>
        <Text style={st.cardTitle}>{b.question}</Text>
        {done ? (
          b.answer ? <Text style={st.cardDetail}>You said: {b.answer}</Text> : null
        ) : (
          <View style={st.options}>
            {b.options.map((o) => (
              <Pressable key={o} style={st.option} disabled={busy} onPress={() => act(() => crew.answer(bot.id, row, o))}>
                <Text style={st.optionText}>{o}</Text>
              </Pressable>
            ))}
            <Pressable style={st.skip} onPress={() => act(() => crew.dismiss(bot.id, row))}><Text style={st.skipText}>Skip</Text></Pressable>
          </View>
        )}
      </View>
    );
  }
  if (b.type === 'card' && b.card === 'connect') {
    const done = b.status !== 'pending';
    return (
      <View style={st.card}>
        <Text style={st.cardKicker}>{done ? (b.status === 'connected' ? 'Connected' : 'Skipped') : 'Connect an app'}</Text>
        <Text style={st.cardTitle}>{b.toolkitName}</Text>
        {!!b.reason && <Text style={st.cardDetail}>{b.reason}</Text>}
        {!done && (
          <View style={st.cardBtns}>
            <Pressable style={[st.cardBtn, st.cardGhost]} onPress={() => act(() => crew.dismiss(bot.id, row))}><Text style={st.cardGhostText}>Not now</Text></Pressable>
            <Pressable
              style={[st.cardBtn, st.cardPrimary]}
              disabled={busy}
              onPress={() => act(async () => { const url = await crew.connectApp(b.toolkit); if (url) await WebBrowser.openBrowserAsync(url); crew.refresh(); })}
            >
              <Text style={st.cardPrimaryText}>Connect</Text>
            </Pressable>
          </View>
        )}
      </View>
    );
  }
  if (b.type === 'card' && b.card === 'draft') {
    const done = b.status !== 'pending';
    return (
      <View style={st.card}>
        <Text style={st.cardKicker}>{done ? (b.status === 'sent' ? 'Sent' : 'Discarded') : `Draft ${b.channel}`}</Text>
        <Text style={st.cardDetail}>To: {b.to}{b.subject ? ` · ${b.subject}` : ''}</Text>
        <View style={st.draft}><Text style={st.botText}>{b.text}</Text></View>
        {!done && (
          <View style={st.cardBtns}>
            <Pressable style={[st.cardBtn, st.cardGhost]} disabled={busy} onPress={() => act(() => crew.decide(bot.id, row, 'deny'))}><Text style={st.cardGhostText}>Discard</Text></Pressable>
            <Pressable style={[st.cardBtn, st.cardPrimary]} disabled={busy} onPress={() => act(() => crew.decide(bot.id, row, 'allow'))}><Text style={st.cardPrimaryText}>Send</Text></Pressable>
          </View>
        )}
      </View>
    );
  }
  if (b.type === 'event') return <Text style={st.event}>{b.text}</Text>;
  if (b.type === 'notice') return <Text style={[st.notice, b.tone === 'error' && { color: C.danger }, b.tone === 'warn' && { color: C.warn }]}>{b.text}</Text>;
  return null;
}

function Typing({ color }: { color: string }) {
  const { s: st } = useTheme(makeStyles);
  const [n, setN] = useState(0);
  useEffect(() => { const t = setInterval(() => setN((x) => (x + 1) % 3), 380); return () => clearInterval(t); }, []);
  return (
    <View style={st.botWrap}>
      <View style={[st.botBubble, { flexDirection: 'row', gap: 6, paddingVertical: 14 }]}>
        {[0, 1, 2].map((i) => <View key={i} style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color, opacity: i === n ? 1 : 0.35 }} />)}
      </View>
    </View>
  );
}

/** "Today 8:00 AM", "Yesterday 4:12 PM", "Mon 9:30 AM", "Nov 3 9:30 AM" */
function dayTime(ts: number): string {
  const d = new Date(ts);
  const time = d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  const today = new Date();
  const days = Math.floor((new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime() - new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()) / 86400_000);
  if (days === 0) return `Today ${time}`;
  if (days === 1) return `Yesterday ${time}`;
  if (days < 7) return `${d.toLocaleDateString(undefined, { weekday: 'short' })} ${time}`;
  return `${d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} ${time}`;
}

const makeStyles = (C: Colors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingBottom: 10, backgroundColor: C.bg },
  pillWrap: { flex: 1, minWidth: 0, alignItems: 'flex-start' },
  namePill: { flexDirection: 'row', alignItems: 'center', gap: 9, height: 44, paddingLeft: 7, paddingRight: 16, borderRadius: 22, backgroundColor: C.float, maxWidth: '100%' },
  hName: { color: C.text, fontSize: 16, fontWeight: '600' },
  hSub: { fontSize: 12, marginTop: -1 },
  list: { paddingHorizontal: 16, paddingTop: 6, gap: 8, paddingBottom: 20 },
  when: { color: C.faint, fontSize: 13, textAlign: 'center', marginTop: 10, marginBottom: 4 },
  empty: { alignItems: 'center', marginTop: 90, gap: 12 },
  emptyText: { color: C.muted, fontSize: 16 },
  from: { color: C.faint, fontSize: 12, marginBottom: 3, marginHorizontal: 8 },
  userWrap: { alignItems: 'flex-end' },
  userBubble: { maxWidth: '82%', borderRadius: 22, paddingHorizontal: 16, paddingVertical: 11, gap: 6, backgroundColor: C.primary },
  userText: { color: C.onPrimary, fontSize: 16, lineHeight: 22 },
  attach: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: C.dark ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.14)', borderRadius: 10, paddingHorizontal: 9, paddingVertical: 6 },
  attachText: { color: C.onPrimary, fontSize: 13, flexShrink: 1 },
  botWrap: { alignItems: 'flex-start' },
  botBubble: { maxWidth: '86%', borderRadius: 22, paddingHorizontal: 16, paddingVertical: 11, backgroundColor: C.surface },
  botText: { color: C.text, fontSize: 15, lineHeight: 21 },
  step: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 8 },
  stepDot: { width: 7, height: 7, borderRadius: 4 },
  stepText: { color: C.muted, fontSize: 14, flex: 1 },
  card: { backgroundColor: C.float, borderRadius: 22, padding: 16, borderWidth: 1, borderColor: C.border, gap: 4, boxShadow: '0px 2px 10px rgba(0,0,0,0.05)' },
  cardKicker: { color: C.warn, fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.6 },
  cardTitle: { color: C.text, fontSize: 17, fontWeight: '600' },
  cardDetail: { color: C.muted, fontSize: 14, lineHeight: 19 },
  cardBtns: { flexDirection: 'row', gap: 8, marginTop: 12 },
  cardBtn: { flex: 1, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  cardPrimary: { backgroundColor: C.primary },
  cardGhost: { backgroundColor: C.surface },
  cardGhostText: { color: C.text, fontSize: 15, fontWeight: '600' },
  cardPrimaryText: { color: C.onPrimary, fontSize: 15, fontWeight: '600' },
  options: { gap: 8, marginTop: 10 },
  option: { borderRadius: 22, paddingVertical: 12, paddingHorizontal: 16, backgroundColor: C.surface },
  optionText: { color: C.text, fontSize: 15, fontWeight: '600' },
  skip: { alignItems: 'center', paddingVertical: 6 },
  skipText: { color: C.faint, fontSize: 14 },
  draft: { backgroundColor: C.surface, borderRadius: 16, padding: 12, marginTop: 6 },
  event: { color: C.faint, fontSize: 13, textAlign: 'center', paddingHorizontal: 20 },
  notice: { color: C.muted, fontSize: 13, textAlign: 'center', paddingHorizontal: 20 },
  pending: { maxHeight: 46, flexGrow: 0, marginBottom: 6 },
  fileChip: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: C.surface, borderRadius: 18, paddingHorizontal: 12, height: 38, maxWidth: 230 },
  fileChipText: { color: C.text, fontSize: 13, flexShrink: 1 },
  menu: { flexDirection: 'row', gap: 10, paddingHorizontal: 16, paddingBottom: 10 },
  menuItem: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: C.surface, paddingHorizontal: 18, height: 46, borderRadius: 23 },
  menuText: { color: C.text, fontSize: 15, fontWeight: '600' },
  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: 10, paddingHorizontal: 14, paddingTop: 8, backgroundColor: C.bg },
  inputPill: { flex: 1, flexDirection: 'row', alignItems: 'flex-end', minHeight: 48, borderRadius: 24, backgroundColor: C.float, paddingLeft: 6, paddingRight: 5, paddingVertical: 4 },
  input: { flex: 1, minHeight: 40, maxHeight: 120, color: C.text, fontSize: 16, paddingHorizontal: 12, paddingTop: 10, paddingBottom: 10 },
  recording: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  recDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: C.danger },
  recText: { color: C.muted, fontSize: 15 },
  send: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: C.primary, marginBottom: 1 },
  mic: { width: 38, height: 38, borderRadius: 19, backgroundColor: C.surface, alignItems: 'center', justifyContent: 'center', marginBottom: 1 },
});
