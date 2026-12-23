import { useState } from 'react';
import type { ArenaBlueprint, SabotageKind } from '@ns13/shared';
import { AlertTriangle, Lock, X, ZapOff } from 'lucide-react';

interface SabotageMenuProps {
  open: boolean;
  arena: ArenaBlueprint;
  cooldownSec: number;
  activeSabotage: SabotageKind | null;
  onTrigger: (kind: SabotageKind, roomId?: string) => void;
  onClose: () => void;
}

export function SabotageMenu({
  open,
  arena,
  cooldownSec,
  activeSabotage,
  onTrigger,
  onClose
}: SabotageMenuProps) {
  const [pickLockdown, setPickLockdown] = useState(false);

  if (!open) return null;

  const blocked = cooldownSec > 0 || activeSabotage !== null;

  const fire = (kind: SabotageKind, roomId?: string) => {
    onTrigger(kind, roomId);
    setPickLockdown(false);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-2xl border border-rose-500/45 bg-night-panel p-5 shadow-2xl">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-mono text-sm font-black tracking-widest text-rose-300 uppercase">
              Facility Sabotage Console
            </h3>
            <p className="text-xs text-slate-400">
              {activeSabotage
                ? `Active sabotage in progress (${activeSabotage})`
                : cooldownSec > 0
                  ? `Systems recharging (${Math.ceil(cooldownSec)}s)`
                  : 'Select an emergency to disrupt Floor 13'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-night-border p-1.5 text-slate-400 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 grid gap-2.5">
          <button
            type="button"
            disabled={blocked}
            onClick={() => fire('power')}
            className="flex items-center gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-left transition hover:bg-amber-500/20 disabled:opacity-40"
          >
            <ZapOff className="h-5 w-5 shrink-0 text-amber-400" />
            <div>
              <div className="font-mono text-xs font-extrabold text-amber-200">POWER OUTAGE</div>
              <div className="text-[11px] text-slate-400">
                Shrinks Employee vision &amp; cuts CCTV feeds with static.
              </div>
            </div>
          </button>

          <button
            type="button"
            disabled={blocked}
            onClick={() => fire('meltdown')}
            className="flex items-center gap-3 rounded-xl border border-rose-500/45 bg-rose-500/10 p-3 text-left transition hover:bg-rose-500/20 disabled:opacity-40"
          >
            <AlertTriangle className="h-5 w-5 shrink-0 text-rose-400" />
            <div>
              <div className="font-mono text-xs font-extrabold text-rose-200">SERVER MELTDOWN</div>
              <div className="text-[11px] text-slate-400">
                Critical dual-scanner emergency—hits 0s for Antagonist victory.
              </div>
            </div>
          </button>

          <button
            type="button"
            disabled={blocked}
            onClick={() => setPickLockdown(prev => !prev)}
            className="flex items-center gap-3 rounded-xl border border-violet-500/40 bg-violet-500/10 p-3 text-left transition hover:bg-violet-500/20 disabled:opacity-40"
          >
            <Lock className="h-5 w-5 shrink-0 text-violet-400" />
            <div>
              <div className="font-mono text-xs font-extrabold text-violet-200">
                MAGNETIC DOOR LOCKDOWN (10s)
              </div>
              <div className="text-[11px] text-slate-400">
                Seal all doorways of a target room for 10 seconds.
              </div>
            </div>
          </button>

          {pickLockdown && !blocked && (
            <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-night-border bg-night-bg/80 p-2.5">
              {arena.rooms.map(r => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => fire('lockdown', r.id)}
                  className="truncate rounded-lg border border-night-border bg-night-panel-2 px-2.5 py-1.5 font-mono text-[11px] font-bold text-slate-200 transition hover:border-rose-400 hover:text-rose-200"
                >
                  {r.name}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
