// Crew's dark look, matched to the desktop app.
export const C = {
  bg: '#111113',
  surface: '#1A1A1E',
  surface2: '#232328',
  surface3: '#2C2C33',
  border: '#2E2E35',
  text: '#F2F2F5',
  muted: '#9A9AA6',
  faint: '#6C6C78',
  primary: '#8F59F9',
  danger: '#E5484D',
  success: '#14C16F',
  warn: '#F59312',
};

export type AvatarColor = 'black' | 'brown' | 'red' | 'orange' | 'yellow' | 'green' | 'cyan' | 'blue' | 'violet' | 'magenta' | 'gray';
export type AvatarShape = 'pod' | 'dome' | 'pill' | 'hex' | 'bean' | 'tv';

/** Bot colors: body fill, the user's bubble color in that Bot's chat, and the accent for buttons. */
export const BOT_COLORS: Record<AvatarColor, { fill: string; bubble: string; action: string }> = {
  black: { fill: '#3A3A42', bubble: '#2E2E35', action: '#5A5A66' },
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

export const COLOR_ORDER: AvatarColor[] = ['violet', 'blue', 'cyan', 'green', 'yellow', 'orange', 'red', 'magenta', 'brown', 'gray', 'black'];
export const SHAPES: AvatarShape[] = ['pod', 'dome', 'pill', 'hex', 'bean', 'tv'];

export const palette = (c: string) => BOT_COLORS[(c as AvatarColor)] ?? BOT_COLORS.violet;
