import { useState } from 'react';

/** Bundled logos (web/public/apps) used when an app has no logo from Composio. Trademarks of their owners. */
const LOCAL_LOGOS: Record<string, string> = {
  gmail: '/apps/gmail.png',
  googlecalendar: '/apps/gcal.png',
  googledocs: '/apps/gdocs.png',
  googledrive: '/apps/gdrive.png',
  googlesheets: '/apps/gsheets.png',
  slack: '/apps/slack.png',
  notion: '/apps/notion.png',
  linear: '/apps/linear.png',
  dropbox: '/apps/dropbox.png',
  canva: '/apps/canva.png',
  youtube: '/apps/youtube.png',
  jira: '/apps/atlassian.png',
  confluence: '/apps/atlassian.png',
  atlassian: '/apps/atlassian.png',
  plaid: '/apps/plaid.png',
};

const key = (s: string) => s.toLowerCase().replace(/[^a-z]/g, '');

export function localLogo(name: string, slug?: string): string | undefined {
  return LOCAL_LOGOS[key(slug ?? '')] ?? LOCAL_LOGOS[key(name)];
}

/** App logo tile (40px in Connect Apps) with a bundled-logo and first-letter fallback. */
export function ToolkitLogo({ name, logo, slug, size = 40, radius = 8 }: { name: string; logo?: string; slug?: string; size?: number; radius?: number }) {
  const [broken, setBroken] = useState(false);
  const letter = (name.trim()[0] ?? '?').toUpperCase();
  const src = !broken && logo ? logo : localLogo(name, slug);
  const isLocal = !!src && src.startsWith('/apps/');
  return (
    <span className={`toolkit-logo${isLocal ? ' toolkit-logo--full' : ''}`} style={{ width: size, height: size, borderRadius: radius }}>
      {src ? (
        <img
          src={src}
          alt=""
          width={isLocal ? size : size * 0.7}
          height={isLocal ? size : size * 0.7}
          loading="lazy"
          onError={() => setBroken(true)}
          draggable={false}
          style={isLocal ? { borderRadius: radius } : undefined}
        />
      ) : (
        <span className="toolkit-logo__letter" style={{ fontSize: size * 0.42 }}>{letter}</span>
      )}
    </span>
  );
}
