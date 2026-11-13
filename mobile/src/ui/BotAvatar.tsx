import Svg, { Circle, Ellipse, G, Line, Path, Polygon, Rect } from 'react-native-svg';
import { palette, type AvatarShape } from './theme';

// Crew's robot Bots (same artwork as the desktop app): a colored body, a dark screen-face, an antenna.
const TOPS: Record<AvatarShape, number> = { pod: 16, dome: 18, pill: 22, hex: 14, bean: 19, tv: 18 };

function Body({ shape, fill }: { shape: AvatarShape; fill: string }) {
  switch (shape) {
    case 'dome':
      return <Path d="M8 42a24 24 0 0 1 48 0v10a8 8 0 0 1-8 8H16a8 8 0 0 1-8-8z" fill={fill} />;
    case 'pill':
      return <Rect x="4" y="22" width="56" height="36" rx="18" fill={fill} />;
    case 'hex':
      return <Polygon points="32,18 51,28.5 51,49.5 32,60 13,49.5 13,28.5" fill={fill} stroke={fill} strokeWidth={8} strokeLinejoin="round" />;
    case 'bean':
      return <Ellipse cx="32" cy="39" rx="25" ry="21" transform="rotate(-8 32 39)" fill={fill} />;
    case 'tv':
      return (
        <G fill={fill}>
          <Rect x="6" y="18" width="52" height="38" rx="11" />
          <Rect x="16" y="54" width="8" height="6" rx="3" />
          <Rect x="40" y="54" width="8" height="6" rx="3" />
        </G>
      );
    default:
      return <Rect x="8" y="16" width="48" height="44" rx="16" fill={fill} />;
  }
}

export function BotAvatar({ shape, color, size, mood = 'idle' }: { shape: string; color: string; size: number; mood?: 'idle' | 'happy' }) {
  const s = (Object.keys(TOPS) as AvatarShape[]).includes(shape as AvatarShape) ? (shape as AvatarShape) : 'pod';
  const fill = palette(color).fill;
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64">
      <Line x1="32" y1={TOPS[s] + 1} x2="32" y2="7" stroke={fill} strokeWidth={3} strokeLinecap="round" />
      <Circle cx="32" cy="6" r="3.6" fill={fill} />
      <Body shape={s} fill={fill} />
      <Rect x="16" y="31" width="32" height="18" rx="9" fill="#0E0E12" opacity={0.88} />
      {mood === 'happy' ? (
        <G fill="none" stroke="#F4FFFB" strokeWidth={2.6} strokeLinecap="round">
          <Path d="M23 42.5q3-4.5 6 0" />
          <Path d="M35 42.5q3-4.5 6 0" />
        </G>
      ) : (
        <G fill="#F4FFFB">
          <Rect x="23.5" y="35" width="5" height="10" rx="2.5" />
          <Rect x="35.5" y="35" width="5" height="10" rx="2.5" />
        </G>
      )}
    </Svg>
  );
}
