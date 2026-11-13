import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type ScrollViewInstance } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { crew, useCrew } from '../../data/store';
import type { Bot, Row } from '../../data/types';
import { BotAvatar } from '../../ui/BotAvatar';
import { Icon } from '../../ui/Icon';
import { C, palette } from '../../ui/theme';
import { plain } from '../../ui/format';

const EMPTY: Row[] = [];

export default function ChatScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const bot = useCrew((s) => s.bots.find((b) => b.id === id));
  const rows = useCrew((s) => s.rows[id] ?? EMPTY);
  const live = useCrew((s) => s.live[id]);
  const [text, setText] = useState('');
  const scroll = useRef<ScrollViewInstance>(null);

  useEffect(() => { if (bot?.unread) crew.markRead(bot.id); }, [bot?.unread, bot?.id]);

  if (!bot) return <View style={st.screen} />;
  const p = palette(bot.avatarColor);

  const send = () => {
    if (!text.trim()) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    crew.send(bot.id, text);
    setText('');
  };

  return (
    <KeyboardAvoidingView style={st.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      {/* Header */}
      <View style={[st.header, { paddingTop: insets.top + 6 }]}>
        <Pressable onPress={() => router.back()} hitSlop={12} style={st.headerBtn} accessibilityLabel="Back">
          <Icon name="back" size={24} />
        </Pressable>
        <BotAvatar shape={bot.avatarShape} color={bot.avatarColor} size={38} />
        <View style={{ flex: 1 }}>
          <Text style={st.hName} numberOfLines={1}>{bot.name}</Text>
          <Text style={[st.hSub, live?.isRunning && { color: p.fill }]} numberOfLines={1}>
            {live?.isRunning ? live.activity ?? 'Working…' : bot.label}
          </Text>
        </View>
        <Pressable onPress={() => router.push({ pathname: '/call/[id]', params: { id: bot.id } })} hitSlop={10} style={[st.callBtn, { backgroundColor: p.action }]} accessibilityLabel={`Call ${bot.name}`}>
          <Icon name="phone" size={19} color="#fff" />
        </Pressable>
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
            <BotAvatar shape={bot.avatarShape} color={bot.avatarColor} size={72} mood="happy" />
            <Text style={st.emptyText}>Say hi to {bot.name}</Text>
          </View>
        )}
        {rows.map((r) => <RowView key={r.seq} row={r} bot={bot} />)}
        {live?.isRunning && !rows.some((r) => r.body.type === 'message' && r.body.streaming) && <Typing color={p.fill} />}
      </ScrollView>

      {/* Composer */}
      <View style={[st.composer, { paddingBottom: Math.max(insets.bottom, 10) }]}>
        <Pressable style={st.plus} hitSlop={8} accessibilityLabel="Add a file">
          <Icon name="plus" size={20} color={C.muted} />
        </Pressable>
        <TextInput
          style={st.input}
          value={text}
          onChangeText={setText}
          placeholder={`Message ${bot.name}`}
          placeholderTextColor={C.faint}
          multiline
          onSubmitEditing={send}
          blurOnSubmit={false}
          returnKeyType="send"
          submitBehavior="submit"
        />
        {text.trim() ? (
          <Pressable style={[st.send, { backgroundColor: p.action }]} onPress={send} accessibilityLabel="Send">
            <Icon name="send" size={18} color="#fff" />
          </Pressable>
        ) : (
          <Pressable style={st.mic} onPress={() => router.push({ pathname: '/call/[id]', params: { id: bot.id } })} accessibilityLabel="Talk">
            <Icon name="mic" size={20} color={C.text} />
          </Pressable>
        )}
      </View>
    </KeyboardAvoidingView>
  );
}

function RowView({ row, bot }: { row: Row; bot: Bot }) {
  const b = row.body;
  const p = palette(bot.avatarColor);
  if (b.type === 'message' && b.role === 'user')
    return (
      <View style={st.userWrap}>
        <View style={[st.userBubble, { backgroundColor: p.bubble }]}><Text style={st.userText}>{b.text}</Text></View>
      </View>
    );
  if (b.type === 'message')
    return (
      <View style={st.botWrap}>
        <View style={st.botBubble}><Text style={st.botText}>{plain(b.text) || ' '}</Text></View>
      </View>
    );
  if (b.type === 'tool-call')
    return (
      <View style={st.step}>
        <View style={[st.stepDot, { backgroundColor: b.status === 'running' ? p.fill : C.faint }]} />
        <Text style={st.stepText}>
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
        <Text style={st.cardKicker}>{done ? (b.status === 'allowed' ? 'Approved' : 'Declined') : 'Needs your OK'}</Text>
        <Text style={st.cardTitle}>{b.title}</Text>
        <Text style={st.cardDetail}>{b.detail}</Text>
        {!done && (
          <View style={st.cardBtns}>
            <Pressable style={[st.cardBtn, st.cardDeny]} onPress={() => crew.decide(bot.id, row.seq, 'denied')}><Text style={st.cardDenyText}>Deny</Text></Pressable>
            <Pressable
              style={[st.cardBtn, { backgroundColor: p.action }]}
              onPress={() => { void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}); crew.decide(bot.id, row.seq, 'allowed'); }}
            >
              <Text style={st.cardAllowText}>Allow</Text>
            </Pressable>
          </View>
        )}
      </View>
    );
  }
  if (b.type === 'notice') return <Text style={st.notice}>{b.text}</Text>;
  return null;
}

function Typing({ color }: { color: string }) {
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

const st = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingBottom: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.border, backgroundColor: C.bg },
  headerBtn: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center' },
  hName: { color: C.text, fontSize: 17, fontWeight: '600' },
  hSub: { color: C.muted, fontSize: 13 },
  callBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  list: { padding: 14, gap: 10, paddingBottom: 20 },
  empty: { alignItems: 'center', marginTop: 80, gap: 12 },
  emptyText: { color: C.muted, fontSize: 16 },
  userWrap: { alignItems: 'flex-end' },
  userBubble: { maxWidth: '82%', borderRadius: 20, borderBottomRightRadius: 6, paddingHorizontal: 14, paddingVertical: 10 },
  userText: { color: '#fff', fontSize: 16, lineHeight: 22 },
  botWrap: { alignItems: 'flex-start' },
  botBubble: { maxWidth: '86%', borderRadius: 20, borderBottomLeftRadius: 6, paddingHorizontal: 14, paddingVertical: 10, backgroundColor: C.surface2 },
  botText: { color: C.text, fontSize: 16, lineHeight: 22 },
  step: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 6 },
  stepDot: { width: 7, height: 7, borderRadius: 4 },
  stepText: { color: C.muted, fontSize: 14 },
  card: { backgroundColor: C.surface, borderRadius: 18, padding: 16, borderWidth: 1, borderColor: C.border, gap: 4 },
  cardKicker: { color: C.warn, fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.6 },
  cardTitle: { color: C.text, fontSize: 17, fontWeight: '600' },
  cardDetail: { color: C.muted, fontSize: 14 },
  cardBtns: { flexDirection: 'row', gap: 10, marginTop: 12 },
  cardBtn: { flex: 1, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  cardDeny: { backgroundColor: C.surface3 },
  cardDenyText: { color: C.text, fontSize: 16, fontWeight: '600' },
  cardAllowText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  notice: { color: C.muted, fontSize: 13, textAlign: 'center', paddingHorizontal: 20 },
  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, paddingHorizontal: 10, paddingTop: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.border, backgroundColor: C.bg },
  plus: { width: 40, height: 40, borderRadius: 20, backgroundColor: C.surface2, alignItems: 'center', justifyContent: 'center' },
  input: { flex: 1, minHeight: 40, maxHeight: 120, borderRadius: 20, backgroundColor: C.surface, color: C.text, fontSize: 16, paddingHorizontal: 14, paddingTop: 10, paddingBottom: 10 },
  send: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  mic: { width: 40, height: 40, borderRadius: 20, backgroundColor: C.surface2, alignItems: 'center', justifyContent: 'center' },
});
