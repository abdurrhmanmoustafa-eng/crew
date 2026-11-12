import type { AvatarColor, AvatarShape, Bot } from '@shared/types';
import { palette } from '../lib/colors';
import { Icon } from '../components/Icon';

// Crew bot characters: a colored body, a dark screen-face with glowing eyes, and an antenna.

export const PICKER_SHAPES: AvatarShape[] = ['pod', 'dome', 'pill', 'hex', 'bean', 'tv'];

export type Mood = 'idle' | 'working' | 'happy';

const BODIES: Record<AvatarShape, { el: React.ReactNode; top: number }> = {
  pod: { el: <rect x="8" y="16" width="48" height="44" rx="16" />, top: 16 },
  dome: { el: <path d="M8 42a24 24 0 0 1 48 0v10a8 8 0 0 1-8 8H16a8 8 0 0 1-8-8z" />, top: 18 },
  pill: { el: <rect x="4" y="22" width="56" height="36" rx="18" />, top: 22 },
  hex: { el: <polygon points="32,18 51,28.5 51,49.5 32,60 13,49.5 13,28.5" strokeWidth="8" strokeLinejoin="round" />, top: 14 },
  bean: { el: <ellipse cx="32" cy="39" rx="25" ry="21" transform="rotate(-8 32 39)" />, top: 19 },
  tv: {
    el: (
      <>
        <rect x="6" y="18" width="52" height="38" rx="11" />
        <rect x="16" y="54" width="8" height="6" rx="3" />
        <rect x="40" y="54" width="8" height="6" rx="3" />
      </>
    ),
    top: 18,
  },
};

const bodyFor = (shape: string) => BODIES[(PICKER_SHAPES as string[]).includes(shape) ? (shape as AvatarShape) : 'pod'];

interface Props {
  shape: AvatarShape | string;
  color: AvatarColor | string;
  size: number;
  star?: boolean;
  /** Selected-shape ring in pickers. */
  ring?: boolean;
  mood?: Mood;
  className?: string;
  title?: string;
}

export function BotAvatar({ shape, color, size, star, ring, mood = 'idle', className, title }: Props) {
  const body = bodyFor(shape);
  const fill = palette(color).fill;
  return (
    <span
      className={`bot-avatar crew-bot crew-bot--${mood} ${className ?? ''}`}
      style={{ width: size, height: size, borderRadius: ring ? '30%' : undefined, boxShadow: ring ? '0 0 0 2px var(--color-bg-primary, #fff), 0 0 0 4px #8a8a8a' : undefined }}
      title={title}
      role="img"
      aria-label={title}
    >
      <svg viewBox="0 0 64 64" width={size} height={size} aria-hidden style={{ display: 'block', overflow: 'visible' }}>
        <line x1="32" y1={body.top + 1} x2="32" y2="7" stroke={fill} strokeWidth="3" strokeLinecap="round" />
        <circle cx="32" cy="6" r="3.6" fill={fill} className="crew-bot__antenna" />
        <g fill={fill} stroke={fill}>{body.el}</g>
        <rect x="16" y="31" width="32" height="18" rx="9" fill="#0E0E12" opacity="0.88" />
        <g className="crew-bot__eyes">
          {mood === 'happy' ? (
            <g fill="none" stroke="#F4FFFB" strokeWidth="2.6" strokeLinecap="round">
              <path d="M23 42.5q3-4.5 6 0" />
              <path d="M35 42.5q3-4.5 6 0" />
            </g>
          ) : (
            <g fill="#F4FFFB" className="crew-bot__eye">
              <rect x="23.5" y="35" width="5" height="10" rx="2.5" />
              <rect x="35.5" y="35" width="5" height="10" rx="2.5" />
            </g>
          )}
        </g>
      </svg>
      {star && (
        <span className="bot-avatar__star" style={{ width: size * 0.2667, height: size * 0.2667 }}>
          <Icon name="star" size={size * 0.1333} color="#FFFFFF" />
        </span>
      )}
    </span>
  );
}

export function BotAvatarFor({
  bot,
  size,
  star,
  mood,
  className,
}: {
  bot: Pick<Bot, 'avatarShape' | 'avatarColor' | 'name'> & { isPrimary?: boolean };
  size: number;
  star?: boolean;
  mood?: Mood;
  className?: string;
}) {
  return <BotAvatar shape={bot.avatarShape} color={bot.avatarColor} size={size} star={star} mood={mood} className={className} title={bot.name} />;
}
