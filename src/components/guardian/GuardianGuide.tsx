import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Check, Map as MapIcon, X } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import {
  BUBBLE_SIZE,
  computeLanding,
  resolveSceneForPath,
  ROBOT_SIZE,
  TOUR_MAP,
  WHY_POINTS,
  type Box,
  type GuardianMode,
  type GuardianMood,
  type Landing,
  type Side,
  type TourNavAction,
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
 * CampusBite Guardian Robot SVG — ProofPay-inspired mascot recolored natively
 * to CampusBite's #FF5200 orange + #02060C ink + #FFFFFF palette.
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
        <path
          className="cb-bot-flame"
          d="M50 114c2 12 6 19 10 23c4-4 8-11 10-23z"
          fill={ORANGE}
          stroke="none"
          opacity="0.88"
        />

        <g transform={mirror ? 'translate(120 0) scale(-1 1)' : undefined}>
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
                <path
                  d="M14 73c-8 0-12 4-12 9s4 10 12 10c5 0 8-2 8-6v-9c0-3-3-4-8-4z"
                  fill="#FFFFFF"
                />
                <path d="M6 79h-16c-5.5 0-5.5 8 0 8h16" fill="#FFFFFF" />
              </g>
            </g>
          )}
        </g>

        <path d="M38 74c-6 24-2 40 22 42c24-2 28-18 22-42c-4-10-40-10-44 0z" fill="#FFFFFF" />
        <circle
          cx="60"
          cy="94"
          r="12"
          fill={ORANGE_SOFT}
          stroke={ORANGE}
          strokeWidth={3.8}
        />
        <path
          d="M55 94.5l3.5 3.5 7-8"
          stroke={ORANGE}
          strokeWidth={3.6}
        />

        <path d="M60 14c-2-5 2-8 0-12" />
        <circle
          className="cb-bot-beacon"
          cx="60"
          cy="1"
          r="5"
          fill={ORANGE}
        />

        <path d="M24 42c-2-22 14-30 36-30s38 8 36 30c-2 21-15 30-36 30S26 63 24 42z" fill="#FFFFFF" />
        <circle cx="24" cy="44" r="6" fill={ORANGE} />
        <circle cx="96" cy="44" r="6" fill={ORANGE} />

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
      setCount((c) => (c >= text.length ? text.length : c + 3));
    }, 20);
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
  const { demoLogin } = useAuth();

  const [mode, setModeState] = useState<GuardianMode>(() => {
    const sess = safeGet(sessionStorage, SESSION_KEY);
    if (sess === 'ask' || sess === 'on' || sess === 'off') return sess;
    return safeGet(localStorage, SEEN_KEY) ? 'off' : 'ask';
  });
  const [showWhy, setShowWhy] = useState(false);
  const [showMap, setShowMap] = useState(false);
  const [busyNav, setBusyNav] = useState(false);
  const [doneEvents, setDoneEvents] = useState<Set<string>>(() => new Set());
  const [place, setPlace] = useState<
    (Landing & { ring: Box | null; compact: boolean; targetKey: string | null }) | null
  >(null);

  const setMode = (next: GuardianMode) => {
    safeSet(sessionStorage, SESSION_KEY, next);
    safeSet(localStorage, SEEN_KEY, '1');
    setModeState(next);
    setShowWhy(false);
    setShowMap(false);
  };

  // Listen for live task completion events emitted by pages
  useEffect(() => {
    const onDone = (e: Event) => {
      const key = (e as CustomEvent<string>).detail;
      if (!key) return;
      setDoneEvents((prev) => {
        const next = new Set(prev);
        next.add(key);
        return next;
      });
    };
    window.addEventListener('cb:guide-done', onDone);
    return () => window.removeEventListener('cb:guide-done', onDone);
  }, []);

  const baseScene = useMemo(() => resolveSceneForPath(location.pathname), [location.pathname]);
  const isCompleted = Boolean(baseScene.done && doneEvents.has(baseScene.done.event));

  const activeTitle = isCompleted && baseScene.done ? baseScene.done.title : baseScene.title;
  const activeText = isCompleted && baseScene.done ? baseScene.done.text : baseScene.text;
  const activeMood: GuardianMood = isCompleted ? 'cheer' : baseScene.mood;
  const activeTargets = useMemo(
    () => (isCompleted && baseScene.done?.targets ? baseScene.done.targets : baseScene.targets),
    [isCompleted, baseScene.done?.targets, baseScene.targets]
  );
  const activePointerLabel =
    isCompleted && baseScene.done?.pointerLabel
      ? baseScene.done.pointerLabel
      : baseScene.pointerLabel ?? 'Tap here!';

  const typed = useTypedText(activeText);

  const goAction = async (action: TourNavAction) => {
    setShowMap(false);
    setBusyNav(true);
    try {
      if (action.switchRole) {
        await demoLogin(action.switchRole);
      }
      navigate(action.to);
    } finally {
      setBusyNav(false);
    }
  };

  // Track active target element smoothly, scroll it into center, and keep pointer locked on it
  useEffect(() => {
    if (mode !== 'on') {
      document
        .querySelectorAll('[data-guide-active="true"]')
        .forEach((n) => n.removeAttribute('data-guide-active'));
      return;
    }
    let lastTarget: HTMLElement | null = null;
    const find = () => {
      const view = { w: window.innerWidth, h: window.innerHeight };
      const compact = view.w < 640;
      const hit = activeTargets
        .map((t) => ({ key: t, node: document.querySelector<HTMLElement>(`[data-guide="${t}"]`) }))
        .find((entry) => entry.node && entry.node.getClientRects().length > 0);
      const el = hit?.node;
      const targetKey = hit?.key ?? null;

      if (lastTarget && lastTarget !== el) {
        lastTarget.removeAttribute('data-guide-active');
      }
      if (el) {
        el.setAttribute('data-guide-active', 'true');
        if (lastTarget !== el) {
          const rect0 = el.getBoundingClientRect();
          if (rect0.top < 84 || rect0.bottom > view.h - 84) {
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
          targetKey: null,
          robot: { ...ROBOT_SIZE, x: 18, y: view.h - ROBOT_SIZE.h - 22 },
          bubble: {
            w: BUBBLE_SIZE.w,
            h: 224,
            x: 18,
            y: Math.max(12, view.h - ROBOT_SIZE.h - 238),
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
      const spot = computeLanding(ring, view, baseScene.lines ? 236 : 204);
      setPlace({ ...spot, ring, compact, targetKey });
    };

    find();
    const first = window.setTimeout(find, 140);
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
  }, [mode, baseScene.id, baseScene.lines, activeTargets]);

  const startTour = async () => {
    setBusyNav(true);
    try {
      setDoneEvents(new Set());
      await demoLogin('student');
      setMode('on');
      navigate('/student/profile');
    } finally {
      setBusyNav(false);
    }
  };

  // 1. DOCKED PILL
  if (mode === 'off') {
    return (
      <button
        type="button"
        onClick={() => void startTour()}
        className="fixed bottom-16 left-4 z-[96] flex items-center gap-2 rounded-xl border-2 border-[#02060C] bg-white py-1 pr-3.5 pl-2 text-[13px] font-extrabold text-[#02060C] shadow-[4px_4px_0_0_#FF5200] transition hover:-translate-y-0.5 md:bottom-4"
      >
        <GuardianBot mood="wave" className="h-9 w-7" />
        <span>Ask the Guardian</span>
      </button>
    );
  }

  // 2. WELCOME CURTAIN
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
                Guardian · Guided Tour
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
                : "Hi! I'm the Guardian. I'll show you every button, one step at a time."}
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
                disabled={busyNav}
                onClick={() => void startTour()}
                className="border-2 border-[#02060C] bg-[#FF5200] px-5 py-2.5 text-[13px] font-extrabold text-white shadow-[3px_3px_0_0_#02060C] transition hover:bg-[#E04800] disabled:opacity-60"
              >
                {busyNav ? 'Starting…' : 'Guide me →'}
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

  // 3. ACTIVE STEP-BY-STEP GUIDE
  if (!place) return null;
  const { robot, bubble, side, ring, compact, targetKey } = place;
  const resolvedPointerLabel =
    (targetKey && baseScene.targetLabels?.[targetKey]) ||
    (isCompleted && baseScene.done?.pointerLabel
      ? baseScene.done.pointerLabel
      : activePointerLabel);
  const jumpKey = `${baseScene.id}:${targetKey ?? 'none'}:${isCompleted ? 'done' : 'todo'}:${side}:${
    ring ? 'spot' : 'dock'
  }`;
  const flipTagBelow = ring ? ring.y < 52 : false;

  return (
    <div data-guardian>
      {ring && (
        <>
          {!baseScene.stay && <SpotlightVeil key={`veil-${jumpKey}`} ring={ring} />}
          <div
            key={`ring-${jumpKey}`}
            aria-hidden="true"
            className={`cb-guide-ring pointer-events-none fixed z-[95] ${
              isCompleted ? 'cb-guide-ring-done' : ''
            }`}
            style={{
              left: ring.x - 8,
              top: ring.y - 8,
              width: ring.w + 16,
              height: ring.h + 16,
            }}
          >
            {/* Kid-clear animated pointer pill + triangle pointing straight at the element */}
            <div
              className={`cb-guide-tag absolute left-1/2 flex -translate-x-1/2 flex-col items-center whitespace-nowrap ${
                flipTagBelow ? '-bottom-11 flex-col-reverse' : '-top-11'
              }`}
            >
              <span
                className={`rounded-full border-2 border-[#02060C] px-3 py-1 text-[11px] font-black tracking-wide uppercase shadow-[2px_2px_0_0_#02060C] ${
                  isCompleted ? 'bg-white text-[#FF5200]' : 'bg-[#FF5200] text-white'
                }`}
              >
                {resolvedPointerLabel}
              </span>
              <span
                className={`h-0 w-0 border-x-[7px] border-x-transparent ${
                  flipTagBelow
                    ? 'border-b-[8px] border-b-[#FF5200]'
                    : 'border-t-[8px] border-t-[#FF5200]'
                }`}
              />
            </div>
          </div>
        </>
      )}

      {/* Floating robot beside the exact target */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed z-[96] hidden sm:block"
        style={{ left: robot.x, top: robot.y, width: robot.w, height: robot.h }}
      >
        <div key={`bot-${jumpKey}`} className="cb-guide-teleport h-full w-full">
          <GuardianBot
            mood={activeMood}
            aim={ring ? AIM_ANGLE[side] : null}
            mirror={side === 'left'}
            className="h-full w-full"
          />
        </div>
        <span key={`burst-${jumpKey}`} className="cb-guide-burst absolute inset-0" />
      </div>

      {/* Speech bubble card with linear Back / Next flow */}
      <aside
        aria-label="Guardian step instructions"
        className={
          compact ? 'fixed right-3 bottom-20 left-3 z-[96]' : 'pointer-events-none fixed z-[96]'
        }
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
          key={`card-${baseScene.id}-${isCompleted ? 'd' : 'a'}`}
          role="status"
          className="cb-guide-speak cb-sketch-card pointer-events-auto relative bg-white p-4 text-[#02060C]"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1 font-mono text-[10px] font-bold tracking-[0.14em] text-[#FF5200] uppercase">
              {isCompleted && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
              {isCompleted
                ? `Done · Step ${baseScene.step}/${baseScene.total}`
                : `Guardian · Step ${baseScene.step} of ${baseScene.total}`}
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

          {/* Step progress bar */}
          <div aria-hidden="true" className="mt-2 flex gap-1">
            {Array.from({ length: baseScene.total }, (_, idx) => (
              <span
                key={idx}
                className={`h-1.5 flex-1 border border-[#02060C] transition-colors ${
                  idx < baseScene.step ? 'bg-[#FF5200]' : 'bg-[#FFF3EC]'
                }`}
              />
            ))}
          </div>

          <h3 className="mt-2.5 text-[15px] font-extrabold text-[#02060C]">{activeTitle}</h3>
          <p className="mt-1 min-h-[2.4rem] text-[12px] leading-relaxed text-[#3D4152]">{typed}</p>

          {!isCompleted && baseScene.lines && (
            <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-[11px] font-medium text-[#686B78]">
              {baseScene.lines.map((l) => (
                <li key={l}>{l}</li>
              ))}
            </ul>
          )}

          {/* Primary linear controls: Back + big Next feature button + Tour map */}
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            {baseScene.prev && (
              <button
                type="button"
                disabled={busyNav}
                onClick={() => void goAction(baseScene.prev!)}
                className="inline-flex items-center gap-1 rounded-lg border border-[#D4D5D9] bg-white px-2 py-1.5 text-[11px] font-bold text-[#3D4152] hover:border-[#02060C] hover:text-[#02060C] disabled:opacity-50"
              >
                <ArrowLeft className="h-3 w-3" /> Back
              </button>
            )}

            {baseScene.next && (
              <button
                type="button"
                disabled={busyNav}
                onClick={() => void goAction(baseScene.next!)}
                className={`inline-flex flex-1 items-center justify-center gap-1 rounded-lg border-2 border-[#02060C] px-3 py-1.5 text-[11px] font-extrabold text-white transition disabled:opacity-50 ${
                  isCompleted
                    ? 'cb-guide-next-pulse bg-[#FF5200] shadow-[2px_2px_0_0_#02060C] hover:bg-[#E04800]'
                    : 'bg-[#FF5200] shadow-[2px_2px_0_0_#02060C] hover:bg-[#E04800]'
                }`}
              >
                <span>{busyNav ? 'Opening…' : baseScene.next.label}</span>
                <ArrowRight className="h-3.5 w-3.5 shrink-0" />
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowMap((v) => !v)}
              className="inline-flex items-center gap-1 rounded-lg border border-[#D4D5D9] bg-[#F2F2F3] px-2 py-1.5 text-[11px] font-bold text-[#02060C] hover:border-[#02060C]"
              aria-label="Toggle tour map"
            >
              <MapIcon className="h-3 w-3" />
              <span>{showMap ? 'Hide' : 'Map'}</span>
            </button>
          </div>

          {showMap && (
            <div className="mt-2.5 grid max-h-48 grid-cols-2 gap-1.5 overflow-y-auto border-t border-[#E9E9EB] pt-2.5">
              {TOUR_MAP.map((item) => {
                const isCurrent = item.step === baseScene.step;
                const isPast = item.step < baseScene.step;
                return (
                  <button
                    key={item.step}
                    type="button"
                    disabled={busyNav}
                    onClick={() =>
                      void goAction({ label: item.label, to: item.to, switchRole: item.switchRole })
                    }
                    className={`flex items-center gap-1 rounded-lg border px-2 py-1 text-left text-[11px] font-bold transition ${
                      isCurrent
                        ? 'border-[#FF5200] bg-[#FF5200] text-white'
                        : isPast
                        ? 'border-[#FF5200]/40 bg-[#FFF3EC] text-[#CC4200]'
                        : 'border-[#E9E9EB] bg-white text-[#02060C] hover:border-[#FF5200]'
                    }`}
                  >
                    {isPast && <Check className="h-3 w-3 shrink-0" strokeWidth={3} />}
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
