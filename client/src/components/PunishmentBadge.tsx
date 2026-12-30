import type { NightPrivateState } from '@ns13/shared';
import { Link2, Lock } from 'lucide-react';

interface PunishmentBadgeProps {
  night: NightPrivateState | null;
}

export function PunishmentBadge({ night }: PunishmentBadgeProps) {
  if (!night || (!night.suspended && !night.cuffedToName)) return null;
  const Icon = night.suspended ? Lock : Link2;
  return (
    <div
      role="status"
      className={`pointer-events-none absolute top-[9.75rem] left-1/2 z-20 flex max-w-[calc(100%-24px)] -translate-x-1/2 items-center gap-2 rounded-xl border bg-[#0B0F19]/92 px-3 py-1.5 font-mono text-[11px] font-black shadow-2xl ${
        night.suspended ? 'border-sky-400/60 text-sky-100' : 'border-amber-400/60 text-amber-100'
      }`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" />
      <span className="truncate">{night.suspended ? 'Suspended' : `Cuffed to ${night.cuffedToName}`}</span>
      <span className="hidden font-bold text-slate-300 sm:inline">
        {night.suspended ? 'No abilities until the next meeting' : night.offer ? 'Until the next stop' : 'Until the next meeting'}
      </span>
    </div>
  );
}
