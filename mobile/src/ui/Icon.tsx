import Svg, { Circle, Path, Rect } from 'react-native-svg';

// Simple line icons drawn for Crew (24x24 grid).
export type IconName = 'plus' | 'search' | 'back' | 'phone' | 'phoneDown' | 'mic' | 'micOff' | 'send' | 'speaker' | 'settings' | 'check' | 'close' | 'sparkle' | 'globe' | 'clip' | 'users' | 'stop' | 'image' | 'file' | 'chevron' | 'trash' | 'play' | 'refresh' | 'apps' | 'monitor' | 'filter';

export function Icon({ name, size = 22, color = '#0B0B0D', strokeWidth = 2 }: { name: IconName; size?: number; color?: string; strokeWidth?: number }) {
  const p = { stroke: color, strokeWidth, fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {name === 'plus' && <Path d="M12 5v14M5 12h14" {...p} />}
      {name === 'search' && (
        <>
          <Circle cx="11" cy="11" r="6.5" {...p} />
          <Path d="M20 20l-4.2-4.2" {...p} />
        </>
      )}
      {name === 'back' && <Path d="M15 5l-7 7 7 7" {...p} />}
      {name === 'phone' && <Path d="M6.6 3.5h2.9l1.4 4.2-2 1.3a12 12 0 0 0 6.1 6.1l1.3-2 4.2 1.4v2.9a2 2 0 0 1-2.2 2A16.5 16.5 0 0 1 4.6 5.7a2 2 0 0 1 2-2.2z" {...p} />}
      {name === 'phoneDown' && <Path d="M3.2 13.6c4.9-4.4 12.7-4.4 17.6 0l-1.6 2.9-3.8-1.2v-2.4a9 9 0 0 0-6.8 0v2.4l-3.8 1.2z" fill={color} stroke={color} strokeWidth={1.2} strokeLinejoin="round" />}
      {name === 'mic' && (
        <>
          <Rect x="9" y="3" width="6" height="11" rx="3" {...p} />
          <Path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" {...p} />
        </>
      )}
      {name === 'micOff' && (
        <>
          <Path d="M15 10V6a3 3 0 0 0-5.6-1.5M9 9v2a3 3 0 0 0 4.6 2.5M5.5 11a6.5 6.5 0 0 0 10.4 5.2M18.5 11a6.4 6.4 0 0 1-.5 2.5M12 17.5V21" {...p} />
          <Path d="M4 4l16 16" {...p} />
        </>
      )}
      {name === 'send' && <Path d="M12 19V5M6 11l6-6 6 6" {...p} strokeWidth={strokeWidth + 0.4} />}
      {name === 'speaker' && <Path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4zM16 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11" {...p} />}
      {name === 'settings' && (
        // Gear outline from Lucide (ISC license, https://lucide.dev), same as the desktop app.
        <>
          <Path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" {...p} />
          <Circle cx="12" cy="12" r="3" {...p} />
        </>
      )}
      {name === 'check' && <Path d="M5 12.5l4.5 4.5L19 7.5" {...p} />}
      {name === 'close' && <Path d="M6 6l12 12M18 6L6 18" {...p} />}
      {name === 'sparkle' && <Path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z" {...p} />}
      {name === 'globe' && (
        <>
          <Circle cx="12" cy="12" r="8.5" {...p} />
          <Path d="M3.5 12h17M12 3.5c2.5 2.6 2.5 14.4 0 17M12 3.5c-2.5 2.6-2.5 14.4 0 17" {...p} />
        </>
      )}
      {name === 'clip' && <Path d="M20 11.5l-7.8 7.8a5 5 0 0 1-7.1-7.1L13 4.4a3.4 3.4 0 0 1 4.8 4.8l-7.7 7.7a1.7 1.7 0 0 1-2.4-2.4l7-7" {...p} />}
      {name === 'users' && (
        <>
          <Circle cx="9" cy="8.5" r="3.5" {...p} />
          <Path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 5.2a3.5 3.5 0 0 1 0 6.6M21.5 20a6.5 6.5 0 0 0-4-6" {...p} />
        </>
      )}
      {name === 'stop' && <Rect x="7" y="7" width="10" height="10" rx="2" fill={color} stroke={color} strokeWidth={1} />}
      {name === 'image' && (
        <>
          <Rect x="3.5" y="4.5" width="17" height="15" rx="3" {...p} />
          <Circle cx="9" cy="10" r="1.8" {...p} />
          <Path d="M20.5 16l-5-5-9 8.5" {...p} />
        </>
      )}
      {name === 'file' && <Path d="M13.5 3.5H7a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9zM13.5 3.5V9H19" {...p} />}
      {name === 'chevron' && <Path d="M9 5l7 7-7 7" {...p} />}
      {name === 'trash' && <Path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 12.5h9l1-12.5M10 11v5M14 11v5" {...p} />}
      {name === 'play' && <Path d="M8 5.5v13l10.5-6.5z" fill={color} stroke={color} strokeWidth={1} strokeLinejoin="round" />}
      {name === 'refresh' && <Path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3M19.5 4.5v4h-4" {...p} />}
      {name === 'monitor' && (
        <>
          <Rect x="3.5" y="4.5" width="17" height="11.5" rx="2" {...p} />
          <Path d="M12 16v4M8 20h8" {...p} />
        </>
      )}
      {name === 'filter' && <Path d="M4.5 7h15M7.5 12h9M10.5 17h3" {...p} />}
      {name === 'apps' && (
        <>
          <Rect x="4" y="4" width="6.5" height="6.5" rx="1.8" {...p} />
          <Rect x="13.5" y="4" width="6.5" height="6.5" rx="1.8" {...p} />
          <Rect x="4" y="13.5" width="6.5" height="6.5" rx="1.8" {...p} />
          <Rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.8" {...p} />
        </>
      )}
    </Svg>
  );
}
