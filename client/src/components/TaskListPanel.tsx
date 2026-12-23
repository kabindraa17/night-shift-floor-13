import { ROLE_SPECS, type ArenaBlueprint, type PlayerPrivateState } from '@ns13/shared';
import { CheckCircle2, Circle, ClipboardList } from 'lucide-react';

interface TaskListPanelProps {
  arena: ArenaBlueprint;
  privateState: PlayerPrivateState | null;
  taskBarPct: number;
}

export function TaskListPanel({ arena, privateState, taskBarPct }: TaskListPanelProps) {
  if (!privateState) return null;

  const spec = ROLE_SPECS[privateState.role];
  const factionColor =
    privateState.faction === 'antagonist'
      ? 'border-rose-500/45 bg-rose-500/15 text-rose-200'
      : privateState.faction === 'neutral'
        ? 'border-amber-500/45 bg-amber-500/15 text-amber-200'
        : 'border-cyan-400/45 bg-cyan-500/15 text-cyan-200';

  return (
    <div className="pointer-events-auto absolute top-3 left-3 z-20 w-64 rounded-xl border border-night-border bg-[#0B0F19]/90 p-3 shadow-2xl backdrop-blur-sm">
      <div className="flex items-center justify-between gap-2">
        <span
          className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[10.5px] font-extrabold uppercase tracking-wider ${factionColor}`}
        >
          {spec.name}
        </span>
        {!privateState.alive && (
          <span className="rounded bg-cyan-500/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-cyan-300">
            GHOST
          </span>
        )}
      </div>

      {!privateState.alive && (
        <div className="mt-2 rounded-lg border border-cyan-500/35 bg-cyan-950/40 px-2 py-1 font-mono text-[10px] font-bold text-cyan-200">
          GHOST — finish your tasks
        </div>
      )}

      {/* Staff Task Progress Bar */}
      <div className="mt-2.5">
        <div className="mb-1 flex items-center justify-between font-mono text-[10px] font-bold text-slate-400">
          <span className="inline-flex items-center gap-1 uppercase tracking-wider">
            <ClipboardList className="h-3 w-3 text-emerald-400" />
            Staff Tasks
          </span>
          <span className="text-emerald-300">{Math.round(taskBarPct)}%</span>
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
          <div
            className="h-full bg-gradient-to-r from-emerald-500 to-cyan-400 transition-all duration-300"
            style={{ width: `${Math.min(100, Math.max(0, taskBarPct))}%` }}
          />
        </div>
      </div>

      {/* Individual Tasks */}
      <ul className="mt-2.5 space-y-1.5">
        {privateState.tasks.map(t => {
          const roomName = t.nextRoomId
            ? arena.rooms.find(r => r.id === t.nextRoomId)?.name
            : null;
          return (
            <li
              key={t.taskType}
              className={`flex items-start gap-1.5 text-[11px] leading-tight ${
                t.completed ? 'text-slate-500 line-through' : 'text-slate-200'
              }`}
            >
              {t.completed ? (
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
              ) : (
                <Circle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
              )}
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-1">
                  <span className="truncate font-semibold">
                    {t.name}
                    {t.fake ? ' (cover)' : ''}
                  </span>
                  {t.steps > 1 && (
                    <span className="shrink-0 font-mono text-[10px] text-amber-300">
                      {t.stepIndex}/{t.steps}
                    </span>
                  )}
                </div>
                {!t.completed && roomName && (
                  <div className="truncate font-mono text-[10px] text-slate-400">
                    → {roomName}
                    {t.pin ? ` · PIN ${t.pin}` : ''}
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
