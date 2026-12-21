import { useEffect, useRef } from 'react';

/**
 * Lightweight interactive warm-cream & Swiggy-orange ambient background for the
 * Operations dashboard. Updates CSS custom properties directly inside rAF so
 * pointer movement never triggers React re-renders.
 */
export function InteractiveOpsBackground() {
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    let raf = 0;
    let targetX = 60;
    let targetY = 30;
    let curX = 60;
    let curY = 30;

    const tick = () => {
      curX += (targetX - curX) * 0.1;
      curY += (targetY - curY) * 0.1;
      el.style.setProperty('--ops-mx', `${curX.toFixed(2)}%`);
      el.style.setProperty('--ops-my', `${curY.toFixed(2)}%`);
      if (Math.abs(targetX - curX) > 0.05 || Math.abs(targetY - curY) > 0.05) {
        raf = requestAnimationFrame(tick);
      } else {
        raf = 0;
      }
    };

    const onMove = (e: PointerEvent) => {
      targetX = (e.clientX / Math.max(1, window.innerWidth)) * 100;
      targetY = (e.clientY / Math.max(1, window.innerHeight)) * 100;
      if (!raf) raf = requestAnimationFrame(tick);
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    return () => {
      window.removeEventListener('pointermove', onMove);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <div
      ref={hostRef}
      aria-hidden="true"
      className="ops-interactive-bg pointer-events-none fixed inset-0 z-0 overflow-hidden"
    >
      {/* Subtle warm dot matrix */}
      <div className="ops-dot-grid absolute inset-0" />
      {/* Drifting soft orange-cream blobs */}
      <div className="ops-blob-a absolute -top-28 -right-24 h-[440px] w-[440px] rounded-full" />
      <div className="ops-blob-b absolute -bottom-32 left-40 h-[420px] w-[420px] rounded-full" />
      {/* Cursor-following warm spotlight */}
      <div className="ops-spotlight absolute inset-0" />
    </div>
  );
}
