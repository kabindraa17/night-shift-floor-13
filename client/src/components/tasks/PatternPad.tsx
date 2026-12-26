import { useCallback, useEffect, useRef, useState } from 'react';
import { Eye, Fingerprint, Key, Lock, Moon, Shield, Star, Zap } from 'lucide-react';
import { sound } from '../../audio/SoundEngine';

interface PatternPadProps {
  onComplete: () => void;
  onFail: () => void;
}

type PadPhase = 'watch' | 'repeat' | 'mistake' | 'round_clear' | 'done';

const PADS = [
  { label: 'KEY', Icon: Key, idle: 'border-cyan-500/50 text-cyan-300', lit: 'bg-cyan-400' },
  { label: 'MOON', Icon: Moon, idle: 'border-violet-500/50 text-violet-300', lit: 'bg-violet-400' },
  { label: 'BOLT', Icon: Zap, idle: 'border-amber-500/50 text-amber-300', lit: 'bg-amber-400' },
  { label: 'STAR', Icon: Star, idle: 'border-rose-500/50 text-rose-300', lit: 'bg-rose-400' },
  { label: 'LOCK', Icon: Lock, idle: 'border-emerald-500/50 text-emerald-300', lit: 'bg-emerald-400' },
  { label: 'SHIELD', Icon: Shield, idle: 'border-sky-500/50 text-sky-300', lit: 'bg-sky-400' }
] as const;

const FIRST_ROUND_LENGTH = 3;
const ROUNDS = 3;

const LEAD_IN_MS = 550;
const LIT_MS = 340;
const GAP_MS = 170;
const RESULT_MS = 750;

/** Random pads, never the same one twice in a row so every flash reads as its own step. */
function makeSequence(length: number): number[] {
  const seq: number[] = [];
  while (seq.length < length) {
    const next = Math.floor(Math.random() * PADS.length);
    if (next !== seq[seq.length - 1]) seq.push(next);
  }
  return seq;
}

export function PatternPad({ onComplete, onFail }: PatternPadProps) {
  const [sequence] = useState(() => makeSequence(FIRST_ROUND_LENGTH + ROUNDS - 1));
  const [round, setRound] = useState(0);
  const [phase, setPhase] = useState<PadPhase>('watch');
  const [litPad, setLitPad] = useState<number | null>(null);
  const [entered, setEntered] = useState(0);
  const enteredRef = useRef(0);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;
  const onFailRef = useRef(onFail);
  onFailRef.current = onFail;

  const length = FIRST_ROUND_LENGTH + round;

  // Play back this round's sequence, then hand control to the player
  useEffect(() => {
    if (phase !== 'watch') return;
    const timers: number[] = [];
    enteredRef.current = 0;
    setEntered(0);
    setLitPad(null);
    for (let i = 0; i < length; i++) {
      const at = LEAD_IN_MS + i * (LIT_MS + GAP_MS);
      timers.push(
        window.setTimeout(() => {
          sound.play('vote_tick');
          setLitPad(sequence[i]);
        }, at),
        window.setTimeout(() => setLitPad(null), at + LIT_MS)
      );
    }
    timers.push(window.setTimeout(() => setPhase('repeat'), LEAD_IN_MS + length * (LIT_MS + GAP_MS)));
    return () => timers.forEach(id => window.clearTimeout(id));
  }, [phase, length, sequence]);

  // Show the result briefly, then replay (after a mistake) or grow the sequence
  useEffect(() => {
    if (phase !== 'mistake' && phase !== 'round_clear') return;
    const id = window.setTimeout(() => {
      if (phase === 'round_clear') setRound(r => r + 1);
      setPhase('watch');
    }, RESULT_MS);
    return () => window.clearTimeout(id);
  }, [phase]);

  // Pressed-pad flash during the player's turn
  useEffect(() => {
    if (phase === 'watch' || litPad === null) return;
    const id = window.setTimeout(() => setLitPad(null), 160);
    return () => window.clearTimeout(id);
  }, [phase, litPad, entered]);

  const press = useCallback(
    (pad: number) => {
      if (phase !== 'repeat' || enteredRef.current >= length) return;
      setLitPad(pad);
      if (pad !== sequence[enteredRef.current]) {
        enteredRef.current = length; // Swallow further presses until the replay
        sound.play('vote_tick_urgent');
        onFailRef.current();
        setPhase('mistake');
        return;
      }
      sound.play('task_click');
      enteredRef.current += 1;
      setEntered(enteredRef.current);
      if (enteredRef.current < length) return;
      if (round + 1 >= ROUNDS) {
        setPhase('done');
        onCompleteRef.current();
      } else {
        sound.play('vote');
        setPhase('round_clear');
      }
    },
    [phase, length, round, sequence]
  );

  // Number keys 1-6 (captured so they never reach gameplay hotkeys)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const pad = '123456'.indexOf(e.key);
      if (e.key.length !== 1 || pad < 0) return;
      e.preventDefault();
      e.stopPropagation();
      if (!e.repeat) press(pad);
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [press]);

  const status =
    phase === 'watch'
      ? 'WATCH THE SEQUENCE...'
      : phase === 'repeat'
        ? 'YOUR TURN: REPEAT IT'
        : phase === 'mistake'
          ? '✕ WRONG PAD. WATCH AGAIN'
          : phase === 'round_clear'
            ? 'ROUND CLEAR ✓'
            : 'ACCESS GRANTED ✓';
  const statusColor =
    phase === 'mistake'
      ? 'text-rose-300'
      : phase === 'round_clear' || phase === 'done'
        ? 'text-emerald-300'
        : phase === 'repeat'
          ? 'text-cyan-200'
          : 'text-amber-200';

  return (
    <div data-task="pattern" data-phase={phase} data-round={round} className="space-y-3">
      <div className="rounded-xl border-2 border-slate-700 bg-[#0A101D] p-3 shadow-inner">
        <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950 px-3 py-2">
          <span
            role="status"
            className={`inline-flex items-center gap-1.5 font-mono text-[11px] font-black tracking-wider ${statusColor}`}
          >
            {phase === 'watch' ? <Eye className="h-4 w-4" /> : <Fingerprint className="h-4 w-4" />}
            {status}
          </span>
          <span className="font-mono text-[10px] font-bold text-slate-400">
            ROUND {round + 1}/{ROUNDS}
          </span>
        </div>

        <div className="mt-2.5 flex justify-center gap-1.5" aria-label={`${entered} of ${length} entered`}>
          {Array.from({ length }, (_, i) => (
            <span
              key={i}
              className={`h-2 w-6 rounded-full border ${
                i < entered ? 'border-emerald-300 bg-emerald-400' : 'border-slate-600 bg-slate-900'
              }`}
            />
          ))}
        </div>

        <div className="mt-3 grid grid-cols-3 gap-2.5">
          {PADS.map(({ label, Icon, idle, lit }, i) => {
            const isLit = litPad === i;
            return (
              <button
                key={label}
                type="button"
                data-lit={isLit}
                aria-label={`Pad ${i + 1}, ${label.toLowerCase()}`}
                aria-disabled={phase !== 'repeat'}
                onClick={() => press(i)}
                className={`relative flex h-20 touch-manipulation flex-col items-center justify-center gap-1 rounded-xl border-2 font-mono select-none focus-visible:outline-2 focus-visible:outline-white ${
                  isLit
                    ? `${lit} scale-105 border-white text-slate-950 shadow-[0_0_22px_rgba(255,255,255,0.5)]`
                    : `${idle} bg-slate-900 ${phase === 'repeat' ? 'cursor-pointer hover:bg-slate-800' : 'cursor-default'}`
                }`}
              >
                <span className="absolute top-1 left-2 text-[10px] font-black opacity-70">{i + 1}</span>
                <Icon className="h-7 w-7" strokeWidth={isLit ? 3 : 2} />
                <span className="text-[9.5px] font-black tracking-wider">{label}</span>
              </button>
            );
          })}
        </div>
      </div>
      <p className="text-center font-mono text-[10px] text-slate-400">Tap the pads or press 1 to 6.</p>
    </div>
  );
}
