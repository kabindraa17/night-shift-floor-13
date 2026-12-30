import { useState } from 'react';
import { ROLE_SPECS, type ArenaBlueprint, type PlayerPrivateState, type ShiftClockView } from '@ns13/shared';
import { CheckCircle2, ChevronDown, ChevronUp, Circle, Users } from 'lucide-react';
import { DebtCard, SeatMeter } from './OfferHud';
import { SecretGoalLine } from './SecretGoal';
import { ShiftClockHud } from './ShiftClockHud';

interface TaskListPanelProps {
  arena: ArenaBlueprint;
  privateState: PlayerPrivateState | null;
  taskBarPct: number;
  clock: ShiftClockView | null;
}

export function TaskListPanel({ arena, privateState, taskBarPct, clock }: TaskListPanelProps) {
  // On a phone held sideways the open list would cover the joystick.
  const [collapsed, setCollapsed] = useState(() => window.innerHeight <= 500);

  if (!privateState) return null;

  const spec = ROLE_SPECS[privateState.role];
  const factionBadge =
    privateState.faction === 'antagonist'
      ? 'border-rose-500/60 bg-rose-600/25 text-rose-200'
      : privateState.faction === 'neutral'
        ? 'border-amber-500/60 bg-amber-500/25 text-amber-200'
        : 'border-cyan-400/60 bg-cyan-500/20 text-cyan-100';

  const usesBattery =
    privateState.alive &&
    privateState.faction !== 'antagonist' &&
    privateState.role !== 'rogue_agent';
  const sealedRoomName = arena.rooms.find(r => r.id === clock?.sealedRoomId)?.name ?? null;

  const offer = privateState.night.offer;
  const clampedPct = Math.min(100, Math.max(0, taskBarPct));

  return (
    <div className="pointer-events-auto absolute top-14 left-3 sm:top-3 z-20 flex w-64 flex-col gap-2">
      <ShiftClockHud
        clock={clock}
        taskBarPct={clampedPct}
        batteryPct={usesBattery ? privateState.batteryPct : null}
        sealedRoomName={sealedRoomName}
        nextElevator={offer ? `${offer.elevator.nextStop}${offer.elevator.lastStop ? ', the last one' : ''}` : null}
      />

      {offer && <SeatMeter offer={offer} />}
      {offer && privateState.alive && <DebtCard offer={offer} />}

      {/* Iconic Among Us–style Segmented Total Tasks Bar */}
      {!offer && <div className="rounded-xl border-2 border-slate-700/90 bg-[#0B101D]/90 px-2.5 py-2 shadow-2xl backdrop-blur-sm">
        <div className="mb-1 flex items-center justify-between font-mono text-[10px] font-black tracking-wider text-slate-200 uppercase">
          <span>TOTAL TASKS COMPLETED</span>
          <span className="text-emerald-300">{Math.round(clampedPct)}%</span>
        </div>
        <div className="relative h-3.5 w-full overflow-hidden rounded-md border border-slate-700 bg-slate-950">
          <div
            className="h-full bg-gradient-to-r from-emerald-500 via-emerald-400 to-teal-300 shadow-[0_0_12px_rgba(16,185,129,0.75)] transition-all duration-300"
            style={{ width: `${clampedPct}%` }}
          />
          {/* Segmented ticks */}
          <div className="pointer-events-none absolute inset-0 grid grid-cols-6">
            {Array.from({ length: 6 }, (_, i) => (
              <div key={i} className="border-r border-slate-950/70 last:border-r-0" />
            ))}
          </div>
        </div>
      </div>}

      {/* Collapsible Role + Task Checklist */}
      <div className="overflow-hidden rounded-xl border border-slate-700/80 bg-[#0B101D]/84 shadow-xl backdrop-blur-sm">
        <button
          type="button"
          onClick={() => setCollapsed(prev => !prev)}
          className="relative flex w-full items-center justify-between gap-2 px-2.5 py-1.5 text-left transition hover:bg-white/5"
        >
          <div className="flex shrink-0 items-center gap-1.5">
            <span
              className={`rounded-md border px-2 py-0.5 font-mono text-[10px] font-black uppercase tracking-wider ${factionBadge}`}
            >
              {spec.name}
            </span>
            {!privateState.alive && (
              <span className="rounded bg-cyan-500/25 px-1.5 py-0.5 font-mono text-[9.5px] font-black text-cyan-200">
                GHOST
              </span>
            )}
          </div>
          {collapsed && <SecretGoalLine slim goal={privateState.night.goal} alive={privateState.alive} />}
          {collapsed ? (
            <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-400" />
          ) : (
            <ChevronUp className="h-3.5 w-3.5 text-slate-400" />
          )}
        </button>

        {!collapsed && (
          <div className="border-t border-slate-800/90 px-2.5 py-2">
            {!privateState.alive && (
              <div className="mb-2 rounded-lg border border-cyan-500/40 bg-cyan-950/50 px-2 py-1 font-mono text-[10px] font-bold text-cyan-200">
                GHOST — finish your tasks
              </div>
            )}

            <SecretGoalLine goal={privateState.night.goal} alive={privateState.alive} />

            <ul className="space-y-1.5">
              {privateState.tasks.map(t => {
                const roomName = t.nextRoomId
                  ? arena.rooms.find(r => r.id === t.nextRoomId)?.name
                  : null;
                return (
                  <li
                    key={t.taskType}
                    className={`flex items-start gap-1.5 text-[11px] leading-tight ${
                      t.completed ? 'text-emerald-400/75 line-through' : 'text-slate-100'
                    }`}
                  >
                    {t.completed ? (
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                    ) : (
                      <Circle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="truncate font-semibold">
                          {roomName ? `${roomName}: ` : ''}
                          {t.name}
                          {t.fake ? ' (fake)' : ''}
                        </span>
                        {t.pair && !t.completed && (
                          <Users
                            role="img"
                            aria-label="Two-person job"
                            className="h-3.5 w-3.5 shrink-0 text-emerald-300"
                          />
                        )}
                        {t.steps > 1 && (
                          <span className="shrink-0 font-mono text-[10px] font-bold text-amber-300">
                            ({t.stepIndex}/{t.steps})
                          </span>
                        )}
                      </div>
                      {!t.completed && t.pin && (
                        <div className="font-mono text-[10px] font-bold text-amber-300">
                          PIN: {t.pin}
                        </div>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
