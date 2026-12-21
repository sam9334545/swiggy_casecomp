import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { X } from 'lucide-react';
import {
  BUBBLE_SIZE,
  computeLanding,
  QUICK_TOURS,
  resolveSceneForPath,
  ROBOT_SIZE,
  WHY_POINTS,
  type Box,
  type GuardianMode,
  type GuardianMood,
  type Landing,
  type Side,
} from '@/lib/guide';

const INK = '#02060C';
const ORANGE = '#FF5200';
const ORANGE_SOFT = '#FFF3EC';
const SESSION_KEY = 'cb_guardian_mode';
const SEEN_KEY = 'cb_guardian_seen';

function safeGet(store: Storage, k: string): string | null {
  try {
    return store.getItem(k);
  } catch {
    return null;
  }
}

function safeSet(store: Storage, k: string, v: string): void {
  try {
    store.setItem(k, v);
  } catch {
    // private mode fallback
  }
}

/**
 * CampusBite Guardian Robot SVG — inspired by ProofPay's hand-inked floating mascot,
 * recolored natively to match CampusBite's crisp #FF5200 orange + #02060C ink + #FFFFFF palette.
 * Pupils smoothly track the user's cursor!
 */
export function GuardianBot({
  mood = 'wave',
  aim = null,
  mirror = false,
  className = '',
  trackPointer = false,
}: {
  mood?: GuardianMood;
  aim?: number | null;
  mirror?: boolean;
  className?: string;
  trackPointer?: boolean;
}) {
  const pupilsRef = useRef<SVGGElement>(null);

  useEffect(() => {
    if (!trackPointer) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let raf = 0;
    const onMove = (e: PointerEvent) => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const dx = (e.clientX / window.innerWidth - 0.5) * 2;
        const dy = (e.clientY / window.innerHeight - 0.5) * 2;
        pupilsRef.current?.setAttribute(
          'transform',
          `translate(${(dx * 3.5).toFixed(1)} ${(dy * 2.5).toFixed(1)})`
        );
      });
    };
    window.addEventListener('pointermove', onMove);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', onMove);
    };
  }, [trackPointer]);

  const stroke = {
    stroke: INK,
    strokeWidth: 3.6,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  };

  const mouth =
    mood === 'cheer'
      ? 'M46 50c3 16 25 16 28 0z'
      : mood === 'point'
      ? 'M52 53c5 5 11 5 16 0'
      : 'M48 52c7 9 17 9 24 0';

  return (
    <svg viewBox="0 0 120 148" aria-hidden="true" className={`overflow-visible ${className}`}>
      <ellipse className="cb-bot-shadow" cx="60" cy="142" rx="28" ry="5" fill={INK} opacity="0.14" />
      <g className="cb-bot-hover" fill="none" {...stroke}>
        {/* Thruster flame in brand #FF5200 */}
        <path
          className="cb-bot-flame"
          d="M50 114c2 12 6 19 10 23c4-4 8-11 10-23z"
          fill={ORANGE}
          stroke="none"
          opacity="0.88"
        />

        <g transform={mirror ? 'translate(120 0) scale(-1 1)' : undefined}>
          {/* Waving / cheering arm */}
          <g className={mood === 'wave' || mood === 'cheer' ? 'cb-bot-wave' : undefined}>
            <path
              d={
                mood === 'wave' || mood === 'cheer'
                  ? 'M82 82c14-2 22-12 24-26'
                  : 'M82 82c12 4 18 14 18 24'
              }
            />
            <circle
              cx={mood === 'wave' || mood === 'cheer' ? 107 : 100}
              cy={mood === 'wave' || mood === 'cheer' ? 50 : 111}
              r="7.5"
              fill="#FFFFFF"
            />
          </g>

          {/* Pointing arm */}
          {aim === null ? (
            <g>
              <path d="M38 82c-12 4-18 14-18 24" />
              <circle cx="20" cy="111" r="7.5" fill="#FFFFFF" />
            </g>
          ) : (
            <g
              style={{
                transform: `rotate(${aim}deg)`,
                transformOrigin: '38px 82px',
                transition: 'transform 380ms ease-out',
              }}
            >
              <g className="cb-bot-jab">
                <path d="M38 82H13" />
                <path d="M14 73c-8 0-12 4-12 9s4 10 12 10c5 0 8-2 8-6v-9c0-3-3-4-8-4z" fill="#FFFFFF" />
                <path d="M6 79h-16c-5.5 0-5.5 8 0 8h16" fill="#FFFFFF" />
              </g>
            </g>
          )}
        </g>

        {/* Torso */}
        <path d="M38 74c-6 24-2 40 22 42c24-2 28-18 22-42c-4-10-40-10-44 0z" fill="#FFFFFF" />
        {/* Chest emblem: CampusBite orange ring + pin/clock check */}
        <circle cx="60" cy="94" r="12" fill={ORANGE_SOFT} stroke={ORANGE} strokeWidth={3.8} />
        <path d="M55 94.5l3.5 3.5 7-8" stroke={ORANGE} strokeWidth={3.6} />

        {/* Antenna beacon */}
        <path d="M60 14c-2-5 2-8 0-12" />
        <circle className="cb-bot-beacon" cx="60" cy="1" r="5" fill={ORANGE} />

        {/* Head */}
        <path d="M24 42c-2-22 14-30 36-30s38 8 36 30c-2 21-15 30-36 30S26 63 24 42z" fill="#FFFFFF" />
        {/* Orange ear pods */}
        <circle cx="24" cy="44" r="6" fill={ORANGE} />
        <circle cx="96" cy="44" r="6" fill={ORANGE} />

        {/* Eyes */}
        {mood === 'cheer' ? (
          <path d="M40 38c4-7 11-7 15 0M65 38c4-7 11-7 15 0" />
        ) : (
          <g className="cb-bot-eyes">
            <circle cx="48" cy="37" r="10" fill="#FFFFFF" />
            <circle cx="72" cy="37" r="10" fill="#FFFFFF" />
            <g ref={pupilsRef} style={{ transition: 'transform 120ms ease-out' }}>
              <circle cx="48" cy="37" r="4.5" fill={INK} stroke="none" />
              <circle cx="72" cy="37" r="4.5" fill={INK} stroke="none" />
              <circle cx="49.5" cy="35.3" r="1.5" fill="#FFFFFF" stroke="none" />
              <circle cx="73.5" cy="35.3" r="1.5" fill="#FFFFFF" stroke="none" />
            </g>
          </g>
        )}

        {/* Cheeks + smile */}
        <circle cx="37" cy="50" r="3.8" fill={ORANGE} opacity="0.22" stroke="none" />
        <circle cx="83" cy="50" r="3.8" fill={ORANGE} opacity="0.22" stroke="none" />
        <path d={mouth} fill={mood === 'cheer' ? INK : 'none'} />
      </g>
    </svg>
  );
}

function useTypedText(text: string): string {
  const [count, setCount] = useState(0);
  useEffect(() => {
    setCount(0);
    const instant = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (instant) {
      setCount(text.length);
      return;
    }
    const timer = window.setInterval(() => {
      setCount((c) => (c >= text.length ? text.length : c + 2));
    }, 24);
    return () => window.clearInterval(timer);
  }, [text]);
  return text.slice(0, count);
}

function SpotlightVeil({ ring }: { ring: Box }) {
  const pad = 8;
  const top = Math.max(0, ring.y - pad);
  const height = ring.h + pad * 2;
  const panels = [
    { left: 0, top: 0, right: 0, height: top },
    { left: 0, top: top + height, right: 0, bottom: 0 },
    { left: 0, top, width: Math.max(0, ring.x - pad), height },
    { left: ring.x + ring.w + pad, top, right: 0, height },
  ];
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-[95]">
      {panels.map((style, i) => (
        <div key={i} className="cb-guide-veil absolute" style={style} />
      ))}
    </div>
  );
}

const AIM_ANGLE: Record<Side, number> = { right: 0, left: 0, bottom: 90, top: -90 };

export function GuardianAgent() {
  const location = useLocation();
  const navigate = useNavigate();

  const [mode, setModeState] = useState<GuardianMode>(() => {
    const sess = safeGet(sessionStorage, SESSION_KEY);
    if (sess === 'ask' || sess === 'on' || sess === 'off') return sess;
    return safeGet(localStorage, SEEN_KEY) ? 'off' : 'ask';
  });
  const [showWhy, setShowWhy] = useState(false);
  const [showJumpMenu, setShowJumpMenu] = useState(false);
  const [place, setPlace] = useState<(Landing & { ring: Box | null; compact: boolean }) | null>(null);

  const setMode = (next: GuardianMode) => {
    safeSet(sessionStorage, SESSION_KEY, next);
    safeSet(localStorage, SEEN_KEY, '1');
    setModeState(next);
    setShowWhy(false);
    setShowJumpMenu(false);
  };

  const scene = useMemo(() => resolveSceneForPath(location.pathname), [location.pathname]);
  const typed = useTypedText(scene.text);

  // Locate active target element, apply animated highlight attribute, scroll smoothly, & position Guardian
  useEffect(() => {
    if (mode !== 'on') {
      document.querySelectorAll('[data-guide-active="true"]').forEach((n) => n.removeAttribute('data-guide-active'));
      return;
    }
    let lastTarget: HTMLElement | null = null;
    const find = () => {
      const view = { w: window.innerWidth, h: window.innerHeight };
      const compact = view.w < 640;
      const el = scene.targets
        .map((t) => document.querySelector<HTMLElement>(`[data-guide="${t}"]`))
        .find((node) => node && node.getClientRects().length > 0);

      if (lastTarget && lastTarget !== el) {
        lastTarget.removeAttribute('data-guide-active');
      }
      if (el) {
        el.setAttribute('data-guide-active', 'true');
        if (lastTarget !== el) {
          const rect0 = el.getBoundingClientRect();
          if (rect0.top < 80 || rect0.bottom > view.h - 80) {
            el.scrollIntoView({ block: 'center', behavior: 'smooth' });
          }
        }
      }
      lastTarget = el ?? null;

      if (!el) {
        setPlace({
          side: 'right',
          ring: null,
          compact,
          robot: { ...ROBOT_SIZE, x: 18, y: view.h - ROBOT_SIZE.h - 20 },
          bubble: {
            w: BUBBLE_SIZE.w,
            h: 220,
            x: 18,
            y: Math.max(12, view.h - ROBOT_SIZE.h - 240),
          },
        });
        return;
      }

      const r = el.getBoundingClientRect();
      const ring: Box = {
        x: Math.round(r.left),
        y: Math.round(r.top),
        w: Math.round(r.width),
        h: Math.round(r.height),
      };
      const spot = computeLanding(ring, view, scene.lines ? 235 : 190);
      setPlace({ ...spot, ring, compact });
    };

    find();
    const first = window.setTimeout(find, 120);
    const interval = window.setInterval(find, 220);
    window.addEventListener('resize', find);
    window.addEventListener('scroll', find, true);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(interval);
      window.removeEventListener('resize', find);
      window.removeEventListener('scroll', find, true);
      if (lastTarget) lastTarget.removeAttribute('data-guide-active');
    };
  }, [mode, scene]);

  // 1. DOCKED PILL (when dismissed / "I'll explore myself")
  if (mode === 'off') {
    return (
      <button
        type="button"
        onClick={() => setMode('on')}
        className="fixed bottom-16 left-4 z-[96] flex items-center gap-2 rounded-xl border-2 border-[#02060C] bg-white py-1 pr-3.5 pl-2 text-[13px] font-extrabold text-[#02060C] shadow-[4px_4px_0_0_#FF5200] transition hover:-translate-y-0.5 md:bottom-4"
      >
        <GuardianBot mood="wave" className="h-9 w-7" />
        <span>Ask the Guardian</span>
      </button>
    );
  }

  // 2. FIRST-VISIT WELCOME CURTAIN (exactly like ProofPay, in CampusBite #FF5200!)
  if (mode === 'ask') {
    return (
      <div
        role="dialog"
        aria-label="Guardian interactive guide"
        className="cb-guide-curtain fixed inset-0 z-[97] flex overflow-y-auto p-4"
      >
        <div className="m-auto flex w-full max-w-3xl flex-col items-center gap-3 sm:flex-row sm:items-end sm:gap-6">
          {!showWhy && (
            <div className="cb-guide-arrive shrink-0">
              <GuardianBot mood="wave" trackPointer className="h-44 w-36 sm:h-64 sm:w-52" />
            </div>
          )}

          <div className="cb-guide-speak cb-sketch-card relative w-full bg-white p-6 text-[#02060C]">
            <span aria-hidden="true" className="cb-sketch-tape" />

            <div className="flex items-center justify-between gap-3">
              <p className="font-mono text-[11px] font-bold tracking-[0.18em] text-[#FF5200] uppercase">
                Guardian
              </p>
              <button
                type="button"
                aria-label="Close guide"
                onClick={() => setMode('off')}
                className="grid h-8 w-8 place-items-center border-2 border-[#02060C] bg-white text-[#02060C] transition hover:bg-[#02060C] hover:text-white"
              >
                <X className="h-4 w-4" strokeWidth={2.5} />
              </button>
            </div>

            <h2 className="mt-3 font-display text-[24px] leading-snug font-extrabold tracking-tight text-[#02060C] sm:text-[26px]">
              {showWhy
                ? 'Why CampusBite × Swiggy?'
                : "Hi! I'm the Guardian. I'll be guiding you through CampusBite."}
            </h2>

            {showWhy && (
              <div className="mt-4 rounded-xl border-2 border-[#02060C] bg-[#FFF3EC] p-4">
                <ul className="space-y-2 text-[13px] font-medium text-[#02060C]">
                  {WHY_POINTS.map((pt) => (
                    <li key={pt} className="flex gap-2">
                      <span className="font-extrabold text-[#FF5200]">✓</span>
                      <span>{pt}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => setMode('on')}
                className="border-2 border-[#02060C] bg-[#FF5200] px-5 py-2.5 text-[13px] font-extrabold text-white shadow-[3px_3px_0_0_#02060C] transition hover:bg-[#E04800]"
              >
                Guide me →
              </button>
              <button
                type="button"
                onClick={() => setMode('off')}
                className="border-2 border-[#02060C] bg-white px-5 py-2.5 text-[13px] font-extrabold text-[#02060C] transition hover:bg-[#F2F2F3]"
              >
                I&apos;ll explore myself
              </button>
              <button
                type="button"
                onClick={() => setShowWhy((v) => !v)}
                className="text-[13px] font-bold text-[#02060C] underline underline-offset-4 hover:text-[#FF5200]"
              >
                {showWhy ? 'Back' : 'Why CampusBite?'}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // 3. ACTIVE INTERACTIVE SPOTLIGHT & FLOATING GUIDE
  if (!place) return null;
  const { robot, bubble, side, ring, compact } = place;
  const jumpKey = `${scene.id}:${side}:${ring ? 'spot' : 'dock'}`;

  return (
    <div data-guardian>
      {ring && (
        <>
          {!scene.stay && <SpotlightVeil key={`veil-${jumpKey}`} ring={ring} />}
          <div
            key={`ring-${jumpKey}`}
            aria-hidden="true"
            className="cb-guide-ring pointer-events-none fixed z-[95]"
            style={{
              left: ring.x - 8,
              top: ring.y - 8,
              width: ring.w + 16,
              height: ring.h + 16,
            }}
          >
            <span
              className={`cb-guide-tag absolute left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border-2 border-[#02060C] bg-[#FF5200] px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-white shadow-[2px_2px_0_0_#02060C] ${
                ring.y < 42 ? '-bottom-8' : '-top-8'
              }`}
            >
              {ring.y < 42 ? 'Click here ↑' : 'Click here ↓'}
            </span>
          </div>
        </>
      )}

      {/* Floating robot beside the target */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed z-[96] hidden sm:block"
        style={{ left: robot.x, top: robot.y, width: robot.w, height: robot.h }}
      >
        <div key={`bot-${jumpKey}`} className="cb-guide-teleport h-full w-full">
          <GuardianBot
            mood={scene.mood}
            aim={ring ? AIM_ANGLE[side] : null}
            mirror={side === 'left'}
            className="h-full w-full"
          />
        </div>
        <span key={`burst-${jumpKey}`} className="cb-guide-burst absolute inset-0" />
      </div>

      {/* Speech bubble card */}
      <aside
        aria-label="Guardian step instructions"
        className={compact ? 'fixed right-3 bottom-20 left-3 z-[96]' : 'pointer-events-none fixed z-[96]'}
        style={
          compact
            ? undefined
            : {
                left: bubble.x,
                top: bubble.y,
                width: bubble.w,
                display: 'flex',
                flexDirection: 'column',
                justifyContent: bubble.y < robot.y ? 'flex-end' : 'flex-start',
              }
        }
      >
        <div
          key={`card-${scene.id}`}
          role="status"
          className="cb-guide-speak cb-sketch-card pointer-events-auto relative bg-white p-4 text-[#02060C]"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[10px] font-bold tracking-[0.15em] text-[#FF5200] uppercase">
              Guardian · Step {scene.step} of {scene.total}
            </span>
            <button
              type="button"
              aria-label="Minimize guide"
              onClick={() => setMode('off')}
              className="grid h-7 w-7 place-items-center border-2 border-[#02060C] bg-white text-[#02060C] hover:bg-[#02060C] hover:text-white"
            >
              <X className="h-3.5 w-3.5" strokeWidth={2.5} />
            </button>
          </div>

          {/* Step Progress Bar */}
          <div aria-hidden="true" className="mt-2 flex gap-1">
            {Array.from({ length: scene.total }, (_, idx) => (
              <span
                key={idx}
                className={`h-1.5 flex-1 border border-[#02060C] ${
                  idx < scene.step ? 'bg-[#FF5200]' : 'bg-[#FFF3EC]'
                }`}
              />
            ))}
          </div>

          <h3 className="mt-2.5 text-[15px] font-extrabold text-[#02060C]">{scene.title}</h3>
          <p className="mt-1 min-h-[2.6rem] text-[12px] leading-relaxed text-[#3D4152]">{typed}</p>

          {scene.lines && (
            <ul className="mt-2 list-disc space-y-1 pl-4 text-[11px] font-medium text-[#686B78]">
              {scene.lines.map((l) => (
                <li key={l}>{l}</li>
              ))}
            </ul>
          )}

          <div className="mt-3 flex flex-wrap gap-1.5">
            {scene.quickLinks?.map((q) => (
              <button
                key={q.to}
                type="button"
                onClick={() => navigate(q.to)}
                className="rounded-lg border-2 border-[#02060C] bg-[#FF5200] px-2.5 py-1 text-[11px] font-extrabold text-white hover:bg-[#E04800]"
              >
                {q.label} →
              </button>
            ))}
            <button
              type="button"
              onClick={() => setShowJumpMenu((v) => !v)}
              className="rounded-lg border border-[#D4D5D9] bg-[#F2F2F3] px-2.5 py-1 text-[11px] font-bold text-[#02060C] hover:border-[#02060C]"
            >
              {showJumpMenu ? 'Hide tour' : 'Jump to…'}
            </button>
          </div>

          {showJumpMenu && (
            <div className="mt-2.5 grid grid-cols-2 gap-1.5 border-t border-[#E9E9EB] pt-2.5">
              {QUICK_TOURS.map((item) => (
                <button
                  key={item.to}
                  type="button"
                  onClick={() => {
                    setShowJumpMenu(false);
                    navigate(item.to);
                  }}
                  className="rounded-lg border border-[#E9E9EB] bg-white px-2 py-1 text-left text-[11px] font-bold text-[#02060C] hover:border-[#FF5200] hover:text-[#FF5200]"
                >
                  {item.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
