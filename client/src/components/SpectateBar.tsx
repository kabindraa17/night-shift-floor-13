import { ChevronLeft, ChevronRight, Eye, X } from 'lucide-react';

interface SpectateBarProps {
  name: string | null;
  keyCap: string;
  onCycle: (step: 1 | -1) => void;
  onStop: () => void;
}

const BTN = 'rounded-lg border border-slate-700 bg-night-bg/80 p-1.5 text-slate-200 transition hover:border-cyan-400';

export function SpectateBar({ name, keyCap, onCycle, onStop }: SpectateBarProps) {
  if (name === null) {
    return (
      <button
        type="button"
        onClick={e => {
          e.currentTarget.blur();
          onCycle(1);
        }}
        className="absolute top-20 left-1/2 z-20 inline-flex -translate-x-1/2 items-center gap-1.5 rounded-xl border border-cyan-400/45 bg-[#0B0F19]/85 px-3 py-1.5 font-mono text-[11px] font-bold whitespace-nowrap text-cyan-200 shadow-xl transition hover:bg-cyan-500/20"
      >
        <Eye className="h-3.5 w-3.5" />
        Spectate [{keyCap}]
      </button>
    );
  }
  return (
    <div className="absolute top-20 left-1/2 z-20 flex -translate-x-1/2 items-center gap-1.5 rounded-xl border border-cyan-400/60 bg-[#0B0F19]/90 p-1.5 font-mono text-[11px] font-bold text-cyan-100 shadow-2xl">
      <button type="button" onClick={e => { e.currentTarget.blur(); onCycle(-1); }} aria-label="Previous player" className={BTN}>
        <ChevronLeft className="h-3.5 w-3.5" />
      </button>
      <div className="px-1.5 text-center">
        <div className="whitespace-nowrap">Watching {name}</div>
        <div className="text-[9.5px] whitespace-nowrap text-slate-400">Move to roam freely</div>
      </div>
      <button type="button" onClick={e => { e.currentTarget.blur(); onCycle(1); }} aria-label="Next player" className={BTN}>
        <ChevronRight className="h-3.5 w-3.5" />
      </button>
      <button type="button" onClick={e => { e.currentTarget.blur(); onStop(); }} aria-label="Stop spectating" className={BTN}>
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
