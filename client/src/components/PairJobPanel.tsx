import type { PairJobView } from '@ns13/shared';
import { Users, X } from 'lucide-react';

interface PairJobPanelProps {
  job: PairJobView | null;
  onLeave: () => void;
}

/** Small on purpose: both people stay exposed while they work, so the floor has to stay visible. */
export function PairJobPanel({ job, onLeave }: PairJobPanelProps) {
  if (!job) return null;
  const pct = Math.round(job.progress * 100);
  const status = job.mine
    ? job.partnerName
      ? `${job.partnerName} is helping`
      : 'Working alone is slow. Someone nearby can help'
    : `Helping ${job.partnerName}`;

  return (
    <div
      role="status"
      className={`pointer-events-auto fixed bottom-28 left-1/2 z-30 w-72 max-w-[calc(100vw-24px)] -translate-x-1/2 rounded-xl border-2 bg-[#0B101D]/92 px-3 py-2.5 shadow-2xl max-sm:bottom-56 [@media(max-height:500px)]:bottom-3 ${
        job.partnerName ? 'border-emerald-400/70' : 'border-amber-400/60'
      }`}
    >
      <div className="flex items-start gap-2">
        <Users className={`mt-0.5 h-4 w-4 shrink-0 ${job.partnerName ? 'text-emerald-300' : 'text-amber-300'}`} />
        <div className="min-w-0 flex-1">
          <div className="truncate font-mono text-xs font-black text-white">{job.taskName}</div>
          <div className="text-[11px] leading-snug text-slate-300">{status}</div>
        </div>
        <span className="font-mono text-xs font-black text-slate-100 tabular-nums">{job.secondsLeft}s</span>
        {job.mine && (
          <button
            type="button"
            onClick={onLeave}
            aria-label="Stop working"
            className="-mt-1 -mr-1 rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>
      <div
        role="progressbar"
        aria-label="Job progress"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
        className="mt-2 h-2.5 overflow-hidden rounded bg-slate-800"
      >
        <div
          className={`h-full transition-[width] duration-300 ease-linear ${job.partnerName ? 'bg-emerald-400' : 'bg-amber-400'}`}
          style={{ width: `${pct}%` }}
        />
      </div>
      <div className="mt-1.5 text-[11px] text-slate-400">Moving stops the work. Progress is kept.</div>
    </div>
  );
}
