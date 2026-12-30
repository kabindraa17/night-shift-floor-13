import { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, PenLine } from 'lucide-react';
import { sound } from '../../audio/SoundEngine';
import { LOG_START_MIN, handAngles, hourText, makeNightLog, minuteText, turnDial } from './puzzles/nightLog';
import { useTaskKeys } from './useTaskKeys';

interface NightLogProps {
  onComplete: () => void;
  onFail: () => void;
}

/** How long the pen is out of ink after a wrong time. */
const BLOT_MS = 1400;

const DIALS = [
  { dial: 'hour', label: 'Hour', text: hourText },
  { dial: 'minute', label: 'Minutes', text: minuteText }
] as const;

function WallClock({ min }: { min: number }) {
  const angles = handAngles(min);
  return (
    <svg
      viewBox="0 0 160 160"
      role="img"
      aria-label={`The wall clock shows ${hourText(min)}:${minuteText(min)}`}
      className="h-36 w-36 shrink-0"
    >
      <circle cx="80" cy="80" r="77" fill="#334155" stroke="#0B0F19" strokeWidth="3" />
      <circle cx="80" cy="80" r="67" fill="#F1EBDC" stroke="#0B0F19" strokeWidth="2" />
      {Array.from({ length: 60 }, (_, i) => (
        <line
          key={i}
          x1="80"
          y1="16"
          x2="80"
          y2={i % 5 === 0 ? 23 : 19}
          stroke="#1E293B"
          strokeWidth={i % 5 === 0 ? 2.4 : 1}
          transform={`rotate(${i * 6} 80 80)`}
        />
      ))}
      {Array.from({ length: 12 }, (_, i) => {
        const a = ((i + 1) * Math.PI) / 6;
        return (
          <text
            key={i}
            x={80 + Math.sin(a) * 48}
            y={85 - Math.cos(a) * 48}
            textAnchor="middle"
            fontSize="14"
            fontWeight="800"
            fontFamily="monospace"
            fill="#0F172A"
          >
            {i + 1}
          </text>
        );
      })}
      <line x1="80" y1="86" x2="80" y2="52" stroke="#0F172A" strokeWidth="7" strokeLinecap="round" transform={`rotate(${angles.hour} 80 80)`} />
      <line x1="80" y1="90" x2="80" y2="26" stroke="#9F1239" strokeWidth="3.5" strokeLinecap="round" transform={`rotate(${angles.minute} 80 80)`} />
      <circle cx="80" cy="80" r="5" fill="#0F172A" />
    </svg>
  );
}

export function NightLog({ onComplete, onFail }: NightLogProps) {
  const [{ realMin, shownMin, errorMin }] = useState(() => makeNightLog());
  const [logMin, setLogMin] = useState(LOG_START_MIN);
  const [phase, setPhase] = useState<'write' | 'blot' | 'done'>('write');
  const doneRef = useRef(false);

  const off = Math.abs(errorMin);
  const fast = errorMin > 0;

  useEffect(() => {
    if (phase !== 'blot') return;
    const id = window.setTimeout(() => setPhase('write'), BLOT_MS);
    return () => window.clearTimeout(id);
  }, [phase]);

  const turn = (dial: 'hour' | 'minute', dir: 1 | -1) => {
    if (phase === 'done') return;
    sound.play('task_click');
    setLogMin(prev => turnDial(prev, dial, dir));
  };

  const sign = () => {
    if (phase !== 'write' || doneRef.current) return;
    if (logMin !== realMin) {
      sound.play('vote_tick_urgent');
      setPhase('blot');
      onFail();
      return;
    }
    doneRef.current = true;
    sound.play('vote');
    setPhase('done');
    onComplete();
  };

  useTaskKeys((key, repeat) => {
    if (key === 'ArrowUp') turn('minute', 1);
    else if (key === 'ArrowDown') turn('minute', -1);
    else if (key === 'ArrowRight') turn('hour', 1);
    else if (key === 'ArrowLeft') turn('hour', -1);
    else if (key !== 'Enter') return false;
    else if (!repeat) sign();
    return true;
  });

  const status =
    phase === 'done'
      ? 'SIGNED IN ✓'
      : phase === 'blot'
        ? `✕ NOT THE REAL TIME. ${fast ? `TAKE ${off} MIN OFF` : `ADD ${off} MIN TO`} THE CLOCK`
        : 'WRITE THE REAL TIME, THEN SIGN';

  return (
    <div data-task="night_log" data-phase={phase} className="space-y-3">
      <div className="flex items-center justify-center gap-4 rounded-xl border-2 border-slate-700 bg-[#0A101D] p-3 shadow-inner">
        <WallClock min={shownMin} />
        <p
          data-clock-error={errorMin}
          className="max-w-36 rotate-2 rounded-sm bg-amber-200 px-3 py-3 font-mono text-xs leading-snug font-bold text-slate-900 shadow-md"
        >
          This clock runs
          <span className="block text-lg leading-tight font-black">{off} min {fast ? 'fast' : 'slow'}</span>
          <span className="mt-1 block text-[10.5px]">Log the real time. He checks.</span>
        </p>
      </div>

      <div className="rounded-xl border-2 border-amber-900/70 bg-[#EFE7D3] p-3 text-slate-900 shadow-md">
        <p
          role="status"
          className={`text-center font-mono text-[11px] font-black ${
            phase === 'done' ? 'text-emerald-800' : phase === 'blot' ? 'text-rose-800' : 'text-slate-700'
          }`}
        >
          {status}
        </p>
        <div className="mt-2 flex items-center justify-center gap-2 border-y border-slate-400/70 py-2">
          {DIALS.map(({ dial, label, text }, i) => (
            <div key={dial} className="flex items-center gap-2">
              {i === 1 && <span className="font-mono text-3xl font-black">:</span>}
              <div role="group" aria-label={label} className="flex items-center gap-1.5">
                <span data-dial={dial} className="w-11 text-center font-mono text-3xl font-black tabular-nums">
                  {text(logMin)}
                </span>
                <span className="flex flex-col gap-1">
                  {([1, -1] as const).map(dir => (
                    <button
                      key={dir}
                      type="button"
                      disabled={phase === 'done'}
                      aria-label={`${label} ${dir > 0 ? 'later' : 'earlier'}, now ${text(logMin)}`}
                      // Keeps focus off the dial, so Enter still signs after a mouse click
                      onMouseDown={e => e.preventDefault()}
                      onClick={() => turn(dial, dir)}
                      className="flex h-9 w-11 touch-manipulation items-center justify-center rounded-md border-2 border-slate-700 bg-slate-800 text-white hover:bg-slate-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 active:scale-95 disabled:opacity-50"
                    >
                      {dir > 0 ? <ChevronUp className="h-5 w-5" /> : <ChevronDown className="h-5 w-5" />}
                    </button>
                  ))}
                </span>
              </div>
            </div>
          ))}
          <span className="font-mono text-lg font-black">AM</span>
        </div>
        <button
          type="button"
          disabled={phase !== 'write'}
          onClick={sign}
          className="mt-3 inline-flex w-full touch-manipulation items-center justify-center gap-2 rounded-lg border-2 border-slate-900 bg-slate-900 py-3 font-mono text-xs font-black tracking-widest text-amber-100 hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 active:scale-[0.98] disabled:opacity-60"
        >
          <PenLine className="h-4 w-4" />
          {phase === 'done' ? 'SIGNED' : phase === 'blot' ? 'THE INK RAN...' : 'SIGN THE LOG'}
        </button>
      </div>
      <p className="text-center font-mono text-[10px] text-slate-400">
        Tap the dials, or use the arrow keys and press Enter to sign.
      </p>
    </div>
  );
}
