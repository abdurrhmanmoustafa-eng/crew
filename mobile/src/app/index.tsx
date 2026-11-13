import { useMemo, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, TextInput, View } from 'react-native';
import { Redirect, router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { crew, useCrew } from '../data/store';
import type { Bot, Live } from '../data/types';
import { BotAvatar } from '../ui/BotAvatar';
import { Icon, type IconName } from '../ui/Icon';
import { RoundButton } from '../ui/kit';
import { lift, palette, type Colors, useTheme } from '../ui/theme';
import { shortTime } from '../ui/format';

const open = (b: Bot) => router.push({ pathname: '/chat/[id]', params: { id: b.id } });

/** Home: your main Bots up top, everyone else below. */
export default function BotsScreen() {
  const { C, s } = useTheme(makeStyles);
  const insets = useSafeAreaInsets();
  const mode = useCrew((s) => s.mode);
  const bots = useCrew((s) => s.bots);
  const live = useCrew((s) => s.live);
  const online = useCrew((s) => s.online);
  const user = useCrew((s) => s.user);
  const [q, setQ] = useState('');
  const [searching, setSearching] = useState(false);
  const [menu, setMenu] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const { top, rest } = useMemo(() => {
    const f = q.trim().toLowerCase();
    const sorted = [...bots]
      .filter((b) => !f || b.name.toLowerCase().includes(f) || b.label.toLowerCase().includes(f))
      .sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary) || b.lastActivityAt - a.lastActivityAt);
    if (f) return { top: [] as Bot[], rest: sorted };
    const agents = sorted.filter((b) => b.kind !== 'room');
    const top = agents.slice(0, 3);
    return { top, rest: sorted.filter((b) => !top.includes(b)) };
  }, [bots, q]);

  if (mode === 'signedOut') return <Redirect href="/welcome" />;

  const go = (path: '/new-bot' | '/new-group' | '/apps') => { setMenu(false); router.push(path); };

  return (
    <View style={[s.screen, { paddingTop: insets.top + 6 }]}>
      <View style={s.header}>
        <View style={s.headerActions}>
          <Pressable style={[s.me, lift]} onPress={() => router.push('/account')} accessibilityLabel="Account">
            <Text style={s.meText}>{(user.name || 'Y').slice(0, 2).toUpperCase()}</Text>
          </Pressable>
          <RoundButton icon="settings" label="Settings" onPress={() => router.push('/settings')} />
        </View>
        <View style={s.headerActions}>
          <RoundButton icon={searching ? 'close' : 'search'} label="Search" onPress={() => { setSearching((x) => !x); setQ(''); }} />
          <RoundButton icon="plus" label="New" onPress={() => setMenu((m) => !m)} />
        </View>
      </View>

      {menu && (
        <View style={[s.menu, lift]}>
          <MenuItem icon="plus" label="New Bot" onPress={() => go('/new-bot')} />
          <MenuItem icon="users" label="New group chat" onPress={() => go('/new-group')} />
          <MenuItem icon="apps" label="Connect apps" onPress={() => go('/apps')} />
        </View>
      )}

      {searching && (
        <View style={s.search}>
          <Icon name="search" size={18} color={C.faint} />
          <TextInput autoFocus value={q} onChangeText={setQ} placeholder="Search Bots" placeholderTextColor={C.faint} style={s.searchInput} autoCorrect={false} />
        </View>
      )}

      {mode === 'server' && !online && (
        <View style={[s.banner, { backgroundColor: C.dangerBg }]}>
          <View style={[s.dot, { backgroundColor: C.danger }]} />
          <Text style={[s.bannerText, { color: C.danger }]}>Can’t reach your computer. Is Crew running and are you on the same Wi-Fi?</Text>
        </View>
      )}
      {mode === 'demo' && (
        <Pressable style={s.banner} onPress={() => router.push({ pathname: '/incoming', params: { id: 'quinn' } })}>
          <View style={s.dot} />
          <Text style={s.bannerText}>Demo mode · tap to get a call from Quinn</Text>
        </Pressable>
      )}

      <FlatList
        data={rest}
        keyExtractor={(b) => b.id}
        contentContainerStyle={{ paddingBottom: insets.bottom + 30 }}
        ListHeaderComponent={top.length ? (
          <View style={s.topRow}>
            {top.map((b) => (
              <Pressable key={b.id} style={s.topItem} onPress={() => open(b)}>
                <View>
                  <BotAvatar shape={b.avatarShape} color={b.avatarColor} size={92} mood={live[b.id]?.isRunning ? 'happy' : 'idle'} />
                  {b.isPrimary && <View style={s.star}><Text style={s.starText}>★</Text></View>}
                  {b.unread > 0 && <View style={s.unreadDot} />}
                </View>
                <Text style={s.topName} numberOfLines={1}>{b.label || b.name}</Text>
              </Pressable>
            ))}
          </View>
        ) : undefined}
        renderItem={({ item }) => <BotRow bot={item} live={live[item.id]} />}
        refreshControl={<RefreshControl tintColor={C.muted} refreshing={refreshing} onRefresh={() => { setRefreshing(true); crew.refresh(); setTimeout(() => setRefreshing(false), 700); }} />}
        ListEmptyComponent={!top.length ? <Text style={s.empty}>{mode === 'server' && !online ? 'Waiting for your computer…' : q ? `No Bots match “${q}”.` : 'No Bots yet. Tap + to create one.'}</Text> : undefined}
      />
    </View>
  );
}

function MenuItem({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  const { C, s } = useTheme(makeStyles);
  return (
    <Pressable style={({ pressed }) => [s.menuItem, pressed && { backgroundColor: C.surface }]} onPress={onPress}>
      <Icon name={icon} size={20} color={C.text} />
      <Text style={s.menuText}>{label}</Text>
    </Pressable>
  );
}

function GroupFaces({ size }: { size: number }) {
  return (
    <View style={{ width: size, height: size }}>
      <View style={{ position: 'absolute', left: 0, top: 0 }}><BotAvatar shape="dome" color="blue" size={size * 0.64} /></View>
      <View style={{ position: 'absolute', right: 0, bottom: 0 }}><BotAvatar shape="pod" color="violet" size={size * 0.64} /></View>
    </View>
  );
}

function BotRow({ bot, live }: { bot: Bot; live?: Live }) {
  const { C, s } = useTheme(makeStyles);
  const working = !!live?.isRunning;
  const waiting = !!live?.awaiting;
  return (
    <Pressable style={({ pressed }) => [s.row, pressed && { backgroundColor: C.surface }]} onPress={() => open(bot)}>
      {bot.kind === 'room' ? <GroupFaces size={50} /> : <BotAvatar shape={bot.avatarShape} color={bot.avatarColor} size={50} />}
      <View style={s.rowText}>
        <View style={s.rowTop}>
          <Text style={s.name} numberOfLines={1}>{bot.name}</Text>
          <Text style={s.time}>{shortTime(bot.lastActivityAt)}</Text>
        </View>
        <View style={s.rowTop}>
          <Text
            style={[s.preview, waiting ? { color: C.warn } : working ? { color: palette(bot.avatarColor).action } : bot.unread > 0 ? { color: C.text } : null]}
            numberOfLines={1}
          >
            {waiting ? `Needs you · ${live?.awaiting}` : working ? live?.activity ?? 'Working…' : (bot.lastPreview ?? bot.label ?? 'Say hi').replace(/\*\*/g, '')}
          </Text>
          {bot.unread > 0 && <View style={s.badge}><Text style={s.badgeText}>{bot.unread}</Text></View>}
        </View>
      </View>
    </Pressable>
  );
}

const makeStyles = (C: Colors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18, paddingBottom: 8 },
  headerActions: { flexDirection: 'row', gap: 10 },
  me: { width: 44, height: 44, borderRadius: 22, backgroundColor: C.float, alignItems: 'center', justifyContent: 'center' },
  meText: { color: C.muted, fontWeight: '600', fontSize: 15 },
  menu: { position: 'absolute', right: 18, top: 110, zIndex: 10, backgroundColor: C.float, borderRadius: 18, paddingVertical: 6, minWidth: 210 },
  menuItem: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 13 },
  menuText: { color: C.text, fontSize: 16, fontWeight: '500' },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 18, marginTop: 4, paddingHorizontal: 16, height: 46, borderRadius: 23, backgroundColor: C.surface },
  searchInput: { flex: 1, color: C.text, fontSize: 16 },
  banner: { flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 18, marginTop: 10, paddingHorizontal: 14, paddingVertical: 11, borderRadius: 16, backgroundColor: C.accentBg },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: C.accent },
  bannerText: { color: C.accentText, fontSize: 14, fontWeight: '500', flex: 1 },
  topRow: { flexDirection: 'row', justifyContent: 'space-around', paddingHorizontal: 8, paddingTop: 18, paddingBottom: 14 },
  topItem: { alignItems: 'center', width: '33%', gap: 8 },
  topName: { color: C.muted, fontSize: 15 },
  star: { position: 'absolute', right: 0, bottom: 2, width: 26, height: 26, borderRadius: 13, backgroundColor: '#F59312', alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: C.bg },
  starText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  unreadDot: { position: 'absolute', right: 6, top: 6, width: 14, height: 14, borderRadius: 7, backgroundColor: C.danger, borderWidth: 2, borderColor: C.bg },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 18, paddingVertical: 12 },
  rowText: { flex: 1, gap: 3 },
  rowTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  name: { color: C.text, fontSize: 17, fontWeight: '600', flexShrink: 1 },
  time: { color: C.muted, fontSize: 14 },
  preview: { color: C.muted, fontSize: 15, flex: 1 },
  badge: { minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: C.primary },
  badgeText: { color: C.onPrimary, fontSize: 12, fontWeight: '700' },
  empty: { color: C.muted, textAlign: 'center', marginTop: 60, fontSize: 15 },
});
