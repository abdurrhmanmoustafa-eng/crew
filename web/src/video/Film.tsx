import type { CSSProperties, ReactNode } from 'react';
import { BotAvatar } from '../avatar/BotAvatar';
import { palette } from '../lib/colors';

// Crew launch film, 1920x1080. Everything is a pure function of time `t` (seconds), so the
// renderer can capture any frame exactly. Story: a small brand launches "Halo", a desk lamp,
// with a crew of Bots. The meeting tiles are left empty on purpose for real recordings.

const FONT = '"Segoe UI Variable Display", "Segoe UI", Inter, system-ui, sans-serif';
const SERIF = 'Georgia, "Times New Roman", serif';
const INK = '#111114';
const MUTED = '#6B6B73';

// ---------- the crew ----------
type BotDef = { name: string; role: string; shape: string; color: string };
const QUINN: BotDef = { name: 'Quinn', role: 'Chief of Staff', shape: 'pod', color: 'violet' };
const NOVA: BotDef = { name: 'Nova', role: 'Research', shape: 'dome', color: 'blue' };
const PIXEL: BotDef = { name: 'Pixel', role: 'Design', shape: 'hex', color: 'cyan' };
const LEDGER: BotDef = { name: 'Ledger', role: 'Finance', shape: 'tv', color: 'orange' };
const ECHO: BotDef = { name: 'Echo', role: 'Support', shape: 'bean', color: 'red' };
const fill = (b: BotDef) => palette(b.color).fill;

// ---------- timing helpers ----------
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const prog = (t: number, a: number, b: number) => clamp((t - a) / (b - a));
const lerp = (a: number, b: number, x: number) => a + (b - a) * x;
const easeOut = (x: number) => 1 - Math.pow(1 - x, 3);
const easeInOut = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const back = (x: number) => {
  const c1 = 1.5;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
};
/** Scale/opacity pop-in starting at `a`. */
const pop = (t: number, a: number, d = 0.45) => {
  const x = prog(t, a, a + d);
  return { opacity: clamp(x * 3), transform: `scale(${x <= 0 ? 0.6 : lerp(0.6, 1, back(x))})` } as CSSProperties;
};
/** Fade + rise starting at `a`. */
const rise = (t: number, a: number, d = 0.5, dy = 24) => {
  const x = easeOut(prog(t, a, a + d));
  return { opacity: x, transform: `translateY(${(1 - x) * dy}px)` } as CSSProperties;
};
/** Typewriter: characters of `s` shown by time `t`, starting at `a`. */
const typed = (s: string, t: number, a: number, cps = 26) => s.slice(0, Math.max(0, Math.floor((t - a) * cps)));

// ---------- building blocks ----------
const Full = ({ bg = '#fff', children, style }: { bg?: string; children?: ReactNode; style?: CSSProperties }) => (
  <div style={{ position: 'absolute', inset: 0, background: bg, fontFamily: FONT, color: INK, overflow: 'hidden', ...style }}>{children}</div>
);

const Center = ({ children, style }: { children: ReactNode; style?: CSSProperties }) => (
  <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', ...style }}>{children}</div>
);

const Av = ({ b, size, mood }: { b: BotDef; size: number; mood?: 'idle' | 'working' | 'happy' }) => <BotAvatar shape={b.shape} color={b.color} size={size} mood={mood} />;

/** A Bot's pointer: an arrow in its color with its face tucked under it. */
function BotCursor({ b, x, y, size = 1, visible = 1 }: { b: BotDef; x: number; y: number; size?: number; visible?: number }) {
  return (
    <div style={{ position: 'absolute', left: x, top: y, opacity: visible, transform: `scale(${size})`, transformOrigin: '0 0', pointerEvents: 'none', filter: 'drop-shadow(0 6px 14px rgba(0,0,0,.18))' }}>
      <svg width="34" height="34" viewBox="0 0 24 24" style={{ position: 'absolute', left: 0, top: 0 }}>
        <path d="M3 2l17 8-7 2.4L10.6 20z" fill={fill(b)} stroke="#fff" strokeWidth="1.6" strokeLinejoin="round" />
      </svg>
      <div style={{ position: 'absolute', left: 18, top: 22 }}>
        <Av b={b} size={44} mood="working" />
      </div>
    </div>
  );
}

/** The person's mouse pointer (white arrow), with a press ring when clicking. */
function HandCursor({ x, y, press = 0 }: { x: number; y: number; press?: number }) {
  return (
    <div style={{ position: 'absolute', left: x, top: y, transform: `scale(${1 - press * 0.12})`, transformOrigin: '6px 4px', filter: 'drop-shadow(0 4px 10px rgba(0,0,0,.3))' }}>
      {press > 0 && <div style={{ position: 'absolute', left: -26, top: -28, width: 64, height: 64, borderRadius: 99, background: 'rgba(30,134,252,.18)', transform: `scale(${0.5 + press})`, opacity: 1 - press * 0.6 }} />}
      <svg width="46" height="46" viewBox="0 0 24 24">
        <path d="M4 2.5l15 9.2-6.6 1.4 3.7 7.1-2.9 1.4-3.6-7.1L4.9 19z" fill="#fff" stroke="#111" strokeWidth="1.3" strokeLinejoin="round" />
      </svg>
    </div>
  );
}

/** Crew's voice call bar: avatar, live waveform, and call controls. */
function VoiceBar({ b, t, talking, scale = 1.45, children }: { b: BotDef; t: number; talking: number; scale?: number; children?: ReactNode }) {
  const c = fill(b);
  const bars = Array.from({ length: 22 }, (_, i) => {
    const wave = Math.abs(Math.sin(t * 9 + i * 0.75)) * 0.6 + Math.abs(Math.sin(t * 5.3 + i * 1.9)) * 0.4;
    const envelope = Math.sin((i / 21) * Math.PI);
    return 5 + talking * wave * envelope * 46;
  });
  const btn = (icon: ReactNode, red = false) => (
    <div style={{ width: 64, height: 64, borderRadius: 99, background: red ? '#E5484D' : '#F1F1F3', display: 'grid', placeItems: 'center', color: red ? '#fff' : '#3A3A40' }}>{icon}</div>
  );
  return (
    <div style={{ transform: `scale(${scale})`, background: '#fff', borderRadius: 40, boxShadow: '0 30px 80px rgba(20,20,40,.14), 0 2px 8px rgba(20,20,40,.06)', padding: '22px 26px', minWidth: 760 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 22 }}>
        <Av b={b} size={64} mood={talking > 0.2 ? 'working' : 'idle'} />
        <div style={{ display: 'flex', alignItems: 'center', gap: 5, height: 60, flex: 1 }}>
          {bars.map((h, i) => (
            <div key={i} style={{ width: 6, height: h, borderRadius: 4, background: c, opacity: 0.9 }} />
          ))}
        </div>
        <div style={{ display: 'flex', gap: 14 }}>
          {btn(<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></svg>)}
          {btn(<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /></svg>)}
          {btn(<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="9" y="2" width="6" height="12" rx="3" /><path d="M5 10a7 7 0 0 0 14 0M12 19v3" /></svg>)}
          {btn(<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>, true)}
        </div>
      </div>
      {children}
    </div>
  );
}

const UserBubble = ({ text, color, style }: { text: string; color: string; style?: CSSProperties }) => (
  <div style={{ display: 'flex', justifyContent: 'flex-end', ...style }}>
    <div style={{ background: color, color: '#fff', padding: '16px 26px', borderRadius: 30, fontSize: 30 }}>{text}</div>
  </div>
);
const BotBubble = ({ text, style, size = 30 }: { text: ReactNode; style?: CSSProperties; size?: number }) => (
  <div style={{ display: 'flex', ...style }}>
    <div style={{ background: '#EEF0F4', color: INK, padding: `${size * 0.55}px ${size * 0.85}px`, borderRadius: size, fontSize: size, lineHeight: 1.35, maxWidth: 900 }}>{text}</div>
  </div>
);

/** Centered title card with a typewriter reveal. */
function Title({ t, text, a = 0.1, size = 78 }: { t: number; text: string; a?: number; size?: number }) {
  const shown = typed(text, t, a, 30);
  return (
    <Full>
      <Center>
        <div style={{ fontSize: size, fontWeight: 500, letterSpacing: -1 }}>
          {shown}
          <span style={{ opacity: shown.length < text.length ? 1 : 0, color: '#999' }}>|</span>
        </div>
      </Center>
    </Full>
  );
}

/** A message row in Crew's chat, light theme. */
function ChatMsg({ b, time, children, reactions, style, scale = 1 }: { b: BotDef; time: string; children: ReactNode; reactions?: ReactNode; style?: CSSProperties; scale?: number }) {
  return (
    <div style={{ display: 'flex', gap: 20 * scale, alignItems: 'flex-start', ...style }}>
      <Av b={b} size={64 * scale} />
      <div>
        <div style={{ fontSize: 24 * scale, fontWeight: 600, marginBottom: 10 * scale }}>
          {b.name} <span style={{ color: MUTED, fontWeight: 400, marginLeft: 8 }}>{b.role} · {time}</span>
        </div>
        <BotBubble text={children} size={32 * scale} />
        {reactions && <div style={{ display: 'flex', gap: 12, marginTop: 14 * scale }}>{reactions}</div>}
      </div>
    </div>
  );
}

const Reaction = ({ emoji, n, on, style }: { emoji: ReactNode; n: number; on?: boolean; style?: CSSProperties }) => (
  <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 18px', borderRadius: 99, fontSize: 26, background: on ? '#E8F1FF' : '#F1F1F3', border: `2px solid ${on ? '#1E86FC' : 'transparent'}`, color: on ? '#126FD4' : INK, ...style }}>
    <span>{emoji}</span>
    <span style={{ fontVariantNumeric: 'tabular-nums' }}>{n}</span>
  </div>
);

const Composer = ({ b }: { b: BotDef }) => (
  <div style={{ display: 'flex', alignItems: 'center', gap: 18, padding: '18px 24px', borderRadius: 30, background: '#F5F5F7', color: '#A0A0A8', fontSize: 28 }}>
    <div style={{ width: 52, height: 52, borderRadius: 99, background: '#E7E7EB', display: 'grid', placeItems: 'center', fontSize: 34, color: '#777' }}>+</div>
    <div style={{ flex: 1 }}>Message {b.name}</div>
    <div style={{ width: 52, height: 52, borderRadius: 99, background: palette(b.color).action, opacity: 0.35 }} />
  </div>
);

/** A simple illustrated desk lamp (the product in the story). */
function Lamp({ size = 400, glow = 1, tone = '#F2EEE6' }: { size?: number; glow?: number; tone?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 200 200">
      <defs>
        <radialGradient id="lampglow" cx="0.5" cy="0.2" r="0.8">
          <stop offset="0" stopColor="#FFD58A" stopOpacity={0.85 * glow} />
          <stop offset="1" stopColor="#FFD58A" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="118" cy="128" rx="80" ry="64" fill="url(#lampglow)" />
      <rect x="40" y="178" width="70" height="10" rx="5" fill={tone} stroke="#00000022" />
      <path d="M75 178 L95 110 L140 70" stroke={tone} strokeWidth="8" strokeLinecap="round" fill="none" />
      <circle cx="95" cy="110" r="7" fill="#E07A3F" />
      <path d="M125 52 l40 22 -14 26 -40 -22z" fill={tone} stroke="#00000022" />
      <circle cx="140" cy="70" r="6" fill="#E07A3F" />
      <ellipse cx="152" cy="92" rx="16" ry="5" transform="rotate(30 152 92)" fill="#FFE7B5" opacity={glow} />
    </svg>
  );
}

/** One ad layout for the Halo lamp. */
function AdCard({ bg, headline, w = 360, light = false }: { bg: string; headline: string; w?: number; light?: boolean }) {
  const h = w * 1.25;
  return (
    <div style={{ width: w, height: h, background: bg, borderRadius: 10, position: 'relative', overflow: 'hidden', boxShadow: '0 20px 50px rgba(0,0,0,.18)' }}>
      <div style={{ position: 'absolute', left: 0, right: 0, top: h * 0.14, display: 'flex', justifyContent: 'center' }}>
        <Lamp size={w * 0.85} tone={light ? '#2A2A2E' : '#F2EEE6'} />
      </div>
      <div style={{ position: 'absolute', top: 22, left: 26, fontFamily: SERIF, fontSize: w * 0.075, color: light ? INK : '#fff' }}>Halo</div>
      <div style={{ position: 'absolute', bottom: 26, left: 26, right: 26, fontFamily: SERIF, fontSize: w * 0.07, color: light ? INK : '#fff', lineHeight: 1.2 }}>{headline}</div>
    </div>
  );
}

/** Crew's app icon (same artwork as favicon.svg). */
function CrewMark({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" style={{ display: 'block' }}>
      <rect width="64" height="64" rx="14" fill="#141417" />
      <g transform="translate(6 5) scale(0.82)">
        <line x1="32" y1="17" x2="32" y2="7" stroke="#8F59F9" strokeWidth="3.4" strokeLinecap="round" />
        <circle cx="32" cy="6" r="4" fill="#8F59F9" />
        <rect x="8" y="16" width="48" height="44" rx="16" fill="#8F59F9" />
        <rect x="16" y="31" width="32" height="18" rx="9" fill="#0E0E12" opacity="0.9" />
        <rect x="23.5" y="35" width="5" height="10" rx="2.5" fill="#F4FFFB" />
        <rect x="35.5" y="35" width="5" height="10" rx="2.5" fill="#F4FFFB" />
      </g>
    </svg>
  );
}

// ---------- scenes ----------
type Scene = { at: number; len: number; draw: (t: number) => ReactNode };
const scenes: Scene[] = [];
const add = (len: number, draw: (t: number) => ReactNode) => {
  const at = scenes.length ? scenes[scenes.length - 1].at + scenes[scenes.length - 1].len : 0;
  scenes.push({ at, len, draw });
};

// 1. Morning notification
// A phone on the desk lights up; the notification drops in with a chime (see NOTIFY_AT).
export const NOTIFY_AT = 0.7;
add(3.4, (t) => {
  const drop = back(prog(t, NOTIFY_AT, NOTIFY_AT + 0.55));
  const lit = prog(t, NOTIFY_AT - 0.25, NOTIFY_AT);
  const push = easeInOut(prog(t, 0, 3.4));
  return (
    <Full bg="radial-gradient(circle at 50% 40%, #EEE9FF 0%, #D9D0FA 60%, #C4B6F4 100%)">
      <Center style={{ transform: `scale(${lerp(0.94, 1.12, push)}) translateY(${lerp(120, 170, push)}px)` }}>
        {/* phone body */}
        <div style={{ position: 'relative', width: 560, height: 1140, borderRadius: 86, background: '#16161A', padding: 18, boxSizing: 'border-box', boxShadow: '0 60px 120px rgba(50,30,110,.35), inset 0 0 0 3px #2C2C33' }}>
          <div style={{ position: 'relative', width: '100%', height: '100%', borderRadius: 70, overflow: 'hidden', background: 'linear-gradient(165deg, #B9A6FF 0%, #8F59F9 55%, #5B33C9 100%)' }}>
            <div style={{ position: 'absolute', inset: 0, background: '#000', opacity: 0.55 * (1 - lit) }} />
            <div style={{ position: 'absolute', top: 22, left: '50%', transform: 'translateX(-50%)', width: 150, height: 42, borderRadius: 30, background: '#000' }} />
            <div style={{ position: 'absolute', top: 120, left: 0, right: 0, textAlign: 'center', color: '#fff', opacity: 0.55 + 0.45 * lit }}>
              <div style={{ fontSize: 30, fontWeight: 500 }}>Thursday, November 12</div>
              <div style={{ fontSize: 150, fontWeight: 600, letterSpacing: -4, lineHeight: 1.05 }}>7:00</div>
            </div>
            {/* notification */}
            <div style={{ position: 'absolute', left: 22, right: 22, top: lerp(-200, 400, drop), opacity: clamp(drop * 2), display: 'flex', gap: 18, alignItems: 'center', background: 'rgba(255,255,255,.82)', borderRadius: 34, padding: '22px 22px', boxShadow: '0 20px 50px rgba(20,10,60,.3)' }}>
              <div style={{ width: 70, height: 70, borderRadius: 18, background: '#141417', display: 'grid', placeItems: 'center', flexShrink: 0 }}>
                <Av b={QUINN} size={58} />
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 22, fontWeight: 600, color: '#1D1A2E' }}>
                  <span>Quinn · Crew</span>
                  <span style={{ fontWeight: 400, color: '#5A5470' }}>now</span>
                </div>
                <div style={{ fontSize: 22, color: '#2E2A45', lineHeight: 1.3, marginTop: 4 }}>The Halo lamp launches in 10 days. I set up a launch plan and a room for the team.</div>
              </div>
            </div>
          </div>
        </div>
      </Center>
    </Full>
  );
});

// 2. Meet Crew
add(4.2, (t) => {
  const word = typed('Meet Crew', t, 0.15, 14);
  const ring = [
    { b: NOVA, x: 300, y: -150, a: 1.6 },
    { b: PIXEL, x: -330, y: -130, a: 1.75 },
    { b: LEDGER, x: 380, y: 120, a: 1.9 },
    { b: ECHO, x: -300, y: 150, a: 2.05 },
    { b: QUINN, x: 60, y: -230, a: 2.2 },
  ];
  return (
    <Full>
      <Center>
        <div style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 18, fontSize: 84, fontWeight: 600, letterSpacing: -2 }}>
          {word}
          <span style={{ ...pop(t, 1.25, 0.4), fontSize: 30, fontWeight: 700, background: INK, color: '#fff', borderRadius: 14, padding: '6px 14px', letterSpacing: 0 }}>1.0</span>
          {ring.map(({ b, x, y, a }) => {
            const bob = Math.sin((t - a) * 3 + x) * 6;
            return (
              <div key={b.name} style={{ position: 'absolute', left: '50%', top: '50%', marginLeft: x - 45, marginTop: y - 45 + bob, ...pop(t, a, 0.5) }}>
                <Av b={b} size={90} mood={t > a + 0.8 ? 'happy' : 'idle'} />
              </div>
            );
          })}
        </div>
      </Center>
    </Full>
  );
});

// 3. Voice call starts
add(2.4, (t) => (
  <Full>
    <Center>
      <div style={pop(t, 0.05, 0.5)}>
        <VoiceBar b={NOVA} t={t} talking={prog(t, 0.6, 1.2)} />
      </div>
    </Center>
  </Full>
));

// 4. Kinetic words from the request
add(1.7, (t) => {
  const x = easeInOut(prog(t, 0, 1.7));
  return (
    <Full bg="#EAF3FF">
      <div style={{ position: 'absolute', top: '50%', left: lerp(1700, -900, x), transform: 'translateY(-55%)', fontSize: 300, fontWeight: 600, color: '#1E86FC', whiteSpace: 'nowrap', letterSpacing: -8 }}>
        the standup at 10?
      </div>
    </Full>
  );
});

// 5. The ask and the answer
add(2.8, (t) => (
  <Full bg="#EAF3FF">
    <Center>
      <VoiceBar b={NOVA} t={t} talking={t < 1.2 ? 0.25 : 0.9 * (1 - prog(t, 2.2, 2.7))}>
        <UserBubble text="Hey Nova, can you hop on the standup at 10?" color={palette('blue').action} style={{ marginTop: 26, ...rise(t, 0.05, 0.4) }} />
        <BotBubble text="On my way." style={{ marginTop: 18, ...rise(t, 1.2, 0.4) }} />
      </VoiceBar>
    </Center>
  </Full>
));

// 6. Letting the Bot into the meeting
add(1.9, (t) => {
  const press = prog(t, 1.15, 1.35) * (1 - prog(t, 1.35, 1.6));
  return (
    <Full bg="#EAF3FF">
      <Center>
        <div style={{ ...pop(t, 0, 0.4), background: '#fff', borderRadius: 34, padding: '34px 40px', width: 820, boxShadow: '0 30px 80px rgba(20,20,40,.14)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 22 }}>
            <Av b={NOVA} size={72} />
            <div>
              <div style={{ fontSize: 24, color: MUTED }}>Someone wants to join · Daily standup</div>
              <div style={{ fontSize: 34, fontWeight: 600 }}>Nova (Research Bot)</div>
            </div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 18, marginTop: 28 }}>
            <div style={{ fontSize: 34, padding: '16px 34px', color: '#126FD4', fontWeight: 600 }}>Not now</div>
            <div style={{ fontSize: 34, padding: '16px 40px', borderRadius: 99, background: t > 1.3 ? '#126FD4' : '#DCEBFF', color: t > 1.3 ? '#fff' : '#126FD4', fontWeight: 600 }}>Let in</div>
          </div>
        </div>
      </Center>
      <HandCursor x={lerp(1500, 1260, easeOut(prog(t, 0.3, 1.1)))} y={lerp(900, 640, easeOut(prog(t, 0.3, 1.1)))} press={press} />
    </Full>
  );
});

// 7. The meeting (people tiles left empty for real recordings)
add(5.4, (t) => {
  const tile: CSSProperties = { borderRadius: 22, background: '#ECECEF', position: 'relative', overflow: 'hidden' };
  const talking = t > 2.2 && t < 4.6 ? 1 : 0;
  return (
    <Full>
      <div style={{ position: 'absolute', left: 150, top: 70, right: 150, bottom: 150, display: 'grid', gridTemplateColumns: '1fr 1fr', gridTemplateRows: '1fr 1fr', gap: 22 }}>
        <div style={tile} data-slot="person-1" />
        <div style={tile} data-slot="person-2" />
        <div style={tile} data-slot="person-3" />
        <div style={{ ...tile, background: '#E3EFFF', display: 'grid', placeItems: 'center', ...pop(t, 0.35, 0.5) }}>
          <div style={{ transform: `translateY(${Math.sin(t * 6) * 6 * talking}px)` }}>
            <Av b={NOVA} size={230} mood={talking ? 'working' : 'happy'} />
          </div>
          <div style={{ position: 'absolute', left: 22, bottom: 18, fontSize: 24, fontWeight: 600, color: '#126FD4' }}>Nova · Research Bot</div>
          {talking > 0 && <div style={{ position: 'absolute', inset: 0, borderRadius: 22, boxShadow: 'inset 0 0 0 5px #1E86FC' }} />}
        </div>
      </div>
      <div style={{ position: 'absolute', left: '50%', bottom: 50, transform: 'translateX(-50%)', display: 'flex', gap: 14, background: '#fff', padding: '12px 18px', borderRadius: 99, boxShadow: '0 10px 30px rgba(0,0,0,.08)' }}>
        {[0, 1, 2, 3, 4].map((i) => <div key={i} style={{ width: 54, height: 54, borderRadius: 99, background: '#F1F1F3' }} />)}
        <div style={{ width: 86, height: 54, borderRadius: 99, background: '#E5484D' }} />
      </div>
    </Full>
  );
});

// 8. Title
add(2.2, (t) => <Title t={t} text="Digs in and reports back" />);

// 9. Research starts in chat
add(3.0, (t) => {
  return (
    <Full>
      <div style={{ position: 'absolute', left: 180, right: 180, top: 250, zoom: 1.45 }}>
        <ChatMsg b={NOVA} time="10:02 AM" style={rise(t, 0.05)}>
          Pulling last quarter’s customer reviews now.
        </ChatMsg>
      </div>
      <div style={{ position: 'absolute', left: 180, right: 180, bottom: 70, zoom: 1.3 }}>
        <Composer b={NOVA} />
      </div>
    </Full>
  );
});

// 10. The chart, with Nova reading it
const CH = { W: 1500, H: 520, ox: 210, oy: 330 };
const warmLine = (u: number) => 0.3 + 0.55 * (1 - Math.pow(1 - u, 2));
const HOVER_AT = 1.8; // when Nova's cursor lands on the line
/** Nova's cursor on the chart (scene-local time). */
const chartCursor = (t: number) => {
  const hu = lerp(0.35, 0.72, easeInOut(prog(t, HOVER_AT, HOVER_AT + 1.6)));
  return { x: CH.ox + hu * CH.W - 6, y: CH.oy + CH.H - warmLine(hu) * CH.H + 8 };
};
add(4.6, (t) => {
  const draw = easeInOut(prog(t, 0.1, 1.6));
  const { W, H, ox, oy } = CH;
  const pts = (f: (u: number) => number) =>
    Array.from({ length: 41 }, (_, i) => i / 40)
      .filter((u) => u <= draw)
      .map((u) => `${ox + u * W},${oy + H - f(u) * H}`)
      .join(' ');
  const warm = warmLine;
  const setup = (u: number) => 0.52 - 0.12 * u;
  const price = (u: number) => 0.36 - 0.1 * u;
  const hover = easeInOut(prog(t, 1.8, 3.4));
  const hu = lerp(0.35, 0.72, hover);
  const hx = ox + hu * W;
  const hy = oy + H - warm(hu) * H;
  const reviews = Math.round(lerp(120, 214, hover));
  const pct = (v: number) => `${Math.round(v * 100)}%`;
  const tip = t > 1.9;
  return (
    <Full bg="#FAFBFD">
      <div style={{ position: 'absolute', left: ox, top: 120, fontSize: 56, fontWeight: 600 }}>What customers mention</div>
      <div style={{ position: 'absolute', left: ox, top: 210, display: 'flex', gap: 46, fontSize: 32, color: MUTED }}>
        <span><b style={{ display: 'inline-block', width: 36, height: 6, borderRadius: 3, background: '#1E86FC', verticalAlign: 'middle', marginRight: 12 }} />Warm light</span>
        <span><b style={{ display: 'inline-block', width: 36, height: 6, borderRadius: 3, background: '#A9A9B2', verticalAlign: 'middle', marginRight: 12 }} />Easy setup</span>
        <span><b style={{ display: 'inline-block', width: 36, height: 6, borderRadius: 3, background: '#D7D7DD', verticalAlign: 'middle', marginRight: 12 }} />Price</span>
      </div>
      <svg width="1920" height="1080" style={{ position: 'absolute', inset: 0 }}>
        {[0, 0.25, 0.5, 0.75, 1].map((g) => (
          <line key={g} x1={ox} x2={ox + W} y1={oy + H - g * H} y2={oy + H - g * H} stroke="#E8E8EE" strokeWidth="2" />
        ))}
        <polyline points={pts(price)} fill="none" stroke="#D7D7DD" strokeWidth="6" strokeLinecap="round" />
        <polyline points={pts(setup)} fill="none" stroke="#A9A9B2" strokeWidth="6" strokeLinecap="round" />
        <polyline points={pts(warm)} fill="none" stroke="#1E86FC" strokeWidth="8" strokeLinecap="round" />
        {tip && <circle cx={hx} cy={hy} r="13" fill="#fff" stroke="#1E86FC" strokeWidth="6" />}
      </svg>
      {tip && (
        <div style={{ position: 'absolute', left: hx + 40, top: hy - 250, ...pop(t, 1.9, 0.35), background: '#fff', borderRadius: 22, padding: '22px 28px', boxShadow: '0 20px 50px rgba(20,20,40,.12)', fontSize: 28, width: 330 }}>
          <div style={{ color: MUTED, marginBottom: 12, fontVariantNumeric: 'tabular-nums' }}>{reviews} reviews</div>
          {[
            ['Warm light', warm(hu), '#1E86FC'],
            ['Easy setup', setup(hu), '#A9A9B2'],
            ['Price', price(hu), '#D7D7DD'],
          ].map(([label, v, c]) => (
            <div key={label as string} style={{ display: 'flex', justifyContent: 'space-between', margin: '6px 0' }}>
              <span><b style={{ display: 'inline-block', width: 14, height: 14, borderRadius: 99, background: c as string, marginRight: 12 }} />{label as string}</span>
              <b style={{ fontVariantNumeric: 'tabular-nums' }}>{pct(v as number)}</b>
            </div>
          ))}
        </div>
      )}
      {t >= HOVER_AT && <BotCursor b={NOVA} x={hx - 6} y={hy + 8} />}
    </Full>
  );
});

// 11. Nova's finding and question
add(3.4, (t) => {
  const hearts = t > 0.9 ? (t > 1.3 ? 3 : 2) : 0;
  return (
    <Full>
      <div style={{ position: 'absolute', left: 150, right: 150, top: 110, display: 'flex', flexDirection: 'column', gap: 40, zoom: 1.4 }}>
        <ChatMsg
          b={NOVA}
          time="10:04 AM"
          style={rise(t, 0.05)}
          reactions={hearts ? (
            <>
              <Reaction emoji="❤️" n={hearts} style={pop(t, 0.9, 0.35)} />
              <Reaction emoji="💡" n={2} style={pop(t, 1.1, 0.35)} />
            </>
          ) : undefined}
        >
          Customers keep praising the warm light. It’s the #1 thing they mention.
        </ChatMsg>
        {t > 1.9 && (
          <ChatMsg b={NOVA} time="10:04 AM" style={rise(t, 1.9)}>
            Should I brief design?
          </ChatMsg>
        )}
      </div>
      <div style={{ position: 'absolute', left: 180, right: 180, bottom: 70, zoom: 1.3 }}>
        <Composer b={NOVA} />
      </div>
    </Full>
  );
});

// 12. Big zoom on the question, thumbs up
add(2.4, (t) => {
  const z = lerp(1, 1.08, prog(t, 0, 2.4));
  return (
    <Full>
      <div style={{ position: 'absolute', left: 120, top: 330, transform: `scale(${z})`, transformOrigin: '0 50%' }}>
        <ChatMsg b={NOVA} time="10:04 AM" scale={2.3}>
          Should I brief design?
        </ChatMsg>
      </div>
      {t > 0.9 && (
        <div style={{ position: 'absolute', left: 1240, top: 300, ...pop(t, 0.9, 0.45) }}>
          <Reaction emoji="👍" n={1} on style={{ fontSize: 54, padding: '14px 34px' }} />
        </div>
      )}
    </Full>
  );
});

// 13. Title
add(2.2, (t) => <Title t={t} text="Teams up with your other Bots" />);

// 14. Hand-off in a Crew room
add(4.0, (t) => (
  <Full>
    <div style={{ position: 'absolute', left: 200, right: 200, top: 110, fontSize: 40, color: MUTED, ...rise(t, 0) }}># halo-launch</div>
    <div style={{ position: 'absolute', left: 200, right: 200, top: 220, display: 'flex', flexDirection: 'column', gap: 46, zoom: 1.45 }}>
      <ChatMsg b={NOVA} time="10:12 AM" style={rise(t, 0.05)}>
        <span>
          <span style={{ color: '#126FD4' }}>@design</span> {typed('Let’s lead the ads with the warm-light feedback.', t, 0.3, 40)}
          {t > 1.6 && (
            <>
              {' '}cc <span style={{ color: palette('cyan').action }}>@Pixel</span>
            </>
          )}
        </span>
      </ChatMsg>
      {t > 2.2 && (
        <ChatMsg b={PIXEL} time="10:12 AM" style={rise(t, 2.2)} reactions={t > 3.0 ? <Reaction emoji="👍" n={1} on style={pop(t, 3.0, 0.35)} /> : undefined}>
          On it.
        </ChatMsg>
      )}
    </div>
  </Full>
));

// 15. Design tool header: people and Bots in the same file
add(2.2, (t) => {
  const face = (bg: string, label: string, i: number) => (
    <div key={label} style={{ width: 150, height: 150, borderRadius: 99, background: bg, border: '8px solid #fff', marginLeft: i ? -40 : 0, display: 'grid', placeItems: 'center', fontSize: 52, fontWeight: 600, color: '#fff', ...pop(t, 0.1 + i * 0.15, 0.4) }}>{label}</div>
  );
  return (
    <Full>
      <Center>
        <div style={{ display: 'flex', alignItems: 'center' }}>
          {face('#F2A65A', 'AM', 0)}
          {face('#5B6CFF', 'JS', 1)}
          <div style={{ marginLeft: -40, width: 166, height: 166, borderRadius: 99, background: '#fff', display: 'grid', placeItems: 'center', ...pop(t, 0.4, 0.4) }}>
            <div style={{ width: 150, height: 150, borderRadius: 99, background: '#E3FAF6', display: 'grid', placeItems: 'center' }}>
              <Av b={PIXEL} size={110} mood="happy" />
            </div>
          </div>
          <div style={{ marginLeft: 20, width: 120, height: 120, borderRadius: 99, background: '#F1F1F3', display: 'grid', placeItems: 'center', fontSize: 50, color: '#555', ...pop(t, 0.6, 0.4) }}>⌄</div>
        </div>
      </Center>
    </Full>
  );
});

// 16. Layers panel, Pixel picks the headline
add(2.8, (t) => {
  const sel = t > 1.2;
  const cy = lerp(780, 486, easeInOut(prog(t, 0.3, 1.2)));
  const row = (icon: string, label: string, y: number, on = false, indent = 0) => (
    <div style={{ position: 'absolute', left: 260, right: 260, top: y, height: 92, display: 'flex', alignItems: 'center', gap: 22, paddingLeft: 30 + indent, fontSize: 40, background: on ? '#D5F5EF' : 'transparent', borderRadius: 14 }}>
      <span style={{ color: MUTED, width: 40 }}>{icon}</span>
      {label}
    </div>
  );
  return (
    <Full>
      <div style={{ position: 'absolute', left: 290, top: 210, fontSize: 34, fontWeight: 600, color: MUTED }}>Layers</div>
      {row('#', 'Ad · 1080×1350', 300)}
      {row('T', 'Headline', 440, sel, 60)}
      {row('▣', 'halo_lamp_render_01', 580, false, 60)}
      <BotCursor b={PIXEL} x={1180} y={cy} size={1.3} />
    </Full>
  );
});

// 17. Pixel rewrites the headline on the canvas
add(4.0, (t) => {
  const before = 'Bright idea.';
  const after = 'Warm light for late nights.';
  const erasing = t > 0.8 && t < 1.4;
  const text = t < 0.8 ? before : erasing ? before.slice(0, Math.max(0, Math.round(before.length * (1 - prog(t, 0.8, 1.4))))) : typed(after, t, 1.45, 22);
  const dots = 'radial-gradient(circle, #DADAE0 1.6px, transparent 1.8px) 0 0 / 34px 34px';
  return (
    <Full bg="#fff" style={{ background: `${dots}, #fff` }}>
      <Center>
        <div style={{ position: 'relative', fontFamily: SERIF, fontSize: 96, padding: '10px 22px', outline: t < 3.4 ? '3px solid #13B7A2' : 'none' }}>
          {text || ' '}
          {t < 3.4 && (
            <>
              {[[-8, -8], [-8, 'calc(100% - 6px)'], ['calc(100% - 6px)', -8], ['calc(100% - 6px)', 'calc(100% - 6px)']].map(([l, tp], i) => (
                <span key={i} style={{ position: 'absolute', left: l, top: tp, width: 14, height: 14, background: '#fff', border: '3px solid #13B7A2' }} />
              ))}
            </>
          )}
          <div style={{ position: 'absolute', right: -60, top: 80 }}>
            <BotCursor b={PIXEL} x={0} y={0} size={1.2} />
          </div>
        </div>
      </Center>
      <div style={{ position: 'absolute', left: '50%', bottom: 60, transform: 'translateX(-50%)', display: 'flex', gap: 22, background: '#fff', padding: '14px 22px', borderRadius: 18, boxShadow: '0 8px 30px rgba(0,0,0,.08)', fontSize: 26, color: '#555' }}>
        <span style={{ background: '#13B7A2', color: '#fff', borderRadius: 8, padding: '2px 10px' }}>➤</span> # ▢ ✎ T ◯ ‹›
      </div>
    </Full>
  );
});

// 18. The finished ads
add(3.6, (t) => {
  const slide = easeInOut(prog(t, 0, 3.6));
  return (
    <Full bg="#F4F4F6">
      <div style={{ position: 'absolute', top: 210, left: lerp(260, 80, slide), display: 'flex', gap: 60 }}>
        <div style={rise(t, 0.0)}><AdCard bg="#2B2420" headline="Warm light for late nights." w={440} /></div>
        <div style={rise(t, 0.15)}><AdCard bg="#F3EDE3" headline="Warm light for late nights." w={440} light /></div>
        <div style={rise(t, 0.3)}><AdCard bg="#3B2F5C" headline="Warm light for late nights." w={440} /></div>
        <div style={rise(t, 0.45)}><AdCard bg="#D96B2B" headline="Warm light for late nights." w={440} /></div>
      </div>
      <BotCursor b={PIXEL} x={lerp(1100, 860, easeInOut(prog(t, 0.6, 2.4)))} y={lerp(700, 560, easeInOut(prog(t, 0.6, 2.4)))} size={1.2} />
    </Full>
  );
});

// 19. Title
add(2.2, (t) => <Title t={t} text="Looks out for your business" />);

// 20. Voice ask to Ledger
add(3.2, (t) => (
  <Full bg="#FFF1E8">
    <Center>
      <div style={pop(t, 0, 0.45)}>
        <VoiceBar b={LEDGER} t={t} talking={t < 1.4 ? 0.9 : 0.2}>
          {t > 1.5 && <UserBubble text="Can you send the pitch deck to our retail partner?" color={palette('orange').action} style={{ marginTop: 26, ...rise(t, 1.5, 0.4) }} />}
        </VoiceBar>
      </div>
    </Center>
  </Full>
));

// 21. Ledger checks the deck and finds slide 4
add(4.0, (t) => {
  const scroll = easeInOut(prog(t, 0, 1.3));
  const circle = prog(t, 1.8, 3.0);
  const ang = circle * Math.PI * 2;
  const bx = 1090 + Math.cos(ang) * 70 * (circle > 0 ? 1 : 0);
  const by = 380 + Math.sin(ang) * 40 * (circle > 0 ? 1 : 0);
  return (
    <Full bg="#FCD9C2">
      <div style={{ position: 'absolute', left: 300, right: 300, top: lerp(500, 120, scroll), background: '#fff', borderRadius: 8, height: 760, boxShadow: '0 20px 60px rgba(120,50,10,.15)', padding: '60px 80px', boxSizing: 'border-box' }}>
        <div style={{ position: 'absolute', left: -90, top: 30, color: '#E2621B', fontSize: 40, fontWeight: 700 }}>4.</div>
        <div style={{ fontFamily: SERIF, fontSize: 30, color: MUTED }}>Halo</div>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 20 }}>
          <div style={{ fontFamily: SERIF, fontSize: 70, lineHeight: 1.1 }}>Q3 plan:
            <br />$1.2M in sales.</div>
          <div style={{ display: 'flex', gap: 60, fontFamily: SERIF }}>
            {[['$89', 'Price'], ['64%', 'Margin'], ['14k', 'Pre-orders']].map(([v, l]) => (
              <div key={l} style={{ position: 'relative' }}>
                <div style={{ fontSize: 56 }}>{v}</div>
                <div style={{ fontSize: 24, color: MUTED }}>{l}</div>
                {l === 'Margin' && circle > 0 && (
                  <svg width="220" height="150" style={{ position: 'absolute', left: -50, top: -30 }} viewBox="0 0 220 150">
                    <ellipse cx="110" cy="70" rx="100" ry="62" fill="none" stroke="#E2621B" strokeWidth="5" strokeDasharray="520" strokeDashoffset={520 * (1 - easeOut(circle))} strokeLinecap="round" />
                  </svg>
                )}
              </div>
            ))}
          </div>
        </div>
        <svg width="1180" height="300" style={{ marginTop: 60 }} viewBox="0 0 1180 300">
          <defs>
            <linearGradient id="g1" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#F9A46B" stopOpacity="0.5" />
              <stop offset="1" stopColor="#F9A46B" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d="M0 270 C 300 250, 600 200, 1180 30 L1180 300 L0 300Z" fill="url(#g1)" />
          <path d="M0 270 C 300 250, 600 200, 1180 30" fill="none" stroke="#E2621B" strokeWidth="5" />
        </svg>
      </div>
      <BotCursor b={LEDGER} x={bx} y={by} visible={prog(t, 1.2, 1.5)} size={1.15} />
    </Full>
  );
});

// 22. Ledger flags it
add(6.2, (t) => (
  <Full bg="#FFF1E8">
    <Center>
      <VoiceBar b={LEDGER} t={t} talking={t > 0.3 && t < 5.9 ? 1 : 0.15}>
        <UserBubble text="Can you send the pitch deck to our retail partner?" color={palette('orange').action} style={{ marginTop: 26 }} />
        <BotBubble
          size={28}
          style={{ marginTop: 18, ...rise(t, 0.3, 0.4) }}
          text={
            <>
              Sure. Heads up, slide 4 shows our margins.
              <br />
              Want me to send it without that one?
            </>
          }
        />
      </VoiceBar>
    </Center>
  </Full>
));

// 23. The answer
add(1.7, (t) => (
  <Full bg="#FFF1E8">
    <Center>
      <div style={{ ...pop(t, 0.05, 0.45), background: palette('orange').action, color: '#fff', fontSize: 110, fontWeight: 500, padding: '40px 90px', borderRadius: 140, letterSpacing: -2 }}>good call, yes</div>
    </Center>
  </Full>
));

// 24. Launch day
add(2.6, (t) => (
  <Full>
    <Center>
      <div style={{ zoom: 1.6, transform: `scale(${lerp(1, 1.1, easeInOut(prog(t, 0.6, 2.6)))})` }}>
        <ChatMsg b={QUINN} time="9:00 AM" style={rise(t, 0.05)}>
          Halo is live 🚀 Ads are running and the store is open.
        </ChatMsg>
      </div>
    </Center>
  </Full>
));

// 25. Reactions pour in
add(4.6, (t) => {
  const grow = easeOut(prog(t, 0.2, 3.6));
  const n = (a: number, b: number) => Math.round(lerp(a, b, grow));
  const heartOn = t > 2.4;
  const press = prog(t, 2.25, 2.45) * (1 - prog(t, 2.45, 2.7));
  const heart = n(41, 49) + (heartOn ? 1 : 0);
  return (
    <Full bg="#F4F4F6">
      <div style={{ position: 'absolute', top: 90, left: lerp(120, -40, prog(t, 0, 4.6)), display: 'flex', gap: 50 }}>
        <AdCard bg="#2B2420" headline="Warm light for late nights." w={400} />
        <AdCard bg="#D96B2B" headline="Warm light for late nights." w={400} />
        <AdCard bg="#F3EDE3" headline="Warm light for late nights." w={400} light />
        <AdCard bg="#3B2F5C" headline="Warm light for late nights." w={400} />
      </div>
      <div style={{ position: 'absolute', left: 0, right: 0, bottom: 46, display: 'flex', justifyContent: 'center', gap: 18, zoom: 1.5 }}>
        <Reaction emoji="🚀" n={n(12, 24)} />
        <Reaction emoji="💡" n={n(9, 21)} />
        <Reaction emoji={<span style={{ display: 'inline-flex' }}><Av b={ECHO} size={34} mood="happy" /></span>} n={heart} on={heartOn} />
        <Reaction emoji="💯" n={n(15, 19)} />
        <Reaction emoji="🙌" n={n(11, 20)} />
      </div>
      {t > 2.5 && (
        <div style={{ position: 'absolute', left: 0, right: 0, bottom: 170, display: 'flex', justifyContent: 'center', zoom: 1.35, ...pop(t, 2.5, 0.35) }}>
          <div style={{ background: '#fff', borderRadius: 26, padding: '26px 34px', width: 620, textAlign: 'center', boxShadow: '0 20px 60px rgba(0,0,0,.16)' }}>
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 12 }}><Av b={ECHO} size={84} mood="happy" /></div>
            <div style={{ fontSize: 28, fontWeight: 600 }}>You, Quinn, Nova, Pixel, Ledger and {heart - 5} others</div>
            <div style={{ fontSize: 24, color: MUTED }}>reacted with :crew-cheer:</div>
          </div>
        </div>
      )}
      <HandCursor x={lerp(1300, 1010, easeOut(prog(t, 1.2, 2.2)))} y={lerp(1060, 985, easeOut(prog(t, 1.2, 2.2)))} press={press} />
    </Full>
  );
});

// 26. Big happy Bot
add(1.8, (t) => (
  <Full bg="#FFE9EC">
    <Center>
      <div style={{ ...pop(t, 0, 0.5), transform: `${pop(t, 0, 0.5).transform} rotate(${Math.sin(t * 5) * 6}deg)` }}>
        <Av b={ECHO} size={420} mood="happy" />
      </div>
    </Center>
  </Full>
));

// 27. Title
add(2.6, (t) => <Title t={t} text="Say hello to your new teammates" />);

// 28. The lineup
add(2.4, (t) => {
  const team = [NOVA, LEDGER, QUINN, PIXEL, ECHO];
  return (
    <Full>
      <Center>
        <div style={{ display: 'flex', gap: 46 }}>
          {team.map((b, i) => (
            <div key={b.name} style={{ ...pop(t, 0.05 + i * 0.12, 0.45) }}>
              <div style={{ transform: `translateY(${Math.sin(t * 5 + i) * 10}px)` }}>
                <Av b={b} size={130} mood={t > 1.2 ? 'happy' : 'idle'} />
              </div>
            </div>
          ))}
        </div>
      </Center>
    </Full>
  );
});

// 29. Logo
add(4.4, (t) => {
  const word = prog(t, 0.6, 1.1);
  return (
    <Full>
      <Center>
        <div style={{ display: 'flex', alignItems: 'center', gap: 34 }}>
          <div style={{ ...pop(t, 0.05, 0.5) }}>
            <CrewMark size={150} />
          </div>
          <div style={{ fontSize: 130, fontWeight: 600, letterSpacing: -4, opacity: word, transform: `translateX(${(1 - easeOut(word)) * -30}px)`, overflow: 'hidden', maxWidth: word * 420, whiteSpace: 'nowrap' }}>Crew</div>
        </div>
      </Center>
      <div style={{ position: 'absolute', left: 0, right: 0, bottom: 150, textAlign: 'center', fontSize: 36, color: MUTED, ...rise(t, 1.5, 0.6) }}>AI teammates you hand real work to.</div>
    </Full>
  );
});

export const DURATION = scenes[scenes.length - 1].at + scenes[scenes.length - 1].len;
/** Where the meeting scene sits, for swapping in the real recordings later. */
export const MEETING_AT = scenes[6].at;
/** Start time of every scene, in order (used for sound cues). */
export const SCENE_STARTS = scenes.map((s) => s.at);

// ---------- seamless motion ----------
// Every scene change is a camera move: the outgoing scene keeps animating while it moves away and the
// incoming scene starts animating as it moves in. Nothing ever freezes and jumps to a new frame.
type Move = 'push-left' | 'push-up' | 'zoom-in' | 'zoom-out' | 'morph';
export const TR = 0.75; // seconds each transition takes
/** How each scene hands over to the next one (index i = from scene i to scene i + 1). */
export const MOVES: Move[] = [
  'zoom-in', // notification -> Meet Crew
  'push-up', // Meet Crew -> voice bar
  'zoom-in', // voice bar -> kinetic words
  'push-left', // kinetic words keep sliding -> the ask
  'push-up', // the ask -> let in
  'zoom-in', // let in -> meeting
  'zoom-out', // meeting -> title
  'push-up', // title -> research chat
  'push-up', // chat -> chart
  'push-left', // chart -> finding
  'zoom-in', // finding -> question close-up
  'push-up', // close-up -> title
  'push-up', // title -> room
  'push-left', // room -> design file
  'push-up', // design file -> layers
  'zoom-in', // layers -> canvas
  'zoom-out', // canvas -> ads
  'push-left', // ads -> title
  'push-up', // title -> voice
  'push-up', // voice -> deck
  'zoom-out', // deck -> voice answer
  'zoom-in', // answer -> "good call"
  'push-up', // pill -> launch
  'push-up', // launch -> reactions
  'zoom-in', // reactions -> big Bot
  'zoom-out', // big Bot -> title
  'push-up', // title -> lineup
  'morph', // lineup -> logo
];

/** Slow, constant camera drift so a scene never sits still. */
const drift = (local: number, len: number) => `scale(${1 + 0.035 * clamp(local / len)})`;

function layer(node: ReactNode, transform: string, opacity = 1, blur = 0) {
  return (
    <div style={{ position: 'absolute', inset: 0, transform, opacity, filter: blur > 0.2 ? `blur(${blur.toFixed(2)}px)` : undefined, willChange: 'transform' }}>
      {node}
    </div>
  );
}

/** Nova's cursor as one continuous object from the chat down into the chart (screen space). */
function novaGlide(g: number): ReactNode {
  const chat = scenes[8];
  const chart = scenes[9];
  const a = chat.at + 1.2;
  const end = chart.at + HOVER_AT;
  if (g < a || g >= end) return null;
  // Where the chart scene will draw its own cursor at the hand-off, including its camera drift.
  const land = chartCursor(HOVER_AT);
  const z = 1 + 0.035 * clamp(HOVER_AT / (chart.len + TR));
  const C = { x: 960 + (land.x - 960) * z, y: 540 + (land.y - 540) * z };
  const A = { x: 1000, y: 560 };
  const B = { x: 880, y: 860 };
  let x: number;
  let y: number;
  if (g < chart.at) {
    const u = easeInOut(prog(g, a + 0.2, chart.at));
    x = lerp(A.x, B.x, u);
    y = lerp(A.y, B.y, u);
  } else {
    // Keep heading down while the chart rises, then curve onto the line.
    const u = easeInOut(prog(g, chart.at, end));
    const ctrl = { x: 840, y: 1010 };
    x = (1 - u) * (1 - u) * B.x + 2 * (1 - u) * u * ctrl.x + u * u * C.x;
    y = (1 - u) * (1 - u) * B.y + 2 * (1 - u) * u * ctrl.y + u * u * C.y;
  }
  return <BotCursor b={NOVA} x={x} y={y} visible={prog(g, a, a + 0.3)} />;
}

export function Film({ t }: { t: number }) {
  const i = Math.max(0, scenes.findIndex((x) => t >= x.at && t < x.at + x.len));
  const s = scenes[i] ?? scenes[scenes.length - 1];
  const local = t - s.at;
  const prev = scenes[i - 1];
  const inside = (sc: Scene, lt: number) => layer(sc.draw(lt), drift(lt, sc.len + TR));

  // Not in a transition: just this scene, drifting.
  if (!prev || local >= TR) return <div style={{ position: 'absolute', inset: 0, background: '#fff' }}>{inside(s, local)}{novaGlide(t)}</div>;

  // Transition from the previous scene (which keeps playing past its end) into this one.
  const e = easeInOut(local / TR);
  const blur = Math.sin(Math.PI * e) * 1.6; // a touch of motion blur at the fastest point
  const out = inside(prev, prev.len + local);
  const inn = inside(s, local);
  const move = MOVES[i - 1] ?? 'push-up';
  let a: ReactNode;
  let b: ReactNode;
  switch (move) {
    case 'push-left':
      a = layer(out, `translateX(${-e * 1920}px)`, 1, blur);
      b = layer(inn, `translateX(${(1 - e) * 1920}px)`, 1, blur);
      break;
    case 'push-up':
      a = layer(out, `translateY(${-e * 1080}px)`, 1, blur);
      b = layer(inn, `translateY(${(1 - e) * 1080}px)`, 1, blur);
      break;
    case 'zoom-in':
      a = layer(out, `scale(${1 + e * 1.4})`, 1 - e, blur);
      b = layer(inn, `scale(${0.82 + 0.18 * e})`, clamp(e * 1.6), blur * (1 - e));
      break;
    case 'zoom-out':
      a = layer(out, `scale(${1 - e * 0.25})`, 1 - e, blur);
      b = layer(inn, `scale(${1.25 - 0.25 * e})`, clamp(e * 1.6), blur * (1 - e));
      break;
    default: // morph
      a = layer(out, `scale(${1 - e * 0.08})`, 1 - e);
      b = layer(inn, `scale(${1.06 - 0.06 * e})`, e);
  }
  return (
    <div style={{ position: 'absolute', inset: 0, background: '#fff', overflow: 'hidden' }}>
      {move === 'zoom-out' || move === 'morph' ? (
        <>
          {b}
          {a}
        </>
      ) : (
        <>
          {a}
          {b}
        </>
      )}
      {novaGlide(t)}
    </div>
  );
}
