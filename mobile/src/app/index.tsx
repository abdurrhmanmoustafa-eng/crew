import { useMemo, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, TextInput, View } from 'react-native';
import { Redirect, router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { crew, useCrew } from '../data/store';
import type { Bot, Live } from '../data/types';
import { BotAvatar } from '../ui/BotAvatar';
import { Icon } from '../ui/Icon';
import { C, palette } from '../ui/theme';
import { shortTime } from '../ui/format';

/** Home: your Bots and group chats, newest activity first. */
export default function BotsScreen() {
  const insets = useSafeAreaInsets();
  const mode = useCrew((s) => s.mode);
  const bots = useCrew((s) => s.bots);
  const live = useCrew((s) => s.live);
  const online = useCrew((s) => s.online);
  const user = useCrew((s) => s.user);
  const [q, setQ] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const list = useMemo(() => {
    const f = q.trim().toLowerCase();
    return [...bots]
      .filter((b) => !f || b.name.toLowerCase().includes(f) || b.label.toLowerCase().includes(f))
      .sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary) || b.lastActivityAt - a.lastActivityAt);
  }, [bots, q]);

  if (mode === 'signedOut') return <Redirect href="/welcome" />;

  return (
    <View style={[s.screen, { paddingTop: insets.top + 8 }]}>
      <View style={s.header}>
        <Text style={s.title}>Bots</Text>
        <View style={s.headerActions}>
          <Pressable style={s.roundBtn} onPress={() => router.push('/apps')} accessibilityLabel="Connect apps" hitSlop={6}>
            <Icon name="apps" size={19} />
          </Pressable>
          <Pressable style={s.roundBtn} onPress={() => router.push('/new-group')} accessibilityLabel="New group chat" hitSlop={6}>
            <Icon name="users" size={19} />
          </Pressable>
          <Pressable style={s.roundBtn} onPress={() => router.push('/new-bot')} accessibilityLabel="New Bot" hitSlop={6}>
            <Icon name="plus" size={20} />
          </Pressable>
          <Pressable style={s.me} onPress={() => router.push('/account')} accessibilityLabel="Account" hitSlop={6}>
            <Text style={s.meText}>{(user.name || 'Y')[0].toUpperCase()}</Text>
          </Pressable>
        </View>
      </View>

      <View style={s.search}>
        <Icon name="search" size={18} color={C.faint} />
        <TextInput value={q} onChangeText={setQ} placeholder="Search Bots" placeholderTextColor={C.faint} style={s.searchInput} autoCorrect={false} />
      </View>

      {mode === 'server' && !online && (
        <View style={[s.banner, { backgroundColor: 'rgba(229,72,77,0.14)' }]}>
          <View style={[s.dot, { backgroundColor: C.danger }]} />
          <Text style={[s.bannerText, { color: '#FF9DA0' }]}>Can’t reach your computer. Is Crew running and are you on the same Wi-Fi?</Text>
        </View>
      )}
      {mode === 'demo' && (
        <Pressable style={s.banner} onPress={() => router.push({ pathname: '/incoming', params: { id: 'quinn' } })}>
          <View style={s.dot} />
          <Text style={s.bannerText}>Demo mode · tap to get a call from Quinn</Text>
        </Pressable>
      )}

      <FlatList
        data={list}
        keyExtractor={(b) => b.id}
        contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
        renderItem={({ item }) => <BotRow bot={item} live={live[item.id]} />}
        ItemSeparatorComponent={() => <View style={s.sep} />}
        refreshControl={<RefreshControl tintColor={C.muted} refreshing={refreshing} onRefresh={() => { setRefreshing(true); crew.refresh(); setTimeout(() => setRefreshing(false), 700); }} />}
        ListEmptyComponent={<Text style={s.empty}>{mode === 'server' && !online ? 'Waiting for your computer…' : 'No Bots yet. Tap + to create one.'}</Text>}
      />
    </View>
  );
}

function GroupFaces({ size }: { size: number }) {
  return (
    <View style={{ width: size, height: size }}>
      <View style={{ position: 'absolute', left: 0, top: 0 }}><BotAvatar shape="dome" color="blue" size={size * 0.62} /></View>
      <View style={{ position: 'absolute', right: 0, bottom: 0 }}><BotAvatar shape="pod" color="violet" size={size * 0.62} /></View>
    </View>
  );
}

function BotRow({ bot, live }: { bot: Bot; live?: Live }) {
  const working = !!live?.isRunning;
  const waiting = !!live?.awaiting;
  return (
    <Pressable style={({ pressed }) => [s.row, pressed && { backgroundColor: C.surface }]} onPress={() => router.push({ pathname: '/chat/[id]', params: { id: bot.id } })}>
      <View>
        {bot.kind === 'room' ? <GroupFaces size={54} /> : <BotAvatar shape={bot.avatarShape} color={bot.avatarColor} size={54} />}
        {bot.isPrimary && <View style={s.star}><Text style={s.starText}>★</Text></View>}
      </View>
      <View style={s.rowText}>
        <View style={s.rowTop}>
          <Text style={s.name} numberOfLines={1}>
            {bot.name} <Text style={s.label}>{bot.label}</Text>
          </Text>
          <Text style={s.time}>{shortTime(bot.lastActivityAt)}</Text>
        </View>
        <View style={s.rowTop}>
          {waiting ? (
            <Text style={[s.preview, { color: C.warn }]} numberOfLines={1}>Needs you · {live?.awaiting}</Text>
          ) : working ? (
            <Text style={[s.preview, { color: palette(bot.avatarColor).fill }]} numberOfLines={1}>{live?.activity ?? 'Working…'}</Text>
          ) : (
            <Text style={[s.preview, bot.unread > 0 && { color: C.text }]} numberOfLines={1}>{(bot.lastPreview ?? 'Say hi').replace(/\*\*/g, '')}</Text>
          )}
          {bot.unread > 0 && (
            <View style={[s.badge, { backgroundColor: palette(bot.avatarColor).action }]}>
              <Text style={s.badgeText}>{bot.unread}</Text>
            </View>
          )}
        </View>
      </View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingBottom: 12 },
  title: { color: C.text, fontSize: 32, fontWeight: '700', letterSpacing: -0.5 },
  headerActions: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  roundBtn: { width: 38, height: 38, borderRadius: 19, backgroundColor: C.surface2, alignItems: 'center', justifyContent: 'center' },
  me: { width: 38, height: 38, borderRadius: 19, backgroundColor: C.primary, alignItems: 'center', justifyContent: 'center' },
  meText: { color: '#fff', fontWeight: '700', fontSize: 16 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 20, paddingHorizontal: 14, height: 42, borderRadius: 14, backgroundColor: C.surface },
  searchInput: { flex: 1, color: C.text, fontSize: 16 },
  banner: { flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 20, marginTop: 12, marginBottom: 6, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 12, backgroundColor: 'rgba(143,89,249,0.14)' },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: C.primary },
  bannerText: { color: '#C9B3FF', fontSize: 14, fontWeight: '500', flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 20, paddingVertical: 12 },
  rowText: { flex: 1, gap: 4 },
  rowTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  name: { color: C.text, fontSize: 17, fontWeight: '600', flexShrink: 1 },
  label: { color: C.muted, fontSize: 15, fontWeight: '400' },
  time: { color: C.faint, fontSize: 13 },
  preview: { color: C.muted, fontSize: 15, flex: 1 },
  badge: { minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center' },
  badgeText: { color: '#fff', fontSize: 13, fontWeight: '700' },
  sep: { height: StyleSheet.hairlineWidth, backgroundColor: C.border, marginLeft: 88 },
  star: { position: 'absolute', right: -2, bottom: -2, width: 18, height: 18, borderRadius: 9, backgroundColor: C.warn, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: C.bg },
  starText: { color: '#fff', fontSize: 9, fontWeight: '800' },
  empty: { color: C.muted, textAlign: 'center', marginTop: 60, fontSize: 15 },
});
