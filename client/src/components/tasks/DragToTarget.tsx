import { useState } from 'react';
import { Check } from 'lucide-react';
import { sound } from '../../audio/SoundEngine';

interface DragToTargetProps {
  variant: string;
  onComplete: () => void;
}

const WIRE_COLORS = [
  { id: 'cyan', label: 'DATA', hex: '#06B6D4' },
  { id: 'amber', label: 'PWR', hex: '#F59E0B' },
  { id: 'rose', label: 'SYNC', hex: '#F43F5E' }
] as const;

const SORT_ITEMS = [
  { id: 'hr', label: 'HR Dossier', bin: 'HR', color: '#38BDF8' },
  { id: 'ops', label: 'Ops Memo', bin: 'OPS', color: '#F59E0B' },
  { id: 'sec', label: 'Sec Audit', bin: 'SEC', color: '#10B981' }
] as const;

export function DragToTarget({ variant, onComplete }: DragToTargetProps) {
  const [done, setDone] = useState(false);

  // Swipe state
  const [swipeVal, setSwipeVal] = useState(0);

  // Wires state
  const [selectedLeft, setSelectedLeft] = useState<string | null>(null);
  const [matchedWires, setMatchedWires] = useState<string[]>([]);

  // Clear state (printer jam / vent debris)
  const [cleared, setCleared] = useState<number[]>([]);

  // Sort state
  const [sortIdx, setSortIdx] = useState(0);

  const finish = () => {
    if (done) return;
    setDone(true);
    onComplete();
  };

  if (variant === 'swipe') {
    return (
      <div className="space-y-4">
        <div className="rounded-xl border border-cyan-500/30 bg-night-bg p-4 text-center">
          <div className="font-mono text-xs font-bold text-cyan-300">
            SLIDE KEYCARD FROM LEFT TO RIGHT
          </div>
          <input
            type="range"
            min={0}
            max={100}
            value={swipeVal}
            disabled={done}
            onChange={e => {
              const v = Number(e.target.value);
              setSwipeVal(v);
              if (v >= 96) {
                sound.play('task_click');
                finish();
              }
            }}
            className="mt-4 h-3 w-full cursor-pointer accent-cyan-400"
          />
          <div className="mt-2 flex justify-between font-mono text-[10px] text-slate-400">
            <span>INSERT</span>
            <span>{done ? 'BADGE ACCEPTED' : `${swipeVal}%`}</span>
            <span>READ</span>
          </div>
        </div>
      </div>
    );
  }

  if (variant === 'wires') {
    const rightOrder = [WIRE_COLORS[2], WIRE_COLORS[0], WIRE_COLORS[1]];
    return (
      <div className="space-y-3">
        <p className="text-center font-mono text-[11px] text-slate-400">
          Select a left terminal, then click its matching right terminal.
        </p>
        <div className="grid grid-cols-2 gap-6 rounded-xl border border-night-border bg-night-bg p-4">
          <div className="space-y-2.5">
            {WIRE_COLORS.map(w => {
              const isMatched = matchedWires.includes(w.id);
              const isSelected = selectedLeft === w.id;
              return (
                <button
                  key={w.id}
                  type="button"
                  disabled={isMatched || done}
                  onClick={() => {
                    sound.play('task_click');
                    setSelectedLeft(w.id);
                  }}
                  className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 font-mono text-xs font-bold transition ${
                    isMatched
                      ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-200'
                      : isSelected
                        ? 'border-white bg-white/10 text-white'
                        : 'border-night-border bg-night-panel-2 text-slate-200 hover:border-slate-400'
                  }`}
                >
                  <span>{w.label}</span>
                  <span className="h-3.5 w-3.5 rounded-full" style={{ backgroundColor: w.hex }} />
                </button>
              );
            })}
          </div>
          <div className="space-y-2.5">
            {rightOrder.map(w => {
              const isMatched = matchedWires.includes(w.id);
              return (
                <button
                  key={w.id}
                  type="button"
                  disabled={isMatched || done || !selectedLeft}
                  onClick={() => {
                    sound.play('task_click');
                    if (selectedLeft === w.id) {
                      const next = [...matchedWires, w.id];
                      setMatchedWires(next);
                      setSelectedLeft(null);
                      if (next.length === WIRE_COLORS.length) finish();
                    } else {
                      setSelectedLeft(null);
                    }
                  }}
                  className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 font-mono text-xs font-bold transition ${
                    isMatched
                      ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-200'
                      : 'border-night-border bg-night-panel-2 text-slate-200 hover:border-cyan-400'
                  }`}
                >
                  <span className="h-3.5 w-3.5 rounded-full" style={{ backgroundColor: w.hex }} />
                  <span>{isMatched ? 'PATCHED' : w.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  if (variant === 'sort') {
    const current = SORT_ITEMS[sortIdx];
    return (
      <div className="space-y-4">
        <div className="rounded-xl border border-night-border bg-night-bg p-4 text-center">
          {done || !current ? (
            <div className="font-mono text-sm font-bold text-emerald-300">ALL MAIL ROUTED</div>
          ) : (
            <>
              <div className="font-mono text-[11px] text-slate-400">
                ITEM {sortIdx + 1} OF {SORT_ITEMS.length}
              </div>
              <div
                className="mx-auto mt-2 inline-block rounded-lg border px-4 py-2 font-mono text-sm font-extrabold"
                style={{ borderColor: current.color, color: current.color }}
              >
                {current.label} → [{current.bin}]
              </div>
            </>
          )}
        </div>
        <div className="grid grid-cols-3 gap-2">
          {(['HR', 'OPS', 'SEC'] as const).map(bin => (
            <button
              key={bin}
              type="button"
              disabled={done || !current}
              onClick={() => {
                sound.play('task_click');
                if (current && bin === current.bin) {
                  if (sortIdx + 1 >= SORT_ITEMS.length) {
                    finish();
                  } else {
                    setSortIdx(sortIdx + 1);
                  }
                }
              }}
              className="rounded-xl border border-night-border bg-night-panel-2 py-3 font-mono text-xs font-extrabold text-slate-100 transition hover:border-cyan-400 hover:bg-cyan-500/15 disabled:opacity-40"
            >
              BIN: {bin}
            </button>
          ))}
        </div>
      </div>
    );
  }

  // variant === 'clear' (pull 3 jammed sheets / debris chunks)
  const pieces = [0, 1, 2];
  return (
    <div className="space-y-3">
      <p className="text-center font-mono text-[11px] text-slate-400">
        Click each blockage to pull it clear ({cleared.length}/{pieces.length}).
      </p>
      <div className="grid grid-cols-3 gap-2.5 rounded-xl border border-night-border bg-night-bg p-4">
        {pieces.map(idx => {
          const isClear = cleared.includes(idx);
          return (
            <button
              key={idx}
              type="button"
              disabled={isClear || done}
              onClick={() => {
                sound.play('task_click');
                const next = [...cleared, idx];
                setCleared(next);
                if (next.length >= pieces.length) finish();
              }}
              className={`flex h-20 flex-col items-center justify-center rounded-xl border font-mono text-xs font-bold transition ${
                isClear
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                  : 'border-amber-500/50 bg-amber-500/15 text-amber-200 hover:scale-[1.03] hover:bg-amber-500/25'
              }`}
            >
              {isClear ? <Check className="h-5 w-5" /> : `PULL #${idx + 1}`}
            </button>
          );
        })}
      </div>
    </div>
  );
}
