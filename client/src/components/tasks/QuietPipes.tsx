import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { Volume2 } from 'lucide-react';
import { sound } from '../../audio/SoundEngine';
import { useReducedMotion } from '../../settings/settings';
import {
  HOLD_DEG_PER_SEC,
  OPEN_VALVE,
  PIPE_COUNT,
  SHUT_DEG,
  pickRattlingPipe,
  settleValve,
  turnBetween,
  turnValve,
  type Valve
} from './puzzles/pipeValve';
import { useTaskKeys } from './useTaskKeys';

interface QuietPipesProps {
  onComplete: () => void;
  onFail: () => void;
}

type PipePhase = 'find' | 'turn' | 'bang' | 'done';

const RATTLE_EVERY_MS = 1300;
const RATTLE_MS = 620;
const BANG_MS = 1100;
const WRONG_PIPE_MS = 900;
const LOUD_AT = 60;

export function QuietPipes({ onComplete, onFail }: QuietPipesProps) {
  const calm = useReducedMotion();
  const [rattling] = useState(() => pickRattlingPipe());
  const [phase, setPhaseState] = useState<PipePhase>('find');
  const [burst, setBurst] = useState(false);
  const [wrongPipe, setWrongPipe] = useState<number | null>(null);
  const [holding, setHoldingState] = useState(false);
  const [valve, setValve] = useState<Valve>(OPEN_VALVE);
  const phaseRef = useRef<PipePhase>('find');
  const holdingRef = useRef(false);
  const valveRef = useRef<Valve>(OPEN_VALVE);
  const dragAngleRef = useRef<number | null>(null);
  const pipeRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const turnButtonRef = useRef<HTMLButtonElement | null>(null);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;
  const onFailRef = useRef(onFail);
  onFailRef.current = onFail;

  const setPhase = (next: PipePhase) => {
    phaseRef.current = next;
    setPhaseState(next);
  };
  const setHolding = (next: boolean) => {
    holdingRef.current = next;
    setHoldingState(next);
  };

  // The loose pipe rattles in bursts until someone puts a hand on its valve
  useEffect(() => {
    if (phase !== 'find') return;
    const timers: number[] = [];
    const rattle = () => {
      setBurst(true);
      timers.length = 0;
      timers.push(window.setTimeout(() => setBurst(false), RATTLE_MS));
      for (let i = 0; i < 6; i++) {
        // Heard from the side the pipe is on
        const side = (rattling - (PIPE_COUNT - 1) / 2) * 200;
        timers.push(window.setTimeout(() => sound.playSpatial('footstep', side, 0), i * 90));
      }
      if (calm) return;
      pipeRefs.current[rattling]?.animate(
        [{ transform: 'translateX(0)' }, { transform: 'translateX(-3px)' }, { transform: 'translateX(3px)' }, { transform: 'translateX(0)' }],
        { duration: 90, iterations: Math.floor(RATTLE_MS / 90) }
      );
    };
    const firstId = window.setTimeout(rattle, 500);
    const everyId = window.setInterval(rattle, RATTLE_EVERY_MS);
    return () => {
      window.clearTimeout(firstId);
      timers.forEach(id => window.clearTimeout(id));
      window.clearInterval(everyId);
      setBurst(false);
    };
  }, [phase, rattling, calm]);

  useEffect(() => {
    if (wrongPipe === null) return;
    const id = window.setTimeout(() => setWrongPipe(null), WRONG_PIPE_MS);
    return () => window.clearTimeout(id);
  }, [wrongPipe]);

  useEffect(() => {
    if (phase !== 'bang') return;
    const id = window.setTimeout(() => setPhase('turn'), BANG_MS);
    return () => window.clearTimeout(id);
  }, [phase]);

  const turn = (deg: number) => {
    if (phaseRef.current !== 'turn') return;
    const { valve: next, banged } = turnValve(valveRef.current, deg);
    valveRef.current = next;
    setValve(next);
    if (banged) {
      sound.play('lockdown_slam');
      setHolding(false);
      dragAngleRef.current = null;
      setPhase('bang');
      onFailRef.current();
    } else if (next.turned >= SHUT_DEG) {
      setHolding(false);
      dragAngleRef.current = null;
      sound.play('vote');
      setPhase('done');
      onCompleteRef.current();
    }
  };
  const turnRef = useRef(turn);
  turnRef.current = turn;

  // One clock for the held button and for the pipe calming down
  useEffect(() => {
    if (phase !== 'turn') return;
    let last = performance.now();
    let raf = requestAnimationFrame(function frame(now) {
      const dt = Math.max(0, Math.min(100, now - last));
      last = now;
      const settled = settleValve(valveRef.current, dt);
      if (settled !== valveRef.current) {
        valveRef.current = settled;
        setValve(settled);
      }
      if (holdingRef.current) turnRef.current((HOLD_DEG_PER_SEC * dt) / 1000);
      raf = requestAnimationFrame(frame);
    });
    return () => cancelAnimationFrame(raf);
  }, [phase]);

  const choose = (i: number) => {
    if (phase !== 'find' || wrongPipe !== null) return;
    if (i !== rattling) {
      sound.play('vote_tick_urgent');
      setWrongPipe(i);
      onFailRef.current();
      return;
    }
    sound.play('task_click');
    setPhase('turn');
    turnButtonRef.current?.focus();
  };

  useTaskKeys((key, repeat) => {
    const i = '1234'.indexOf(key);
    if (key.length !== 1 || i < 0) return false;
    if (!repeat) choose(i);
    return true;
  });

  const pointerAngle = (e: ReactPointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return (Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2) * 180) / Math.PI;
  };

  const shutPct = Math.round((valve.turned / SHUT_DEG) * 100);
  const noisePct = phase === 'bang' ? 100 : Math.round(valve.noise);
  const loud = noisePct >= LOUD_AT;
  const status =
    phase === 'done'
      ? 'THE PIPES ARE QUIET ✓'
      : phase === 'bang'
        ? '✕ BANG! TOO FAST. HE HEARD THAT'
        : phase === 'turn'
          ? loud
            ? 'TOO LOUD. LET GO FOR A MOMENT'
            : 'TURN IT SHUT, SLOWLY'
          : wrongPipe !== null
            ? `✕ PIPE ${wrongPipe + 1} IS FINE. TRY ANOTHER`
            : 'FIND THE PIPE THAT RATTLES';
  const statusColor =
    phase === 'done' ? 'text-emerald-300' : phase === 'bang' || wrongPipe !== null ? 'text-rose-300' : loud ? 'text-amber-200' : 'text-cyan-200';

  return (
    <div data-task="pipes" data-phase={phase} data-noise={noisePct} className="space-y-3">
      <div className="rounded-xl border-2 border-slate-700 bg-[#0A101D] p-3 shadow-inner">
        <p
          role="status"
          className={`rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-center font-mono text-[11px] font-black ${statusColor}`}
        >
          {status}
        </p>

        <div className="mt-2.5 grid grid-cols-4 gap-2">
          {Array.from({ length: PIPE_COUNT }, (_, i) => {
            const isLoose = i === rattling;
            const picked = isLoose && phase !== 'find';
            const noisy = isLoose && (phase === 'bang' || (phase === 'find' && (burst || calm)));
            return (
              <button
                key={i}
                type="button"
                data-pipe={i}
                data-loose={isLoose && phase !== 'done'}
                aria-label={`Pipe ${i + 1}${isLoose ? (phase === 'done' ? ', quiet' : ', rattling') : ', quiet'}`}
                aria-disabled={phase !== 'find'}
                onClick={() => choose(i)}
                className={`relative h-28 touch-manipulation overflow-hidden rounded-lg border-2 select-none focus-visible:outline-2 focus-visible:outline-white ${
                  picked
                    ? 'border-cyan-300 bg-slate-800'
                    : wrongPipe === i
                      ? 'border-rose-400 bg-rose-500/20'
                      : `border-slate-700 bg-slate-950 ${phase === 'find' ? 'hover:border-cyan-400' : 'opacity-50'}`
                }`}
              >
                <span
                  ref={el => {
                    pipeRefs.current[i] = el;
                  }}
                  className="absolute inset-0 block"
                >
                  <svg viewBox="0 0 70 112" className="h-full w-full" aria-hidden="true">
                    <rect x="26" y="-4" width="18" height="120" fill="#8A5A3B" stroke="#0B0F19" strokeWidth="2" />
                    <rect x="30" y="-4" width="4" height="120" fill="#C58B62" />
                    <rect x="21" y="18" width="28" height="9" rx="2" fill="#6B4630" stroke="#0B0F19" strokeWidth="2" />
                    <rect x="21" y="86" width="28" height="9" rx="2" fill="#6B4630" stroke="#0B0F19" strokeWidth="2" />
                    <circle cx="35" cy="56" r="15" fill="none" stroke="#B91C1C" strokeWidth="6" />
                    <path d="M35 42 V70 M21 56 H49" stroke="#B91C1C" strokeWidth="4" />
                    <circle cx="35" cy="56" r="4" fill="#CBD5E1" />
                    {noisy && (
                      <path
                        d="M14 40 Q7 56 14 72 M7 34 Q-2 56 7 78 M56 40 Q63 56 56 72 M63 34 Q72 56 63 78"
                        fill="none"
                        stroke="#FDE68A"
                        strokeWidth="3"
                        strokeLinecap="round"
                      />
                    )}
                  </svg>
                </span>
                <span className="absolute top-0.5 left-1.5 font-mono text-[11px] font-black text-slate-300">{i + 1}</span>
              </button>
            );
          })}
        </div>

        <div className={`mt-3 flex items-center gap-3 ${phase === 'find' ? 'opacity-40' : ''}`}>
          <svg
            viewBox="0 0 120 120"
            aria-hidden="true"
            data-wheel
            onPointerDown={e => {
              if (phase !== 'turn') return;
              e.preventDefault();
              e.currentTarget.setPointerCapture(e.pointerId);
              dragAngleRef.current = pointerAngle(e);
            }}
            onPointerMove={e => {
              if (dragAngleRef.current === null) return;
              const angle = pointerAngle(e);
              const deg = turnBetween(dragAngleRef.current, angle);
              dragAngleRef.current = angle;
              turn(deg);
            }}
            onPointerUp={() => (dragAngleRef.current = null)}
            onPointerCancel={() => (dragAngleRef.current = null)}
            className={`h-28 w-28 shrink-0 touch-none ${phase === 'turn' ? 'cursor-grab active:cursor-grabbing' : ''}`}
          >
            <g transform={`rotate(${valve.turned} 60 60)`}>
              <circle cx="60" cy="60" r="46" fill="none" stroke="#0B0F19" strokeWidth="17" />
              <circle cx="60" cy="60" r="46" fill="none" stroke="#B91C1C" strokeWidth="12" />
              <path d="M60 18 V102 M18 60 H102" stroke="#B91C1C" strokeWidth="9" />
              <circle cx="60" cy="14" r="5" fill="#FDE68A" stroke="#0B0F19" strokeWidth="1.5" />
            </g>
            <circle cx="60" cy="60" r="12" fill="#475569" stroke="#0B0F19" strokeWidth="3" />
            {/* Which way is shut */}
            <path d="M74 36 A28 28 0 0 1 87 53" fill="none" stroke="#E2E8F0" strokeWidth="4" />
            <path d="M80 52 L88 62 L94 50 Z" fill="#E2E8F0" />
          </svg>

          <div className="min-w-0 flex-1 space-y-2.5 font-mono text-[10.5px] font-black text-slate-300">
            <div>
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1">
                  <Volume2 className="h-3.5 w-3.5" />
                  NOISE
                </span>
                <span className={loud ? 'text-rose-300' : 'text-slate-300'}>{loud ? 'TOO LOUD' : noisePct > 0 ? 'OK' : 'SILENT'}</span>
              </div>
              <div
                role="meter"
                aria-label="Noise"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={noisePct}
                className="relative mt-1 h-4 overflow-hidden rounded border border-slate-600 bg-slate-950"
              >
                <div className={`h-full ${loud ? 'bg-rose-500' : 'bg-amber-400'}`} style={{ width: `${noisePct}%` }} />
                <span className="absolute inset-y-0 w-0.5 bg-white" style={{ left: `${LOUD_AT}%` }} />
              </div>
            </div>
            <div>
              <div className="flex items-center justify-between">
                <span>SHUT</span>
                <span className="text-emerald-300">{shutPct}%</span>
              </div>
              <div className="mt-1 h-2.5 overflow-hidden rounded-full border border-slate-600 bg-slate-950">
                <div className="h-full bg-emerald-400" style={{ width: `${shutPct}%` }} />
              </div>
            </div>
          </div>
        </div>

        <button
          ref={turnButtonRef}
          type="button"
          aria-disabled={phase !== 'turn'}
          onPointerDown={e => {
            if (phase !== 'turn') return;
            e.currentTarget.setPointerCapture(e.pointerId);
            setHolding(true);
          }}
          onPointerUp={() => setHolding(false)}
          onPointerCancel={() => setHolding(false)}
          onContextMenu={e => e.preventDefault()}
          onKeyDown={e => {
            if (e.key !== ' ' && e.key !== 'Enter') return;
            e.preventDefault();
            if (!e.repeat && phase === 'turn') setHolding(true);
          }}
          onKeyUp={() => setHolding(false)}
          onBlur={() => setHolding(false)}
          className={`mt-3 w-full touch-none rounded-xl border-2 py-3 font-mono text-xs font-black tracking-wider select-none focus-visible:outline-2 focus-visible:outline-white ${
            phase === 'turn' ? 'border-cyan-400/70 bg-cyan-500/25 text-cyan-100' : 'border-slate-700 bg-slate-900 text-slate-400'
          }`}
        >
          {phase === 'done'
            ? 'SHUT ✓'
            : phase === 'find'
              ? 'PICK A PIPE FIRST'
              : phase === 'bang'
                ? 'WAIT...'
                : holding
                  ? 'TURNING...'
                  : 'HOLD TO TURN THE WHEEL'}
        </button>
      </div>
      <p className="text-center font-mono text-[10px] text-slate-400">
        Press 1 to 4 to pick. Hold Space or drag the wheel.
      </p>
    </div>
  );
}
