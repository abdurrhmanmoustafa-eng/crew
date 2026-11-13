/** "now", "5m", "3h", "Mon", "Nov 3" */
export function shortTime(ts: number): string {
  if (!ts) return '';
  const d = Date.now() - ts;
  if (d < 60_000) return 'now';
  if (d < 3600_000) return `${Math.floor(d / 60_000)}m`;
  if (d < 24 * 3600_000) return `${Math.floor(d / 3600_000)}h`;
  const date = new Date(ts);
  if (d < 6 * 24 * 3600_000) return date.toLocaleDateString(undefined, { weekday: 'short' });
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

/** Strip the bits of markdown the bubbles don't render. */
export const plain = (s: string) => s.replace(/\*\*(.+?)\*\*/g, '$1').replace(/`([^`]+)`/g, '$1');
