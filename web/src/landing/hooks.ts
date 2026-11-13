import { useEffect, useRef, useState } from 'react';

/** True once the element has scrolled into view (and while it stays there). */
export function useInView<T extends Element>(threshold = 0.3) {
  const ref = useRef<T>(null);
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') { setInView(true); return; }
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { threshold });
    io.observe(el);
    return () => io.disconnect();
  }, [threshold]);
  return [ref, inView] as const;
}

/** Steps 0..count-1 on a loop while `active`; `ms` is one delay or one per step. */
export function useStep(count: number, ms: number | number[], active: boolean) {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (!active) return;
    const d = Array.isArray(ms) ? ms[i] ?? 1500 : ms;
    const t = setTimeout(() => setI((n) => (n + 1) % count), d);
    return () => clearTimeout(t);
  }, [i, active, count, ms]);
  return i;
}
