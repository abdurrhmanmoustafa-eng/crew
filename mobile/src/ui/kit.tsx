import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { router } from 'expo-router';
import { Icon, type IconName } from './Icon';
import { lift, type Colors, useTheme } from './theme';

// Shared building blocks (light and dark): round floating buttons, black/grey pills, sheet headers.

/** A round white button with a soft shadow (back, search, plus, …). */
export function RoundButton({ icon, onPress, label, size = 44, iconSize = 20, dark = false, style }: { icon: IconName; onPress: () => void; label: string; size?: number; iconSize?: number; dark?: boolean; style?: StyleProp<ViewStyle> }) {
  const { C, s } = useTheme(makeStyles);
  return (
    <Pressable
      onPress={onPress}
      accessibilityLabel={label}
      hitSlop={6}
      style={({ pressed }) => [s.round, lift, { width: size, height: size, borderRadius: size / 2, backgroundColor: dark ? C.primary : C.float }, pressed && { opacity: 0.7 }, style]}
    >
      <Icon name={icon} size={iconSize} color={dark ? C.onPrimary : C.text} />
    </Pressable>
  );
}

export const BackButton = ({ onPress }: { onPress?: () => void }) => <RoundButton icon="back" label="Back" onPress={onPress ?? (() => router.back())} />;

/** Full-width pill: black (primary) or soft grey (secondary). */
export function PillButton({ title, onPress, kind = 'primary', disabled, busy, style }: { title: string; onPress: () => void; kind?: 'primary' | 'secondary' | 'danger'; disabled?: boolean; busy?: boolean; style?: StyleProp<ViewStyle> }) {
  const { C, s } = useTheme(makeStyles);
  const bg = kind === 'primary' ? C.primary : kind === 'danger' ? C.dangerBg : C.surface;
  const fg = kind === 'primary' ? C.onPrimary : kind === 'danger' ? C.danger : C.text;
  return (
    <Pressable onPress={onPress} disabled={disabled || busy} style={({ pressed }) => [s.pill, { backgroundColor: bg }, (disabled || pressed) && { opacity: disabled ? 0.35 : 0.8 }, style]}>
      {busy ? <ActivityIndicator color={fg} /> : <Text style={[s.pillText, { color: fg }]}>{title}</Text>}
    </Pressable>
  );
}

/** Small status pill on the right of a row: "Added" (green) or "Add" (grey). */
export function SmallPill({ title, on, onPress, busy }: { title: string; on?: boolean; onPress?: () => void; busy?: boolean }) {
  const { C, s } = useTheme(makeStyles);
  return (
    <Pressable onPress={onPress} disabled={!onPress || busy} style={[s.small, { backgroundColor: on ? C.successBg : C.float, borderColor: on ? C.successBg : C.border }]}>
      {busy ? <ActivityIndicator size="small" color={C.muted} /> : (
        <>
          {on && <Icon name="check" size={13} color={C.success} strokeWidth={2.6} />}
          <Text style={[s.smallText, { color: on ? C.success : C.text }]}>{title}</Text>
        </>
      )}
    </Pressable>
  );
}

/** Header for screens shown as sheets: a round close/back button and a title. */
export function SheetHeader({ title, onClose, right, back }: { title: string; onClose?: () => void; right?: ReactNode; back?: boolean }) {
  const { s } = useTheme(makeStyles);
  return (
    <View style={s.sheetHeader}>
      <RoundButton icon={back ? 'back' : 'close'} label={back ? 'Back' : 'Close'} size={40} iconSize={18} onPress={onClose ?? (() => router.back())} />
      <Text style={s.sheetTitle} numberOfLines={1}>{title}</Text>
      <View style={{ minWidth: 40, alignItems: 'flex-end' }}>{right}</View>
    </View>
  );
}

/** Small grey section label ("Featured", "Connected", …) with an optional action on the right. */
export function SectionLabel({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  const { s } = useTheme(makeStyles);
  return (
    <View style={s.section}>
      <Text style={s.sectionText}>{title}</Text>
      {action && <Text style={s.sectionAction} onPress={onAction}>{action}</Text>}
    </View>
  );
}

const makeStyles = (C: Colors) => StyleSheet.create({
  round: { alignItems: 'center', justifyContent: 'center' },
  pill: { height: 54, borderRadius: 27, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  pillText: { fontSize: 17, fontWeight: '600' },
  small: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 13, height: 32, borderRadius: 16, borderWidth: 1, minWidth: 62, justifyContent: 'center' },
  smallText: { fontSize: 14, fontWeight: '600' },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, paddingVertical: 12 },
  sheetTitle: { flex: 1, color: C.text, fontSize: 18, fontWeight: '600' },
  section: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 4, marginTop: 18, marginBottom: 8 },
  sectionText: { color: C.muted, fontSize: 14 },
  sectionAction: { color: C.muted, fontSize: 14 },
});
