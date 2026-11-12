import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { Film, DURATION, SCENE_STARTS } from './Film';

// Preview: plays in real time (add ?t=30 to start at 30s). Render: ?render=1 exposes __setTime for frame capture.
const root = createRoot(document.getElementById('root')!);
const params = new URLSearchParams(location.search);

if (params.has('render')) {
  (window as any).__duration = DURATION;
  (window as any).__starts = SCENE_STARTS;
  (window as any).__soundtrack = async () => {
    const { buildSoundtrack, toWavBase64 } = await import('./sound');
    return toWavBase64(await buildSoundtrack());
  };
  (window as any).__setTime = (t: number) => {
    flushSync(() => root.render(<Film t={t} />));
    return true;
  };
  (window as any).__setTime(0);
} else {
  const start = performance.now() - Number(params.get('t') ?? 0) * 1000;
  const tick = () => {
    const t = ((performance.now() - start) / 1000) % DURATION;
    root.render(<Film t={t} />);
    requestAnimationFrame(tick);
  };
  tick();
}
