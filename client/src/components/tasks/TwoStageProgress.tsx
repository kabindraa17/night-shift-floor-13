import { useEffect, useRef, useState } from 'react';
import { sound } from '../../audio/SoundEngine';

interface TwoStageProgressProps {
  variant: string;
  stepIndex: number;
  pin: string | null;
  minStepSec: number;
  onComplete: (pin?: string) => void;
}

export function TwoStageProgress({
  variant,
  stepIndex,
  pin,
  minStepSec,
  onComplete
}: TwoStageProgressProps) {
  const [pct, setPct] = useState(0);
  const [started, setStarted] = useState(variant === 'pin' && stepIndex === 0);
  const [done, setDone] = useState(false);
  const [enteredPin, setEnteredPin] = useState('');
  const doneRef = useRef(false);

  const finish = (code?: string) => {
    if (doneRef.current) return;
    doneRef.current = true;
    setDone(true);
    onComplete(code);
  };

  useEffect(() => {
    if (variant === 'pin' && stepIndex === 1) return;
    if (!started || done) return;
    const durationMs = (minStepSec + 0.5) * 1000;
    const startMs = performance.now();
    let raf = 0;

    const tick = (now: number) => {
      const p = Math.min(100, ((now - startMs) / durationMs) * 100);
      setPct(p);
      if (p >= 100) {
        finish();
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [variant, stepIndex, started, done, minStepSec]);

  // Reboot Code Step 1: 4-Digit PIN Keypad
  if (variant === 'pin' && stepIndex === 1) {
    const appendDigit = (d: string) => {
      if (enteredPin.length < 4) setEnteredPin(prev => prev + d);
    };

    return (
      <div className="space-y-3">
        <div className="rounded-xl border border-cyan-500/35 bg-night-bg p-3 text-center">
          <div className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
            Terminal B Security Keypad {pin ? `(Note: ${pin})` : ''}
          </div>
          <div className="mt-1 font-mono text-2xl font-black tracking-[0.45em] text-cyan-200">
            {enteredPin.padEnd(4, '•')}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'CLR', '0', 'OK'].map(key => (
            <button
              key={key}
              type="button"
              onClick={() => {
                sound.play('task_click');
                if (key === 'CLR') {
                  setEnteredPin('');
                } else if (key === 'OK') {
                  if (enteredPin.length === 4) {
                    onComplete(enteredPin);
                  }
                } else {
                  appendDigit(key);
                }
              }}
              className={`rounded-xl border py-2.5 font-mono text-sm font-black transition ${
                key === 'OK'
                  ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-100 hover:bg-emerald-500/30'
                  : key === 'CLR'
                    ? 'border-rose-500/45 bg-rose-500/15 text-rose-200 hover:bg-rose-500/25'
                    : 'border-night-border bg-night-panel-2 text-slate-100 hover:border-cyan-400'
              }`}
            >
              {key}
            </button>
          ))}
        </div>
      </div>
    );
  }

  // Reboot Code Step 0 (Read PIN) or Transfer Step 0/1
  return (
    <div className="space-y-4">
      {variant === 'pin' && stepIndex === 0 && (
        <div className="rounded-xl border border-amber-400/45 bg-amber-500/10 p-3 text-center">
          <div className="font-mono text-[10px] uppercase tracking-wider text-amber-300">
            Generated Reboot PIN (Enter at Terminal B)
          </div>
          <div className="mt-1 font-mono text-3xl font-black tracking-[0.35em] text-amber-100">
            {pin ?? '----'}
          </div>
        </div>
      )}

      <div className="rounded-xl border border-night-border bg-night-bg p-4">
        <div className="mb-2 flex items-center justify-between font-mono text-xs font-bold">
          <span className="text-slate-300">
            {done
              ? 'STAGE VERIFIED'
              : started
                ? stepIndex === 0
                  ? 'ACQUIRING PACKET...'
                  : 'UPLOADING PACKET...'
                : 'READY TO INITIATE'}
          </span>
          <span className="text-cyan-300">{Math.round(pct)}%</span>
        </div>
        <div className="h-3.5 w-full overflow-hidden rounded-full bg-slate-800">
          <div
            className="h-full bg-gradient-to-r from-cyan-500 to-emerald-400 transition-[width] duration-75"
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>

      {!started && (
        <button
          type="button"
          onClick={() => {
            sound.play('task_click');
            setStarted(true);
          }}
          className="w-full rounded-xl border border-cyan-400/60 bg-cyan-500/20 py-3 font-mono text-xs font-black tracking-widest text-cyan-100 uppercase transition hover:bg-cyan-500/30"
        >
          {stepIndex === 0 ? 'BEGIN STAGE 1' : 'BEGIN STAGE 2'}
        </button>
      )}
    </div>
  );
}
