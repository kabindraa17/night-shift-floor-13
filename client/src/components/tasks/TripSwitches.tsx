import { useRef, useState } from 'react';
import { Lightbulb, RotateCcw } from 'lucide-react';
import { sound } from '../../audio/SoundEngine';
import { PANELS, fewestFlips, flipSwitch, makePanel, neighboursOf } from './puzzles/tripSwitches';
import { useTaskKeys } from './useTaskKeys';

interface TripSwitchesProps {
  stepIndex: number;
  onComplete: () => void;
}

export function TripSwitches({ stepIndex, onComplete }: TripSwitchesProps) {
  const shape = PANELS[stepIndex % PANELS.length];
  const [start] = useState(() => makePanel(shape));
  const [on, setOn] = useState<readonly boolean[]>(start);
  const [flips, setFlips] = useState(0);
  const [pointedAt, setPointedAt] = useState<number | null>(null);
  const [hint, setHint] = useState<number | null>(null);
  const onRef = useRef<readonly boolean[]>(start);
  const doneRef = useRef(false);

  const lit = on.filter(Boolean).length;
  const done = lit === on.length;
  // Help turns up once someone is clearly stuck, so nobody has to walk away from a panel
  const canHint = !done && flips >= shape.flips * 2;
  const linked = pointedAt === null || done ? [] : neighboursOf(shape, pointedAt);

  const show = (next: readonly boolean[]) => {
    onRef.current = next;
    setOn(next);
    setHint(null);
  };

  const flip = (i: number) => {
    if (doneRef.current || i >= onRef.current.length) return;
    sound.play('task_click');
    const next = flipSwitch(shape, onRef.current, i);
    show(next);
    setFlips(n => n + 1);
    if (!next.every(Boolean)) return;
    doneRef.current = true;
    sound.play('power_restore');
    onComplete();
  };

  useTaskKeys((key, repeat) => {
    const i = '123456789'.indexOf(key);
    if (key.length !== 1 || i < 0) return false;
    if (!repeat) flip(i);
    return true;
  });

  return (
    <div data-task="switches" data-cols={shape.cols} data-done={done} className="space-y-3">
      <div className="rounded-xl border-2 border-slate-700 bg-[#0A101D] p-3 shadow-inner">
        <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 font-mono text-[11px] font-black">
          <span role="status" className={done ? 'text-emerald-300' : 'text-amber-200'}>
            {done ? 'ALL SWITCHES ON ✓' : 'TURN EVERY SWITCH ON'}
          </span>
          <span className="text-slate-300">
            {lit}/{on.length} ON
          </span>
        </div>
        <p className="mt-2 text-center text-xs text-slate-300">
          Old wiring: each switch also flips the ones joined to it.
        </p>

        <div
          className="mt-3 grid gap-3"
          style={{ gridTemplateColumns: `repeat(${shape.cols}, minmax(0, 1fr))` }}
          onPointerLeave={() => setPointedAt(null)}
        >
          {on.map((isOn, i) => {
            const isLinked = linked.includes(i);
            const joins = neighboursOf(shape, i);
            return (
              <button
                key={i}
                type="button"
                data-on={isOn}
                data-hint={hint === i}
                aria-pressed={isOn}
                aria-label={`Switch ${i + 1}, ${isOn ? 'on' : 'off'}. Also flips ${joins.map(j => j + 1).join(', ')}${hint === i ? '. Try this one' : ''}`}
                aria-disabled={done}
                onPointerEnter={e => e.pointerType === 'mouse' && setPointedAt(i)}
                onFocus={() => setPointedAt(i)}
                onBlur={() => setPointedAt(null)}
                onClick={() => flip(i)}
                className={`relative flex h-20 touch-manipulation items-center justify-center gap-2 rounded-lg border-2 font-mono select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
                  hint === i
                    ? 'border-white bg-slate-700'
                    : isLinked
                      ? 'border-dashed border-cyan-300 bg-slate-800'
                      : isOn
                        ? 'border-emerald-500/70 bg-emerald-950'
                        : 'border-slate-600 bg-slate-900'
                }`}
              >
                {/* Bars that show which switches are joined */}
                {joins.includes(i + 1) && <span className="absolute top-1/2 -right-[14px] h-1.5 w-3 -translate-y-1/2 bg-slate-500" />}
                {joins.includes(i + shape.cols) && <span className="absolute -bottom-[14px] left-1/2 h-3 w-1.5 -translate-x-1/2 bg-slate-500" />}
                <span className="absolute top-0.5 left-1.5 text-[10px] font-black text-slate-400">{i + 1}</span>
                <span className="relative h-12 w-6 rounded-md border-2 border-slate-500 bg-slate-950">
                  <span
                    className={`absolute inset-x-0.5 h-5 rounded-sm transition-[top] duration-100 ${isOn ? 'top-0.5 bg-emerald-400' : 'top-[22px] bg-slate-400'}`}
                  />
                </span>
                <span className={`w-6 text-[11px] font-black ${isOn ? 'text-emerald-300' : 'text-slate-300'}`}>
                  {isOn ? 'ON' : 'OFF'}
                </span>
                {hint === i && (
                  <span className="absolute -top-2.5 rounded bg-white px-1.5 text-[10px] font-black text-slate-950">TRY THIS</span>
                )}
              </button>
            );
          })}
        </div>

        <div className="mt-3 flex items-center justify-between gap-2 font-mono text-[10.5px] font-bold">
          <span className="whitespace-nowrap text-slate-300">
            FLIPS {flips} <span className="text-slate-400">(BEST {shape.flips})</span>
          </span>
          <span className="flex gap-1.5">
            {canHint && (
              <button
                type="button"
                onClick={() => setHint(fewestFlips(shape, onRef.current)?.[0] ?? null)}
                className="inline-flex h-9 touch-manipulation items-center gap-1 rounded-lg whitespace-nowrap border border-amber-400/70 bg-amber-500/15 px-2.5 text-amber-200 focus-visible:outline-2 focus-visible:outline-white"
              >
                <Lightbulb className="h-3.5 w-3.5" />
                HINT
              </button>
            )}
            <button
              type="button"
              disabled={done || on === start}
              onClick={() => {
                sound.play('task_click');
                show(start);
              }}
              className="inline-flex h-9 touch-manipulation items-center gap-1 rounded-lg whitespace-nowrap border border-slate-600 bg-slate-900 px-2.5 text-slate-200 focus-visible:outline-2 focus-visible:outline-white disabled:opacity-40"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              UNDO ALL
            </button>
          </span>
        </div>
      </div>
      <p className="text-center font-mono text-[10px] text-slate-400">Tap the switches or press 1 to {on.length}.</p>
    </div>
  );
}
