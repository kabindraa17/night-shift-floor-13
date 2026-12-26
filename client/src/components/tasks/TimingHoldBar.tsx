import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Coffee, Radio } from 'lucide-react';
import { sound } from '../../audio/SoundEngine';

interface TimingHoldBarProps {
  variant: string;
  taskType?: string;
  minStepSec: number;
  onComplete: () => void;
  onFail: () => void;
}

export function TimingHoldBar({ variant, taskType, minStepSec, onComplete, onFail }: TimingHoldBarProps) {
  const [done, setDone] = useState(false);
  const doneRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  // Hold mode state
  const [holding, setHolding] = useState(false);
  const [holdPct, setHoldPct] = useState(0);

  // AC Thermostat interactive digital dial state
  const targetTemp = useMemo(() => 64 + Math.floor(Math.random() * 14), []);
  const [curTemp, setCurTemp] = useState(() => (targetTemp > 70 ? targetTemp - 11 : targetTemp + 11));
  const [tempDir, setTempDir] = useState<-1 | 0 | 1>(0);

  // Align Radar interactive satellite dish slider & direct SVG drag state
  const radarSvgRef = useRef<SVGSVGElement | null>(null);
  const [draggingDish, setDraggingDish] = useState(false);
  const targetAngle = useMemo(() => 32 + Math.floor(Math.random() * 116), []);
  const [dishAngle, setDishAngle] = useState(() => (targetAngle > 90 ? 22 : 158));
  const [radarHoldMs, setRadarHoldMs] = useState(0);

  // Timing mode state (Espresso calibration)
  const [needle, setNeedle] = useState(0);
  const [hits, setHits] = useState(0);
  const [feedback, setFeedback] = useState<string | null>(null);
  const needleRef = useRef(0);

  const finish = () => {
    if (doneRef.current) return;
    doneRef.current = true;
    setDone(true);
    onCompleteRef.current();
  };

  // Clean effect-driven completion triggers (never inside setState updaters!)
  useEffect(() => {
    if (variant === 'hold' && holdPct >= 100 && !doneRef.current) {
      finish();
    }
  }, [variant, holdPct]);

  useEffect(() => {
    if (taskType === 'ac_thermostat' && curTemp === targetTemp && !doneRef.current) {
      setTempDir(0);
      finish();
    }
  }, [taskType, curTemp, targetTemp]);

  useEffect(() => {
    if (taskType === 'align_radar' && radarHoldMs >= 750 && !doneRef.current) {
      finish();
    }
  }, [taskType, radarHoldMs]);

  // Thermostat press-and-hold repeat loop (260ms initial delay so single taps step by exactly 1°)
  useEffect(() => {
    if (taskType !== 'ac_thermostat' || tempDir === 0 || done) return;
    let intervalId: number | null = null;
    const delayId = window.setTimeout(() => {
      intervalId = window.setInterval(() => {
        sound.play('task_click');
        setCurTemp(prev => Math.max(40, Math.min(95, prev + tempDir)));
      }, 110);
    }, 260);
    return () => {
      window.clearTimeout(delayId);
      if (intervalId !== null) window.clearInterval(intervalId);
    };
  }, [taskType, tempDir, done]);

  // Radar signal lock hold check (stay within ±6° of targetAngle for 0.75s)
  useEffect(() => {
    if (taskType !== 'align_radar' || done) return;
    const id = window.setInterval(() => {
      const aligned = Math.abs(dishAngle - targetAngle) <= 6;
      setRadarHoldMs(prev => (aligned ? Math.min(750, prev + 50) : Math.max(0, prev - 70)));
    }, 50);
    return () => window.clearInterval(id);
  }, [taskType, dishAngle, targetAngle, done]);

  // Hold mode RAF loop
  useEffect(() => {
    if (variant !== 'hold' || done) return;
    const durationMs = (minStepSec + 0.4) * 1000;
    let raf = 0;
    let last = performance.now();

    const step = (now: number) => {
      const dt = now - last;
      last = now;
      if (holding) {
        setHoldPct(prev => Math.min(100, prev + (dt / durationMs) * 100));
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [variant, holding, done, minStepSec]);

  // Timing mode RAF loop (only for Espresso / fallback gauge)
  useEffect(() => {
    if (variant === 'hold' || taskType === 'ac_thermostat' || taskType === 'align_radar' || done) return;
    let raf = 0;
    const start = performance.now();

    const step = (now: number) => {
      const t = (now - start) / 1000;
      const pos = 50 + Math.sin(t * 3.1) * 45;
      needleRef.current = pos;
      setNeedle(pos);
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [variant, taskType, done]);

  // =========================================================================
  // 1. HOLD TASKS (Bespoke Live Animated Machine Scenes + Pointer Capture)
  // =========================================================================
  if (variant === 'hold') {
    const isShred = taskType === 'doc_shred';
    const isFuse = taskType === 'fuse_align';
    const isScan = taskType === 'clinic_scan';

    return (
      <div className="space-y-4">
        <div className="relative overflow-hidden rounded-xl border-2 border-slate-700 bg-[#070C17] p-4 shadow-inner">
          {isShred ? (
            <div className="flex flex-col items-center">
              <div className="relative h-24 w-36 overflow-hidden rounded-t-lg border border-slate-700 bg-slate-900">
                <div
                  style={{ transform: `translateY(${holdPct * 0.72}%)` }}
                  className="mx-auto mt-1 h-20 w-24 rounded-sm bg-slate-100 p-2 text-left text-[8px] font-bold text-slate-700 shadow"
                >
                  <div className="mb-1 h-1.5 w-12 bg-rose-500" />
                  <div className="mb-1 h-1 w-16 bg-slate-400" />
                  <div className="mb-1 h-1 w-14 bg-slate-400" />
                  <div className="h-1 w-10 bg-slate-400" />
                </div>
              </div>
              <div className="flex h-6 w-44 items-center justify-center rounded-b-lg border-2 border-slate-600 bg-slate-800 font-mono text-[9px] font-black text-amber-300">
                {holding ? 'SHREDDING...' : 'PAPER SHREDDER'}
              </div>
            </div>
          ) : isFuse ? (
            <div className="flex items-end justify-center gap-5 py-2">
              {[0, 1, 2].map(idx => {
                const lit = holdPct >= (idx + 1) * 32;
                return (
                  <div key={idx} className="flex flex-col items-center gap-1.5">
                    <div className="h-20 w-8 overflow-hidden rounded-lg border-2 border-slate-600 bg-slate-950 p-1">
                      <div
                        className={`h-full w-full rounded transition-all duration-150 ${
                          lit
                            ? 'bg-gradient-to-t from-amber-500 to-yellow-300 shadow-[0_0_16px_#F59E0B]'
                            : 'bg-slate-800'
                        }`}
                      />
                    </div>
                    <span className="font-mono text-[9px] font-bold text-slate-400">
                      FUSE {idx + 1}
                    </span>
                  </div>
                );
              })}
            </div>
          ) : isScan ? (
            <div className="relative flex h-28 flex-col items-center justify-center">
              <div className="h-16 w-16 rounded-2xl border-2 border-cyan-400/50 bg-cyan-500/10" />
              <div
                style={{ top: `${12 + holdPct * 0.72}%` }}
                className="absolute right-8 left-8 h-1 rounded-full bg-cyan-300 shadow-[0_0_14px_#22D3EE]"
              />
              <span className="mt-2 font-mono text-[10px] font-bold text-cyan-300">
                BIOMETRIC SIGNATURE: {Math.round(holdPct)}%
              </span>
            </div>
          ) : (
            <div className="space-y-2 py-1">
              {[0, 1, 2, 3].map(row => {
                const ok = holdPct >= (row + 1) * 24;
                return (
                  <div
                    key={row}
                    className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950 px-3 py-1.5"
                  >
                    <span className="font-mono text-[10px] font-bold text-slate-400">
                      NODE-0{row + 1}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`h-2.5 w-2.5 rounded-full ${
                          ok ? 'bg-emerald-400 shadow-[0_0_8px_#34D399]' : 'bg-amber-500/40'
                        }`}
                      />
                      <span className="font-mono text-[10px] font-black text-emerald-300">
                        {ok ? 'OK' : holding ? 'PING...' : 'IDLE'}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="mt-3 h-3 w-full overflow-hidden rounded-full border border-slate-800 bg-slate-950">
            <div
              className="h-full bg-gradient-to-r from-cyan-500 via-emerald-400 to-teal-300 transition-[width] duration-75"
              style={{ width: `${holdPct}%` }}
            />
          </div>
        </div>

        <button
          type="button"
          disabled={done}
          onPointerDown={e => {
            if (doneRef.current) return;
            e.preventDefault();
            e.currentTarget.setPointerCapture(e.pointerId);
            sound.play('task_click');
            setHolding(true);
          }}
          onPointerUp={() => setHolding(false)}
          onPointerCancel={() => setHolding(false)}
          onKeyDown={e => {
            if (e.key !== ' ' && e.key !== 'Enter') return;
            e.preventDefault();
            if (e.repeat || doneRef.current) return;
            sound.play('task_click');
            setHolding(true);
          }}
          onKeyUp={() => setHolding(false)}
          onBlur={() => setHolding(false)}
          className="w-full touch-none rounded-xl border-2 border-cyan-400/70 bg-gradient-to-b from-cyan-500/30 to-cyan-600/20 py-3.5 font-mono text-xs font-black tracking-widest text-cyan-100 uppercase shadow-lg transition active:scale-[0.98] disabled:opacity-50"
        >
          {done ? 'VERIFIED ✓' : holding ? `ENGAGING... ${Math.round(holdPct)}%` : 'PRESS & HOLD TO ENGAGE'}
        </button>
      </div>
    );
  }

  // =========================================================================
  // 2. AC THERMOSTAT (Tactile Dual-Readout Digital HVAC Dial)
  // =========================================================================
  if (taskType === 'ac_thermostat') {
    const delta = targetTemp - curTemp;
    const matched = delta === 0;
    const nudge = (d: -1 | 1) => {
      if (doneRef.current) return;
      sound.play('task_click');
      setCurTemp(prev => Math.max(40, Math.min(95, prev + d)));
    };

    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3 rounded-xl border-2 border-slate-700 bg-[#070C17] p-4 shadow-inner">
          <div className="flex flex-col items-center justify-center rounded-xl border border-slate-800 bg-slate-950 p-3">
            <span className="font-mono text-[10px] font-bold tracking-widest text-slate-400">
              CURRENT
            </span>
            <span
              className={`mt-1 font-mono text-4xl font-black ${
                matched ? 'text-emerald-300' : delta > 0 ? 'text-sky-300' : 'text-amber-300'
              }`}
            >
              {curTemp}°
            </span>
            <div className="mt-2 flex items-center gap-2">
              <button
                type="button"
                disabled={done}
                onPointerDown={e => {
                  e.preventDefault();
                  e.currentTarget.setPointerCapture(e.pointerId);
                  nudge(-1);
                  setTempDir(-1);
                }}
                onPointerUp={() => setTempDir(0)}
                onPointerCancel={() => setTempDir(0)}
                onClick={e => {
                  // detail is 0 only for keyboard clicks; pointers already nudged on press
                  if (e.detail === 0) nudge(-1);
                }}
                aria-label="Lower temperature"
                className="flex h-10 w-12 touch-none items-center justify-center rounded-lg border-2 border-sky-400/60 bg-sky-500/20 text-sky-200 transition active:scale-95 disabled:opacity-40"
              >
                <ChevronDown className="h-6 w-6" />
              </button>
              <button
                type="button"
                disabled={done}
                onPointerDown={e => {
                  e.preventDefault();
                  e.currentTarget.setPointerCapture(e.pointerId);
                  nudge(1);
                  setTempDir(1);
                }}
                onPointerUp={() => setTempDir(0)}
                onPointerCancel={() => setTempDir(0)}
                onClick={e => {
                  if (e.detail === 0) nudge(1);
                }}
                aria-label="Raise temperature"
                className="flex h-10 w-12 touch-none items-center justify-center rounded-lg border-2 border-amber-400/60 bg-amber-500/20 text-amber-200 transition active:scale-95 disabled:opacity-40"
              >
                <ChevronUp className="h-6 w-6" />
              </button>
            </div>
          </div>

          <div className="flex flex-col items-center justify-center rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3">
            <span className="font-mono text-[10px] font-bold tracking-widest text-emerald-300">
              TARGET HVAC
            </span>
            <span className="mt-1 font-mono text-4xl font-black text-emerald-200">
              {targetTemp}°
            </span>
            <span className="mt-3 rounded-full bg-slate-950/80 px-2.5 py-0.5 font-mono text-[10px] font-bold text-slate-300">
              {matched ? 'BALANCED ✓' : delta > 0 ? `HEAT +${delta}°` : `COOL ${delta}°`}
            </span>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // 3. ALIGN COMMS RADAR (Direct Draggable Dish Dome + Range Slider)
  // =========================================================================
  if (taskType === 'align_radar') {
    const err = Math.abs(dishAngle - targetAngle);
    const aligned = err <= 6;
    const lockPct = Math.round((radarHoldMs / 750) * 100);
    const radDish = ((dishAngle - 180) * Math.PI) / 180;
    const radTarget = ((targetAngle - 180) * Math.PI) / 180;

    const updateAngleFromPointer = (clientX: number, clientY: number) => {
      const rect = radarSvgRef.current?.getBoundingClientRect();
      if (!rect) return;
      const sx = ((clientX - rect.left) / rect.width) * 260;
      const sy = ((clientY - rect.top) / rect.height) * 128;
      const dx = sx - 130;
      const dy = Math.min(-2, sy - 114);
      const deg = Math.round((Math.atan2(dy, dx) * 180) / Math.PI + 180);
      setDishAngle(Math.max(10, Math.min(170, deg)));
    };

    return (
      <div className="space-y-4">
        <div className="rounded-xl border-2 border-slate-700 bg-[#070C17] p-4 shadow-inner">
          <div className="mb-2 flex items-center justify-between font-mono text-[11px] font-bold">
            <span className="inline-flex items-center gap-1.5 text-cyan-300">
              <Radio className="h-4 w-4" />
              DISH BEARING: {dishAngle}°
            </span>
            <span className={aligned ? 'text-emerald-300' : 'text-amber-300'}>
              {done ? 'SIGNAL LOCKED ✓' : aligned ? `HOLDING LOCK ${lockPct}%` : 'DRAG BEAM TO MATCH VECTOR'}
            </span>
          </div>

          <svg
            ref={radarSvgRef}
            viewBox="0 0 260 128"
            onPointerDown={e => {
              if (doneRef.current) return;
              e.preventDefault();
              radarSvgRef.current?.setPointerCapture(e.pointerId);
              setDraggingDish(true);
              updateAngleFromPointer(e.clientX, e.clientY);
            }}
            onPointerMove={e => {
              if (!draggingDish || doneRef.current) return;
              updateAngleFromPointer(e.clientX, e.clientY);
            }}
            onPointerUp={() => setDraggingDish(false)}
            onPointerCancel={() => setDraggingDish(false)}
            className="mx-auto h-32 w-full cursor-pointer touch-none select-none"
          >
            <path d="M 24 114 A 106 106 0 0 1 236 114" fill="none" stroke="#1E293B" strokeWidth="4" />
            <path d="M 56 114 A 74 74 0 0 1 204 114" fill="none" stroke="#1E293B" strokeWidth="2" strokeDasharray="5 5" />

            <line
              x1="130"
              y1="114"
              x2={130 + Math.cos(radTarget) * 104}
              y2={114 + Math.sin(radTarget) * 104}
              stroke="#10B981"
              strokeWidth="4"
              strokeDasharray="6 4"
              opacity="0.7"
            />
            <circle
              cx={130 + Math.cos(radTarget) * 104}
              cy={114 + Math.sin(radTarget) * 104}
              r="7"
              fill={aligned ? '#34D399' : '#059669'}
              stroke="#ECFDF5"
              strokeWidth="2"
            />

            <line
              x1="130"
              y1="114"
              x2={130 + Math.cos(radDish) * 98}
              y2={114 + Math.sin(radDish) * 98}
              stroke={aligned ? '#34D399' : '#38BDF8'}
              strokeWidth="5"
              strokeLinecap="round"
            />
            <circle cx="130" cy="114" r="10" fill="#1E293B" stroke="#38BDF8" strokeWidth="3" />
          </svg>

          <input
            type="range"
            min={10}
            max={170}
            value={dishAngle}
            disabled={done}
            onChange={e => setDishAngle(Number(e.target.value))}
            // Arrows adjust the slider; without this the game reads them as walking away
            onKeyDown={e => {
              if (e.key.startsWith('Arrow')) e.stopPropagation();
            }}
            aria-label="Dish bearing"
            className="mt-1 w-full accent-cyan-400"
          />

          <div className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full border border-slate-800 bg-slate-950">
            <div
              className="h-full bg-gradient-to-r from-cyan-400 to-emerald-400 transition-[width] duration-75"
              style={{ width: `${lockPct}%` }}
            />
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // 4. ESPRESSO CALIBRATION GAUGE (Steaming Crema Cup + 3 Shot Pressure Locks)
  // =========================================================================
  const handleLock = () => {
    if (doneRef.current) return;
    sound.play('task_click');
    const pos = needleRef.current;
    if (pos >= 36 && pos <= 64) {
      const next = hits + 1;
      setHits(next);
      setFeedback('SHOT LOCKED ✓');
      if (next >= 3) finish();
    } else {
      setFeedback('PRESSURE OFF — TRY AGAIN');
      onFail();
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl border-2 border-slate-700 bg-[#070C17] p-4 shadow-inner">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Coffee className="h-4 w-4 text-amber-300" />
            {[0, 1, 2].map(i => (
              <span
                key={i}
                className={`h-3.5 w-3.5 rounded-full border border-slate-950 transition ${
                  i < hits
                    ? 'bg-emerald-400 shadow-[0_0_10px_#34D399]'
                    : 'bg-slate-800'
                }`}
              />
            ))}
            <span className="ml-1 font-mono text-[11px] font-black text-slate-300">
              {hits}/3 SHOTS
            </span>
          </div>
          {feedback && (
            <span
              className={`font-mono text-[10.5px] font-black ${
                feedback.includes('LOCKED') ? 'text-emerald-300' : 'text-rose-300'
              }`}
            >
              {feedback}
            </span>
          )}
        </div>

        <div className="mb-3 flex items-end justify-center gap-3">
          <div className="relative h-14 w-16 overflow-hidden rounded-b-xl border-2 border-slate-500 bg-slate-950">
            <div
              style={{ height: `${Math.round((hits / 3) * 100)}%` }}
              className="absolute right-0 bottom-0 left-0 bg-gradient-to-t from-amber-900 via-amber-700 to-amber-300 transition-[height] duration-300"
            />
          </div>
          <span className="font-mono text-[10px] font-bold text-amber-200/80">
            {hits === 3 ? 'CREMA PERFECT ✓' : '9 BAR OPTIMAL ZONE'}
          </span>
        </div>

        <div className="relative h-12 w-full overflow-hidden rounded-xl border border-slate-700 bg-slate-950">
          <div className="pointer-events-none absolute inset-0 flex justify-between px-3 opacity-25">
            {Array.from({ length: 13 }, (_, i) => (
              <div key={i} className="h-full w-px bg-slate-400" />
            ))}
          </div>
          <div
            className="absolute top-0 bottom-0 border-x-2 border-emerald-400/70 bg-emerald-500/25"
            style={{ left: '36%', width: '28%' }}
          />
          <div
            className="absolute top-0 bottom-0 w-2 -translate-x-1/2 rounded-full bg-cyan-300 shadow-[0_0_14px_#22D3EE]"
            style={{ left: `${needle}%` }}
          />
        </div>
      </div>

      <button
        type="button"
        disabled={done}
        onClick={handleLock}
        className="w-full rounded-xl border-2 border-emerald-400/70 bg-emerald-500/25 py-3.5 font-mono text-xs font-black tracking-widest text-emerald-100 uppercase shadow-lg transition hover:bg-emerald-500/35 active:scale-[0.98] disabled:opacity-50"
      >
        {done ? 'CALIBRATED ✓' : 'PULL SHOT IN GREEN ZONE'}
      </button>
    </div>
  );
}
