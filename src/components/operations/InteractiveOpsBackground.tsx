import { useEffect, useRef } from 'react';

/**
 * Airy warm-cream canvas with sweeping Swiggy-inspired orange/peach wave ribbons
 * in the top-right corner and a lightweight interactive cursor spotlight.
 * Updates CSS vars directly inside rAF so pointer movement never triggers re-renders.
 */
export function InteractiveOpsBackground() {
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    let raf = 0;
    let targetX = 68;
    let targetY = 24;
    let curX = 68;
    let curY = 24;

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
      {/* Sweeping top-right cream -> peach -> Swiggy-orange curved ribbons */}
      <svg
        viewBox="0 0 1440 420"
        preserveAspectRatio="xMaxYMin slice"
        className="absolute top-0 right-0 h-[360px] w-full max-w-[1440px]"
      >
        <defs>
          <linearGradient id="cbWaveBack" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#FFE6D4" stopOpacity="0.65" />
            <stop offset="100%" stopColor="#FFBA8C" stopOpacity="0.45" />
          </linearGradient>
          <linearGradient id="cbWaveMid" x1="0.1" y1="0" x2="1" y2="0.85">
            <stop offset="0%" stopColor="#FFC095" stopOpacity="0.72" />
            <stop offset="100%" stopColor="#FF7B33" stopOpacity="0.92" />
          </linearGradient>
          <linearGradient id="cbWaveFront" x1="0.15" y1="0" x2="0.95" y2="0.9">
            <stop offset="0%" stopColor="#FF6B1A" stopOpacity="0.94" />
            <stop offset="100%" stopColor="#FF5200" stopOpacity="1" />
          </linearGradient>
        </defs>
        <path
          d="M660 0 H1440 V260 C1280 285 1130 225 990 190 C845 154 755 95 660 0 Z"
          fill="url(#cbWaveBack)"
        />
        <path
          d="M840 0 H1440 V225 C1290 250 1185 170 1055 150 C960 135 895 72 840 0 Z"
          fill="url(#cbWaveMid)"
        />
        <path
          d="M1040 0 H1440 V190 C1330 225 1235 160 1135 148 C1050 138 1030 62 1040 0 Z"
          fill="url(#cbWaveFront)"
        />
      </svg>

      {/* Subtle warm dot matrix */}
      <div className="ops-dot-grid absolute inset-0" />
      {/* Drifting soft ambient glow */}
      <div className="ops-blob-b absolute -bottom-32 left-44 h-[420px] w-[420px] rounded-full" />
      {/* Interactive cursor-following warm spotlight */}
      <div className="ops-spotlight absolute inset-0" />
    </div>
  );
}
