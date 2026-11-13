import type { CSSProperties } from 'react';
import {
  ArrowDown,
  ArrowUp,
  AudioLines,
  AudioWaveform,
  Check,
  ChevronDown,
  ChevronRight,
  CircleDot,
  Clock,
  Copy,
  Ellipsis,
  File,
  Hash,
  LayoutGrid,
  MessageCircle,
  Mic,
  Monitor,
  PanelLeft,
  Paperclip,
  PenLine,
  Plus,
  RefreshCw,
  Save,
  Search,
  Settings,
  Share,
  Square,
  Star,
  X,
  type LucideIcon,
} from 'lucide-react';

// UI icons from Lucide (ISC license, https://lucide.dev). Same names as before so call sites don't change.

export type IconName =
  | 'apps' | 'arrow_down' | 'chat_filled' | 'check' | 'chev_down' | 'chev_right' | 'clock' | 'close'
  | 'composer_plus' | 'copy' | 'edit' | 'file' | 'mic' | 'paperclip' | 'plus' | 'record' | 'save'
  | 'search' | 'share' | 'sidebar' | 'slack' | 'star' | 'voice_a' | 'voice_b'
  | 'arrow_up' | 'stop' | 'more' | 'monitor' | 'refresh' | 'settings';

/** Each icon, and whether it reads better filled (solid glyphs at small sizes). */
const ICONS: Record<IconName, { icon: LucideIcon; filled?: boolean; stroke?: number }> = {
  apps: { icon: LayoutGrid },
  arrow_down: { icon: ArrowDown },
  arrow_up: { icon: ArrowUp, stroke: 2.4 },
  chat_filled: { icon: MessageCircle, filled: true },
  check: { icon: Check, stroke: 2.4 },
  chev_down: { icon: ChevronDown },
  chev_right: { icon: ChevronRight },
  clock: { icon: Clock },
  close: { icon: X },
  composer_plus: { icon: Plus, stroke: 2.2 },
  copy: { icon: Copy },
  edit: { icon: PenLine },
  file: { icon: File },
  mic: { icon: Mic },
  monitor: { icon: Monitor },
  more: { icon: Ellipsis },
  paperclip: { icon: Paperclip },
  plus: { icon: Plus },
  record: { icon: CircleDot },
  refresh: { icon: RefreshCw },
  settings: { icon: Settings },
  save: { icon: Save },
  search: { icon: Search },
  share: { icon: Share },
  sidebar: { icon: PanelLeft },
  slack: { icon: Hash },
  star: { icon: Star, filled: true },
  stop: { icon: Square, filled: true },
  voice_a: { icon: AudioLines },
  voice_b: { icon: AudioWaveform },
};

interface Props { name: IconName; size?: number; opacity?: number; className?: string; style?: CSSProperties; color?: string }

export function Icon({ name, size = 16, opacity, className, style, color }: Props) {
  const def = ICONS[name] ?? ICONS.more;
  const Glyph = def.icon;
  return (
    <Glyph
      aria-hidden
      className={className}
      size={size}
      strokeWidth={def.stroke ?? 2}
      absoluteStrokeWidth={size <= 14}
      fill={def.filled ? 'currentColor' : 'none'}
      style={{ opacity, color, flexShrink: 0, ...style }}
    />
  );
}
