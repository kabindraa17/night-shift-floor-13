import type { ArenaBlueprint, SabotageState } from '@ns13/shared';
import { AlertTriangle, Lock, ZapOff } from 'lucide-react';
import { keyLabel } from '../settings/bindings';
import { useSettings } from '../settings/settings';

interface SabotageBannerProps {
  arena: ArenaBlueprint;
  sabotage: SabotageState;
}

export function SabotageBanner({ arena, sabotage }: SabotageBannerProps) {
  const { bindings } = useSettings();
  if (!sabotage.kind) return null;

  const remaining = Math.ceil(sabotage.remainingSec);

  if (sabotage.kind === 'meltdown') {
    return (
      <div className="pointer-events-none absolute top-3 left-1/2 z-20 w-80 -translate-x-1/2 rounded-xl border border-rose-500/70 bg-rose-950/90 px-4 py-2.5 text-center shadow-2xl backdrop-blur-sm">
        <div className="flex items-center justify-center gap-2 font-mono text-xs font-black tracking-wider text-rose-200">
          <AlertTriangle className="h-4 w-4 animate-pulse text-rose-400" />
          SERVER MELTDOWN · {remaining}s
        </div>
        <div className="mt-1.5 flex items-center justify-center gap-3 font-mono text-[10.5px] font-bold">
          <span className={sabotage.meltdownA ? 'text-emerald-300' : 'text-rose-300/80'}>
            SCANNER A: {sabotage.meltdownA ? 'LOCKED' : 'OPEN'}
          </span>
          <span className={sabotage.meltdownB ? 'text-emerald-300' : 'text-rose-300/80'}>
            SCANNER B: {sabotage.meltdownB ? 'LOCKED' : 'OPEN'}
          </span>
        </div>
        {sabotage.repairProgress > 0 && (
          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-rose-950">
            <div
              className="h-full bg-emerald-400 transition-all duration-100"
              style={{ width: `${Math.round(sabotage.repairProgress * 100)}%` }}
            />
          </div>
        )}
      </div>
    );
  }

  if (sabotage.kind === 'power') {
    return (
      <div className="pointer-events-none absolute top-3 left-1/2 z-20 w-72 -translate-x-1/2 rounded-xl border border-amber-500/70 bg-amber-950/90 px-4 py-2 text-center shadow-2xl backdrop-blur-sm">
        <div className="flex items-center justify-center gap-2 font-mono text-xs font-black tracking-wider text-amber-200">
          <ZapOff className="h-4 w-4 text-amber-400" />
          POWER OUTAGE · {remaining}s
        </div>
        <div className="mt-0.5 font-mono text-[10px] text-amber-300/85">
          Hold [{keyLabel(bindings.interact)}] at Power Breakers to restore lights
        </div>
        {sabotage.repairProgress > 0 && (
          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-amber-950">
            <div
              className="h-full bg-amber-300 transition-all duration-100"
              style={{ width: `${Math.round(sabotage.repairProgress * 100)}%` }}
            />
          </div>
        )}
      </div>
    );
  }

  const roomName =
    arena.rooms.find(r => r.id === sabotage.lockedRoomId)?.name ?? 'Sector';
  return (
    <div className="pointer-events-none absolute top-3 left-1/2 z-20 w-72 -translate-x-1/2 rounded-xl border border-rose-500/60 bg-[#1B1020]/92 px-4 py-2 text-center shadow-2xl backdrop-blur-sm">
      <div className="flex items-center justify-center gap-2 font-mono text-xs font-black tracking-wider text-rose-200">
        <Lock className="h-4 w-4 text-rose-400" />
        LOCKDOWN: {roomName.toUpperCase()} ({remaining}s)
      </div>
    </div>
  );
}
