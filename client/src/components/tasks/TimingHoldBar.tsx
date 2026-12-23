import { useEffect, useRef, useState } from 'react';
import { sound } from '../../audio/SoundEngine';

interface TimingHoldBarProps {
  variant: string;
  minStepSec: number;
  onComplete: () => void;
}

export function TimingHoldBar({ variant, minStepSec, onComplete }: TimingHoldBarProps) {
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
    const durationMs = (minStepSec + 0.5) * 1000;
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
      const pos = 50 + Math.sin(t * 3.1) * 46;
      needleRef.current = pos;
      setNeedle(pos);
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [variant, done]);

  if (variant === 'hold') {
    return (
      <div className="space-y-4">
        <div className="rounded-xl border border-night-border bg-night-bg p-4">
          <div className="mb-2 flex items-center justify-between font-mono text-xs font-bold">
            <span className="text-slate-300">{holding ? 'PROCESSING...' : 'HOLD TO ENGAGE'}</span>
            <span className="text-cyan-300">{Math.round(holdPct)}%</span>
          </div>
          <div className="h-4 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className="h-full bg-gradient-to-r from-cyan-500 to-emerald-400 transition-[width] duration-75"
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
          className="w-full rounded-xl border border-cyan-400/60 bg-cyan-500/20 py-3 font-mono text-xs font-black tracking-widest text-cyan-100 uppercase transition active:scale-[0.98] disabled:opacity-50"
        >
          {done ? 'COMPLETE' : holding ? 'HOLDING...' : 'PRESS & HOLD'}
        </button>
      </div>
    );
  }

  // Timing mode: 3 hits in green zone (38..62%)
  const handleLock = () => {
    if (done) return;
    sound.play('task_click');
    const pos = needleRef.current;
    if (pos >= 38 && pos <= 62) {
      const next = hits + 1;
      setHits(next);
      setFeedback('LOCKED!');
      if (next >= 3) finish();
    } else {
      setFeedback('MISSED — TRY AGAIN');
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-night-border bg-night-bg p-4">
        <div className="mb-2 flex items-center justify-between font-mono text-xs font-bold">
          <span className="text-slate-300">CALIBRATION HITS: {hits}/3</span>
          {feedback && (
            <span className={feedback.startsWith('LOCKED') ? 'text-emerald-300' : 'text-rose-300'}>
              {feedback}
            </span>
          )}
        </div>

        <div className="relative h-8 w-full overflow-hidden rounded-lg bg-slate-900">
          {/* Green target band 38%..62% */}
          <div
            className="absolute top-0 bottom-0 bg-emerald-500/35"
            style={{ left: '38%', width: '24%' }}
          />
          <div
            className="absolute top-0 bottom-0 w-1.5 -translate-x-1/2 rounded bg-cyan-300 shadow-[0_0_10px_#22D3EE]"
            style={{ left: `${needle}%` }}
          />
        </div>
      </div>

      <button
        type="button"
        disabled={done}
        onClick={handleLock}
        className="w-full rounded-xl border border-emerald-400/60 bg-emerald-500/20 py-3 font-mono text-xs font-black tracking-widest text-emerald-100 uppercase transition hover:bg-emerald-500/30 disabled:opacity-50"
      >
        {done ? 'CALIBRATED' : 'LOCK IN GREEN ZONE'}
      </button>
    </div>
  );
}
