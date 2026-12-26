import { useEffect, useRef, useState } from 'react';
import { RadioTower } from 'lucide-react';
import { sound } from '../../audio/SoundEngine';

interface WaveTunerProps {
  onComplete: () => void;
}

interface Wave {
  freq: number;
  amp: number;
}

const FREQ = { min: 1, max: 6, step: 0.1, tolerance: 0.15 } as const;
const AMP = { min: 10, max: 100, step: 2, tolerance: 5 } as const;
const HOLD_MS = 1000;
const CANVAS_W = 380;
const CANVAS_H = 130;

/** Picks a target clear of the slider ends and of the starting position, so it always needs tuning. */
function makePuzzle(): { target: Wave; start: Wave } {
  const target = {
    freq: Math.round((1.8 + Math.random() * 3.6) * 10) / 10,
    amp: 30 + Math.floor(Math.random() * 31) * 2
  };
  return {
    target,
    start: {
      freq: target.freq > 3.5 ? FREQ.min : FREQ.max,
      amp: target.amp > 60 ? AMP.min : AMP.max
    }
  };
}

function traceWave(ctx: CanvasRenderingContext2D, wave: Wave, phase: number, noise: number): void {
  const mid = CANVAS_H / 2;
  ctx.beginPath();
  for (let x = 0; x <= CANVAS_W; x += 3) {
    const y =
      mid +
      Math.sin((x / CANVAS_W) * wave.freq * Math.PI * 2 + phase) * (wave.amp / 100) * (mid - 10) +
      (Math.random() - 0.5) * noise;
    if (x === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
}

export function WaveTuner({ onComplete }: WaveTunerProps) {
  const [{ target, start }] = useState(makePuzzle);
  const [wave, setWave] = useState<Wave>(start);
  const [lockPct, setLockPct] = useState(0);
  const [done, setDone] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const waveRef = useRef(wave);
  waveRef.current = wave;
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const freqOk = Math.abs(wave.freq - target.freq) <= FREQ.tolerance;
  const ampOk = Math.abs(wave.amp - target.amp) <= AMP.tolerance;
  const matched = freqOk && ampOk;

  // Lock-on: hold the match for a second, lose it quickly when drifting off
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    let heldMs = 0;
    let finished = false;
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const frame = (now: number) => {
      const dt = Math.min(100, now - last);
      last = now;
      const cur = waveRef.current;
      const freqErr = Math.abs(cur.freq - target.freq);
      const ampErr = Math.abs(cur.amp - target.amp);

      if (!finished) {
        const onSignal = freqErr <= FREQ.tolerance && ampErr <= AMP.tolerance;
        heldMs = onSignal ? Math.min(HOLD_MS, heldMs + dt) : Math.max(0, heldMs - dt * 2);
        setLockPct(Math.round((heldMs / HOLD_MS) * 100));
        if (heldMs >= HOLD_MS) {
          finished = true;
          setDone(true);
          sound.play('vote');
          onCompleteRef.current();
        }
      }

      const ctx = canvasRef.current?.getContext('2d');
      if (ctx) {
        const mismatch = Math.min(1, freqErr / 2.5 + ampErr / 90);
        const staticLevel = finished ? 0 : mismatch * 0.75 + (1 - heldMs / HOLD_MS) * 0.25;
        const phase = calm ? 0 : now / 420;

        ctx.fillStyle = '#050A14';
        ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.12)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let x = 0; x <= CANVAS_W; x += 38) {
          ctx.moveTo(x, 0);
          ctx.lineTo(x, CANVAS_H);
        }
        ctx.moveTo(0, CANVAS_H / 2);
        ctx.lineTo(CANVAS_W, CANVAS_H / 2);
        ctx.stroke();

        ctx.fillStyle = 'rgba(203, 213, 225, 0.3)';
        for (let i = 0; i < staticLevel * (calm ? 60 : 200); i++) {
          ctx.fillRect(Math.random() * CANVAS_W, Math.random() * CANVAS_H, 2, 2);
        }

        // Target: thick dashed. Player: thin solid. Distinguishable without color.
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.85)';
        ctx.lineWidth = 6;
        ctx.setLineDash([12, 9]);
        traceWave(ctx, target, phase, 0);
        ctx.setLineDash([]);
        ctx.strokeStyle = finished ? '#34D399' : '#67E8F9';
        ctx.lineWidth = 2.5;
        traceWave(ctx, cur, phase, calm ? 0 : staticLevel * 7);
      }

      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [target]);

  const sliders = [
    { key: 'freq' as const, label: 'FREQUENCY', cfg: FREQ, ok: freqOk, text: `${wave.freq.toFixed(1)} kHz` },
    { key: 'amp' as const, label: 'AMPLITUDE', cfg: AMP, ok: ampOk, text: `${wave.amp}%` }
  ];

  return (
    <div data-task="tune" className="space-y-3">
      <div className="rounded-xl border-2 border-slate-700 bg-[#070C17] p-3 shadow-inner">
        <div className="mb-2 flex items-center justify-between font-mono text-[11px] font-bold">
          <span className="inline-flex items-center gap-1.5 text-cyan-300">
            <RadioTower className="h-4 w-4" />
            NIGHT INTERCOM
          </span>
          <span role="status" className={done || matched ? 'text-emerald-300' : 'text-amber-300'}>
            {done ? 'STATIC CLEARED ✓' : matched ? 'HOLD THE SIGNAL...' : 'STATIC ON THE LINE'}
          </span>
        </div>

        <canvas
          ref={canvasRef}
          width={CANVAS_W}
          height={CANVAS_H}
          role="img"
          aria-label="Your wave drawn over the target wave"
          className="block w-full rounded-lg border border-slate-800"
        />
        <div className="mt-1.5 flex justify-center gap-5 font-mono text-[9.5px] font-bold text-slate-300">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-7 border-t-4 border-dashed border-amber-400" />
            TARGET
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-7 border-t-2 border-cyan-300" />
            YOU
          </span>
        </div>

        <div className="mt-3 space-y-2.5">
          {sliders.map(s => (
            <label key={s.key} className="block font-mono text-[10.5px] font-bold text-slate-300">
              <span className="flex items-center justify-between">
                <span>
                  {s.label} <span className="text-slate-400">{s.text}</span>
                </span>
                <span className={s.ok ? 'text-emerald-300' : 'text-slate-400'}>{s.ok ? 'TUNED ✓' : 'OFF'}</span>
              </span>
              <input
                type="range"
                aria-label={s.label}
                aria-valuetext={`${s.text}, ${s.ok ? 'tuned' : 'off'}`}
                min={s.cfg.min}
                max={s.cfg.max}
                step={s.cfg.step}
                value={wave[s.key]}
                disabled={done}
                onChange={e => {
                  const value = Number(e.target.value);
                  setWave(prev => ({ ...prev, [s.key]: value }));
                }}
                // Arrows adjust the focused slider; without this the game reads them as walking away
                onKeyDown={e => {
                  if (e.key.startsWith('Arrow')) e.stopPropagation();
                }}
                className="mt-1 h-6 w-full touch-none accent-cyan-400"
              />
            </label>
          ))}
        </div>

        <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full border border-slate-800 bg-slate-950">
          <div
            className="h-full bg-gradient-to-r from-cyan-400 to-emerald-400"
            style={{ width: `${lockPct}%` }}
          />
        </div>
      </div>
      <p className="text-center font-mono text-[10px] text-slate-400">
        Drag the sliders, or focus one and use the arrow keys.
      </p>
    </div>
  );
}
