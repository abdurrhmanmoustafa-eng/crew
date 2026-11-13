import { useMemo, useSyncExternalStore } from 'react';
import { Platform, useColorScheme } from 'react-native';
import * as SecureStore from 'expo-secure-store';

// Crew's mobile look, in light and dark. Same layout; only the colours change.
// Light: white screens, soft greys, black pills. Dark: near-black screens, charcoal surfaces, white pills.

export type Colors = {
  bg: string;
  /** Bot reply bubbles, inputs, cards. */
  surface: string;
  /** Pressed / secondary fills. */
  surface2: string;
  surface3: string;
  border: string;
  text: string;
  muted: string;
  faint: string;
  /** Main actions (pills, your chat bubbles): black in light mode, white in dark mode. */
  primary: string;
  onPrimary: string;
  /** Floating round buttons and sheets. */
  float: string;
  /** Slightly tinted page behind sheets (Create New Bot, Apps). */
  sheet: string;
  accent: string;
  accentBg: string;
  accentText: string;
  danger: string;
  dangerBg: string;
  success: string;
  successBg: string;
  warn: string;
  warnBg: string;
  dark: boolean;
};

export const LIGHT: Colors = {
  bg: '#FFFFFF',
  surface: '#F2F2F4',
  surface2: '#EAEAED',
  surface3: '#E1E1E5',
  border: '#ECECEF',
  text: '#0B0B0D',
  muted: '#6E6E76',
  faint: '#A3A3AB',
  primary: '#0B0B0D',
  onPrimary: '#FFFFFF',
  float: '#FFFFFF',
  sheet: '#F6F6F7',
  accent: '#8F59F9',
  accentBg: '#F3EEFF',
  accentText: '#5B33C9',
  danger: '#E5484D',
  dangerBg: '#FDECEC',
  success: '#12A15F',
  successBg: '#E6F6EE',
  warn: '#D97A06',
  warnBg: '#FFF4E5',
  dark: false,
};

export const DARK: Colors = {
  bg: '#0E0E10',
  surface: '#1C1C1F',
  surface2: '#26262A',
  surface3: '#303035',
  border: '#232327',
  text: '#F3F3F5',
  muted: '#9B9BA5',
  faint: '#6A6A74',
  primary: '#F3F3F5',
  onPrimary: '#0B0B0D',
  float: '#1E1E22',
  sheet: '#121214',
  accent: '#A47BFA',
  accentBg: '#241B3A',
  accentText: '#C9B3FF',
  danger: '#F2555A',
  dangerBg: '#3A1A1C',
  success: '#2BC27A',
  successBg: '#15301F',
  warn: '#F2A33A',
  warnBg: '#36280F',
  dark: true,
};

/** Back-compat for code that still reads fixed colours (light). Prefer `useTheme`. */
export const C = LIGHT;

/** Soft shadow under floating round buttons and sheets. */
export const lift = { boxShadow: '0px 4px 16px rgba(0, 0, 0, 0.08)' } as const;
export const liftSmall = { boxShadow: '0px 2px 8px rgba(0, 0, 0, 0.07)' } as const;

// ---------- the chosen appearance: System, Light or Dark ----------

export type Appearance = 'system' | 'light' | 'dark';
const KEY = 'crew.appearance';

function readSaved(): Appearance {
  try {
    const v = Platform.OS === 'web' ? globalThis.localStorage?.getItem(KEY) : SecureStore.getItem(KEY);
    return v === 'light' || v === 'dark' ? v : 'system';
  } catch {
    return 'system';
  }
}

let appearance: Appearance = readSaved();
const listeners = new Set<() => void>();

export function setAppearance(a: Appearance) {
  appearance = a;
  listeners.forEach((l) => l());
  try {
    if (Platform.OS === 'web') globalThis.localStorage?.setItem(KEY, a);
    else SecureStore.setItem(KEY, a);
  } catch {
    /* the choice still applies until the app restarts */
  }
}

export function useAppearance(): Appearance {
  return useSyncExternalStore(
    (l) => { listeners.add(l); return () => listeners.delete(l); },
    () => appearance,
    () => appearance,
  );
}

/** The colours in use right now (follows the phone's setting when the choice is "System"). */
export function useColors(): Colors {
  const choice = useAppearance();
  const system = useColorScheme();
  return choice === 'dark' || (choice === 'system' && system === 'dark') ? DARK : LIGHT;
}

const cache = new WeakMap<(c: Colors) => any, Map<Colors, any>>();

/**
 * Colours plus a screen's styles built for them. Styles are created once per theme and reused.
 *   const makeStyles = (C: Colors) => StyleSheet.create({...});
 *   const { C, s } = useTheme(makeStyles);
 */
export function useTheme<T>(make: (c: Colors) => T): { C: Colors; s: T } {
  const C = useColors();
  const s = useMemo(() => {
    let byTheme = cache.get(make);
    if (!byTheme) cache.set(make, (byTheme = new Map()));
    if (!byTheme.has(C)) byTheme.set(C, make(C));
    return byTheme.get(C) as T;
  }, [C, make]);
  return { C, s };
}

export type AvatarColor = 'black' | 'brown' | 'red' | 'orange' | 'yellow' | 'green' | 'cyan' | 'blue' | 'violet' | 'magenta' | 'gray';
export type AvatarShape = 'pod' | 'dome' | 'pill' | 'hex' | 'bean' | 'tv';

/** Bot colors: body fill, and the accent for that Bot's buttons. */
export const BOT_COLORS: Record<AvatarColor, { fill: string; bubble: string; action: string }> = {
  black: { fill: '#17171A', bubble: '#0B0B0D', action: '#0B0B0D' },
  brown: { fill: '#A06B39', bubble: '#86592E', action: '#9D6937' },
  red: { fill: '#FB2B3E', bubble: '#C82532', action: '#E72E3B' },
  orange: { fill: '#FD690F', bubble: '#D2550A', action: '#EE620D' },
  yellow: { fill: '#F59312', bubble: '#C2730B', action: '#DA830E' },
  green: { fill: '#14C16F', bubble: '#0D9655', action: '#10AB61' },
  cyan: { fill: '#13B7A2', bubble: '#0D9381', action: '#10A693' },
  blue: { fill: '#1E86FC', bubble: '#126FD4', action: '#1680F3' },
  violet: { fill: '#8F59F9', bubble: '#7442D1', action: '#8351E4' },
  magenta: { fill: '#F93498', bubble: '#C82779', action: '#E52F8B' },
  gray: { fill: '#959595', bubble: '#6E6E6E', action: '#7A7A7A' },
};

export const COLOR_ORDER: AvatarColor[] = ['black', 'brown', 'red', 'orange', 'yellow', 'green', 'cyan', 'blue', 'violet', 'magenta', 'gray'];
export const SHAPES: AvatarShape[] = ['pod', 'dome', 'pill', 'hex', 'bean', 'tv'];

export const palette = (c: string) => BOT_COLORS[(c as AvatarColor)] ?? BOT_COLORS.violet;
