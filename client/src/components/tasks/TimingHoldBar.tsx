import { useEffect, useRef, useState } from 'react';
import { sound } from '../../audio/SoundEngine';

interface TimingHoldBarProps {
  variant: string;
  taskType?: string;
  minStepSec: number;
  onComplete: () => void;
}

export function TimingHoldBar({ variant, taskType, minStepSec, onComplete }: TimingHoldBarProps) {
  const [done, setDone] = useState(false);

  // Hold mode state
  const [holding, setHolding] = useState(false);
  const [holdPct, setHoldPct] = useState(0);

  // Timing mode state
  const [needle, setNeedle] = useState(0);
  const [hits, setHits] = useState(0);
  const [feedback, setFeedback] = useState<string | null>(null);
  const needleRef = useRef(0);
  const doneRef = useRef(false);

  const finish = () => {
    if (doneRef.current) return;
    doneRef.current = true;
    setDone(true);
    onComplete();
  };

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
        setHoldPct(prev => {
          const next = Math.min(100, prev + (dt / durationMs) * 100);
          if (next >= 100) finish();
          return next;
        });
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [variant, holding, done, minStepSec]);

  // Timing mode RAF loop
  useEffect(() => {
    if (variant === 'hold' || done) return;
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
  }, [variant, done]);

  // =========================================================================
  // 1. HOLD TASKS (Bespoke Live Animated Machine Scenes)
  // =========================================================================
  if (variant === 'hold') {
    const isShred = taskType === 'doc_shred';
    const isFuse = taskType === 'fuse_align';
    const isScan = taskType === 'clinic_scan';

    return (
      <div className="space-y-4">
        {/* Live Visual Machine Viewport */}
        <div className="relative overflow-hidden rounded-xl border-2 border-slate-700 bg-[#070C17] p-4 shadow-inner">
          {isShred ? (
            <div className="flex flex-col items-center">
              <div className="relative h-24 w-36 overflow-hidden rounded-t-lg border border-slate-700 bg-slate-900">
                {/* Paper feeding downward into shredder */}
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
            // Server Ping diagnostic blades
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

          {/* Charge Progress Strip */}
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
          onPointerDown={() => {
            sound.play('task_click');
            setHolding(true);
          }}
          onPointerUp={() => setHolding(false)}
          onPointerLeave={() => setHolding(false)}
          onPointerCancel={() => setHolding(false)}
          className="w-full touch-none rounded-xl border-2 border-cyan-400/70 bg-gradient-to-b from-cyan-500/30 to-cyan-600/20 py-3.5 font-mono text-xs font-black tracking-widest text-cyan-100 uppercase shadow-lg transition active:scale-[0.98] disabled:opacity-50"
        >
          {done ? 'VERIFIED ✓' : holding ? `ENGAGING... ${Math.round(holdPct)}%` : 'PRESS & HOLD TO ENGAGE'}
        </button>
      </div>
    );
  }

  // =========================================================================
  // 2. TIMING CALIBRATION GAUGE (3 Status Bulbs + Glowing Oscilloscope)
  // =========================================================================
  const handleLock = () => {
    if (done) return;
    sound.play('task_click');
    const pos = needleRef.current;
    if (pos >= 36 && pos <= 64) {
      const next = hits + 1;
      setHits(next);
      setFeedback('SIGNAL LOCKED ✓');
      if (next >= 3) finish();
    } else {
      setFeedback('OFF TARGET — TRY AGAIN');
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl border-2 border-slate-700 bg-[#070C17] p-4 shadow-inner">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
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
              {hits}/3 LOCKED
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

        <div className="relative h-12 w-full overflow-hidden rounded-xl border border-slate-700 bg-slate-950">
          {/* Scale tick marks */}
          <div className="pointer-events-none absolute inset-0 flex justify-between px-3 opacity-25">
            {Array.from({ length: 13 }, (_, i) => (
              <div key={i} className="h-full w-px bg-slate-400" />
            ))}
          </div>
          {/* Optimal green zone 36%..64% */}
          <div
            className="absolute top-0 bottom-0 border-x-2 border-emerald-400/70 bg-emerald-500/25"
            style={{ left: '36%', width: '28%' }}
          />
          {/* Glowing oscillating indicator needle */}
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
        {done ? 'CALIBRATED ✓' : 'TAP TO LOCK IN GREEN BAND'}
      </button>
    </div>
  );
}
