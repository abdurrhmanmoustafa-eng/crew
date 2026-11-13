// Crew's mobile look: bright and clean. White screens, soft grey surfaces, black pill buttons,
// round floating buttons with a soft shadow, and colourful robot Bots.
export const C = {
  bg: '#FFFFFF',
  /** Bot reply bubbles, inputs, cards. */
  surface: '#F2F2F4',
  /** Pressed / secondary fills. */
  surface2: '#EAEAED',
  surface3: '#E1E1E5',
  border: '#ECECEF',
  text: '#0B0B0D',
  muted: '#6E6E76',
  faint: '#A3A3AB',
  /** Main actions: black pills. */
  primary: '#0B0B0D',
  onPrimary: '#FFFFFF',
  /** Accent for links and small highlights. */
  accent: '#8F59F9',
  danger: '#E5484D',
  success: '#12A15F',
  successBg: '#E6F6EE',
  warn: '#D97A06',
  warnBg: '#FFF4E5',
};

/** The soft shadow under floating round buttons and sheets. */
export const lift = { boxShadow: '0px 4px 16px rgba(0, 0, 0, 0.08)' } as const;
export const liftSmall = { boxShadow: '0px 2px 8px rgba(0, 0, 0, 0.07)' } as const;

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
