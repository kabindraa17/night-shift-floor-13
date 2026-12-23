import { useEffect, useRef, useState } from 'react';
import { HardDrive, Laptop, Package } from 'lucide-react';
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
    const durationMs = (minStepSec + 0.4) * 1000;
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

  // =========================================================================
  // 1. REBOOT CODE STEP 1: Metallic Security Keypad + Yellow Sticky Note
  // =========================================================================
  if (variant === 'pin' && stepIndex === 1) {
    const appendDigit = (d: string) => {
      if (enteredPin.length < 4) setEnteredPin(prev => prev + d);
    };

    return (
      <div className="space-y-3">
        <div className="relative rounded-xl border-2 border-slate-700 bg-[#070C17] p-3 text-center shadow-inner">
          {pin && (
            <div className="absolute -top-2 -right-2 rotate-3 rounded border border-amber-500/60 bg-amber-300 px-2 py-0.5 font-mono text-[10px] font-black text-slate-950 shadow-md">
              PIN: {pin}
            </div>
          )}
          <div className="font-mono text-[10px] font-bold tracking-widest text-slate-400 uppercase">
            Terminal B Security Keypad
          </div>
          <div className="mt-1 font-mono text-2xl font-black tracking-[0.45em] text-emerald-300 drop-shadow-[0_0_8px_rgba(52,211,153,0.45)]">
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
                  if (enteredPin.length === 4) onComplete(enteredPin);
                } else {
                  appendDigit(key);
                }
              }}
              className={`rounded-xl border-2 py-2.5 font-mono text-sm font-black shadow transition active:scale-95 ${
                key === 'OK'
                  ? 'border-emerald-400/70 bg-emerald-500/25 text-emerald-100 hover:bg-emerald-500/35'
                  : key === 'CLR'
                    ? 'border-rose-500/50 bg-rose-500/15 text-rose-200 hover:bg-rose-500/25'
                    : 'border-slate-700 bg-slate-800/90 text-slate-100 hover:border-cyan-400'
              }`}
            >
              {key}
            </button>
          ))}
        </div>
      </div>
    );
  }

  // =========================================================================
  // 2. DOWNLOAD / UPLOAD PACKET TRANSFER & PIN PRINT
  // =========================================================================
  return (
    <div className="space-y-4">
      {variant === 'pin' && stepIndex === 0 && (
        <div className="mx-auto max-w-xs -rotate-1 rounded-xl border-2 border-amber-500/60 bg-amber-300/95 p-3 text-center text-slate-950 shadow-xl">
          <div className="font-mono text-[10px] font-black tracking-wider uppercase">
            MEMORIZE / STICKY NOTE PIN
          </div>
          <div className="mt-0.5 font-mono text-3xl font-black tracking-[0.35em]">
            {pin ?? '----'}
          </div>
        </div>
      )}

      {/* Animated Transfer Conduit */}
      <div className="rounded-xl border-2 border-slate-700 bg-[#070C17] p-4 shadow-inner">
        <div className="mb-3 flex items-center justify-between gap-2 px-2">
          <div className="flex flex-col items-center gap-1 text-cyan-300">
            <Laptop className="h-7 w-7" />
            <span className="font-mono text-[9px] font-bold text-slate-400">
              {stepIndex === 0 ? 'LOCAL' : 'PACKET'}
            </span>
          </div>

          <div className="relative flex-1 px-2">
            <div className="h-1.5 w-full rounded-full bg-slate-800" />
            {started && !done && (
              <div
                style={{ left: `${pct}%` }}
                className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-md border border-cyan-300 bg-cyan-500/30 p-1 text-cyan-200 shadow-[0_0_12px_#22D3EE]"
              >
                <Package className="h-3.5 w-3.5" />
              </div>
            )}
          </div>

          <div className="flex flex-col items-center gap-1 text-emerald-300">
            <HardDrive className="h-7 w-7" />
            <span className="font-mono text-[9px] font-bold text-slate-400">
              {stepIndex === 0 ? 'DEVICE' : 'MAINFRAME'}
            </span>
          </div>
        </div>

        <div className="mb-1.5 flex items-center justify-between font-mono text-[11px] font-bold">
          <span className="text-slate-300">
            {done
              ? 'TRANSFER COMPLETE ✓'
              : started
                ? stepIndex === 0
                  ? 'DOWNLOADING...'
                  : 'UPLOADING...'
                : 'READY TO TRANSFER'}
          </span>
          <span className="text-cyan-300">{Math.round(pct)}%</span>
        </div>
        <div className="h-3.5 w-full overflow-hidden rounded-full border border-slate-800 bg-slate-950">
          <div
            className="h-full bg-gradient-to-r from-cyan-500 via-emerald-400 to-teal-300 transition-[width] duration-75"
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
          className="w-full rounded-xl border-2 border-cyan-400/70 bg-cyan-500/25 py-3.5 font-mono text-xs font-black tracking-widest text-cyan-100 uppercase shadow-lg transition hover:bg-cyan-500/35 active:scale-[0.98]"
        >
          {stepIndex === 0 ? 'DOWNLOAD DATA' : 'UPLOAD DATA'}
        </button>
      )}
    </div>
  );
}
