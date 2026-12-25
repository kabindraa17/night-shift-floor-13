import {
  Bell,
  Bot,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Flame,
  FlaskConical,
  Ghost,
  HeartPulse,
  Map as MapIcon,
  Pause,
  Play,
  RotateCcw,
  ShieldAlert,
  Skull,
  Sparkles,
  Trophy,
  UserPlus,
  Wrench,
  Zap
} from 'lucide-react';
import { useMemo, useState, type MouseEvent } from 'react';
import {
  CORE_TASK_TYPES,
  MAP_CATALOG,
  ROLE_SPECS,
  SHIFT_CLOCK_CONSTANTS,
  SHIFT_HOURS,
  TASK_DEFS,
  type ArenaBlueprint,
  type MapId,
  type PlayerPrivateState,
  type RoleId,
  type SabotageState,
  type SandboxCommand,
  type SandboxState,
  type ShiftClockView,
  type TaskType
} from '@ns13/shared';

type SandboxTab = 'roles' | 'tasks' | 'world';

interface SandboxPanelProps {
  arena: ArenaBlueprint;
  sandbox: SandboxState | null;
  privateState: PlayerPrivateState | null;
  sabotage: SabotageState;
  clock: ShiftClockView | null;
  onCommand: (cmd: SandboxCommand) => void;
}

const PROTAGONIST_ROLES: readonly RoleId[] = [
  'employee',
  'detective',
  'medic',
  'security_lead',
  'night_guard'
];

const ANTAGONIST_ROLES: readonly RoleId[] = ['saboteur', 'mimic', 'cleaner'];

const NEUTRAL_ROLES: readonly RoleId[] = ['scapegoat', 'whistleblower', 'rogue_agent'];

const ALL_TASK_TYPES: readonly TaskType[] = [...CORE_TASK_TYPES, 'clinic_scan'];

export function SandboxPanel({
  arena,
  sandbox,
  privateState,
  sabotage,
  clock,
  onCommand
}: SandboxPanelProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [tab, setTab] = useState<SandboxTab>('roles');

  const currentRole = privateState?.role ?? 'employee';
  const alive = privateState?.alive ?? true;
  const botsFrozen = sandbox?.botsFrozen ?? true;
  const winChecksEnabled = sandbox?.winChecksEnabled ?? false;

  const availableTaskTypes = useMemo(() => {
    const set = new Set<TaskType>();
    for (const node of arena.taskNodes) {
      set.add(node.taskType);
    }
    return set;
  }, [arena.taskNodes]);

  const taskProgressMap = useMemo(() => {
    const map = new Map<TaskType, { stepIndex: number; steps: number; completed: boolean }>();
    for (const t of privateState?.tasks ?? []) {
      map.set(t.taskType, {
        stepIndex: t.stepIndex,
        steps: t.steps,
        completed: t.completed
      });
    }
    return map;
  }, [privateState?.tasks]);

  const fire = (e: MouseEvent<HTMLButtonElement>, cmd: SandboxCommand) => {
    e.currentTarget.blur();
    onCommand(cmd);
  };

  if (collapsed) {
    return (
      <div className="fixed top-14 right-3 z-30">
        <button
          type="button"
          onClick={e => {
            e.currentTarget.blur();
            setCollapsed(false);
          }}
          className="inline-flex items-center gap-2 rounded-xl border border-amber-400/60 bg-[#0B0F19]/92 px-3 py-2 font-mono text-xs font-extrabold tracking-wider text-amber-200 shadow-[0_0_24px_rgba(245,158,11,0.22)] backdrop-blur-md transition hover:border-amber-300 hover:bg-amber-500/20"
        >
          <FlaskConical className="h-4 w-4 text-amber-400" />
          <span>TESTER</span>
          <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] text-amber-300">
            {ROLE_SPECS[currentRole].name}
          </span>
          <ChevronDown className="h-3.5 w-3.5 text-amber-300" />
        </button>
      </div>
    );
  }

  return (
    <aside className="fixed top-14 right-3 z-30 flex max-h-[calc(100dvh/var(--ns13-ui-scale,1)-136px)] w-80 max-w-[calc(100vw/var(--ns13-ui-scale,1)-24px)] flex-col overflow-hidden rounded-2xl border border-amber-400/45 bg-night-panel/95 text-slate-100 shadow-2xl backdrop-blur-md">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-night-border bg-amber-500/10 px-3 py-2">
        <div className="flex items-center gap-2">
          <FlaskConical className="h-4 w-4 text-amber-400" />
          <div>
            <p className="font-mono text-[11px] font-black tracking-wider text-amber-200">
              TESTER SANDBOX
            </p>
            <p className="font-mono text-[9.5px] text-slate-400">
              {ROLE_SPECS[currentRole].name} · {botsFrozen ? 'Bots Frozen' : 'Bots Live'} ·{' '}
              {winChecksEnabled ? 'Wins ON' : 'Wins OFF'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={e => {
            e.currentTarget.blur();
            setCollapsed(true);
          }}
          title="Collapse Tester Panel"
          className="rounded-lg border border-night-border bg-night-bg/80 p-1 text-slate-300 transition hover:border-amber-400 hover:text-amber-200"
        >
          <ChevronUp className="h-4 w-4" />
        </button>
      </div>

      {/* Tabs */}
      <div className="grid grid-cols-3 border-b border-night-border bg-night-bg/60 p-1 font-mono text-[11px] font-bold">
        <button
          type="button"
          onClick={e => {
            e.currentTarget.blur();
            setTab('roles');
          }}
          className={`inline-flex items-center justify-center gap-1 rounded-lg py-1.5 transition ${
            tab === 'roles'
              ? 'bg-amber-400 text-slate-950'
              : 'text-slate-300 hover:bg-night-panel-2'
          }`}
        >
          <Sparkles className="h-3 w-3" />
          Roles
        </button>
        <button
          type="button"
          onClick={e => {
            e.currentTarget.blur();
            setTab('tasks');
          }}
          className={`inline-flex items-center justify-center gap-1 rounded-lg py-1.5 transition ${
            tab === 'tasks'
              ? 'bg-amber-400 text-slate-950'
              : 'text-slate-300 hover:bg-night-panel-2'
          }`}
        >
          <ClipboardCheck className="h-3 w-3" />
          Tasks ({availableTaskTypes.size})
        </button>
        <button
          type="button"
          onClick={e => {
            e.currentTarget.blur();
            setTab('world');
          }}
          className={`inline-flex items-center justify-center gap-1 rounded-lg py-1.5 transition ${
            tab === 'world'
              ? 'bg-amber-400 text-slate-950'
              : 'text-slate-300 hover:bg-night-panel-2'
          }`}
        >
          <Wrench className="h-3 w-3" />
          World
        </button>
      </div>

      {/* Scrollable Body */}
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3 text-xs">
        {tab === 'roles' && (
          <>
            {/* Quick Controls */}
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={e => fire(e, { kind: 'reset_cooldowns' })}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-2 py-1.5 font-mono text-[10.5px] font-bold text-cyan-200 transition hover:bg-cyan-500/25"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset CDs
              </button>
              <button
                type="button"
                onClick={e => fire(e, { kind: 'toggle_ghost' })}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-2 py-1.5 font-mono text-[10.5px] font-bold transition ${
                  alive
                    ? 'border-sky-500/40 bg-sky-500/15 text-sky-200 hover:bg-sky-500/25'
                    : 'border-emerald-500/50 bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30'
                }`}
              >
                {alive ? <Ghost className="h-3.5 w-3.5" /> : <HeartPulse className="h-3.5 w-3.5" />}
                {alive ? 'Ghost Mode' : 'Revive Self'}
              </button>
            </div>

            {/* Protagonists */}
            <div>
              <p className="mb-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-cyan-300">
                Protagonists (5)
              </p>
              <div className="grid grid-cols-2 gap-1.5">
                {PROTAGONIST_ROLES.map(roleId => {
                  const active = currentRole === roleId;
                  return (
                    <button
                      key={roleId}
                      type="button"
                      onClick={e => fire(e, { kind: 'set_role', role: roleId })}
                      className={`rounded-lg border px-2 py-1.5 text-left font-mono text-[10.5px] font-bold transition ${
                        active
                          ? 'border-cyan-400 bg-cyan-500/25 text-white shadow-[0_0_12px_rgba(6,182,212,0.25)]'
                          : 'border-night-border bg-night-bg/80 text-slate-300 hover:border-cyan-500/50'
                      }`}
                    >
                      {ROLE_SPECS[roleId].name}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Antagonists */}
            <div>
              <p className="mb-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-rose-300">
                Antagonists (3)
              </p>
              <div className="grid grid-cols-3 gap-1.5">
                {ANTAGONIST_ROLES.map(roleId => {
                  const active = currentRole === roleId;
                  return (
                    <button
                      key={roleId}
                      type="button"
                      onClick={e => fire(e, { kind: 'set_role', role: roleId })}
                      className={`rounded-lg border px-2 py-1.5 text-center font-mono text-[10px] font-bold transition ${
                        active
                          ? 'border-rose-400 bg-rose-500/25 text-white shadow-[0_0_12px_rgba(244,63,94,0.25)]'
                          : 'border-night-border bg-night-bg/80 text-slate-300 hover:border-rose-500/50'
                      }`}
                    >
                      {ROLE_SPECS[roleId].name.replace('Scene ', '').replace('Badge ', '')}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Neutrals */}
            <div>
              <p className="mb-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-violet-300">
                Third-Party / Neutrals (3)
              </p>
              <div className="grid grid-cols-3 gap-1.5">
                {NEUTRAL_ROLES.map(roleId => {
                  const active = currentRole === roleId;
                  return (
                    <button
                      key={roleId}
                      type="button"
                      onClick={e => fire(e, { kind: 'set_role', role: roleId })}
                      className={`rounded-lg border px-1.5 py-1.5 text-center font-mono text-[10px] font-bold transition ${
                        active
                          ? 'border-violet-400 bg-violet-500/25 text-white shadow-[0_0_12px_rgba(139,92,246,0.25)]'
                          : 'border-night-border bg-night-bg/80 text-slate-300 hover:border-violet-500/50'
                      }`}
                    >
                      {ROLE_SPECS[roleId].name.replace(' Agent', '')}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Cutscene Simulator */}
            <div className="border-t border-night-border pt-2.5">
              <p className="mb-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Preview Elimination Cutscene
              </p>
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={e => fire(e, { kind: 'simulate_killed', cause: 'takedown' })}
                  className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-2 py-1.5 font-mono text-[10px] font-bold text-rose-200 transition hover:bg-rose-500/20"
                >
                  Takedown
                </button>
                <button
                  type="button"
                  onClick={e => fire(e, { kind: 'simulate_killed', cause: 'stun' })}
                  className="rounded-lg border border-sky-500/40 bg-sky-500/10 px-2 py-1.5 font-mono text-[10px] font-bold text-sky-200 transition hover:bg-sky-500/20"
                >
                  Stun Shot
                </button>
                <button
                  type="button"
                  onClick={e => fire(e, { kind: 'simulate_killed', cause: 'misfire' })}
                  className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-2 py-1.5 font-mono text-[10px] font-bold text-amber-200 transition hover:bg-amber-500/20"
                >
                  Misfire
                </button>
              </div>
            </div>
          </>
        )}

        {tab === 'tasks' && (
          <>
            <p className="text-[11px] text-slate-400">
              Click any task to teleport to its console and launch its mini-game immediately.
              Multi-step tasks advance cleanly step-by-step.
            </p>
            <div className="grid gap-1.5">
              {ALL_TASK_TYPES.map(taskType => {
                const def = TASK_DEFS[taskType];
                const available = availableTaskTypes.has(taskType);
                const prog = taskProgressMap.get(taskType);
                const tierColor =
                  def.tier === 'common'
                    ? 'bg-cyan-500/20 text-cyan-300'
                    : def.tier === 'short'
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : 'bg-amber-500/20 text-amber-300';
                return (
                  <button
                    key={taskType}
                    type="button"
                    disabled={!available}
                    onClick={e => fire(e, { kind: 'launch_task', taskType })}
                    className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-left transition ${
                      available
                        ? 'border-night-border bg-night-bg/85 text-slate-200 hover:border-amber-400/70 hover:bg-amber-500/10'
                        : 'cursor-not-allowed border-night-border/40 bg-night-bg/30 text-slate-500 opacity-50'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{def.name}</p>
                      <p className="font-mono text-[9.5px] text-slate-400">
                        {available
                          ? def.steps > 1
                            ? `${def.steps} steps${def.visualProof ? ' · Visual' : ''}`
                            : def.visualProof
                              ? 'Visual proof'
                              : 'Single step'
                          : 'Large maps only (Floor 13 / Penthouse 14)'}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      {prog && (
                        <span
                          className={`rounded px-1.5 py-0.5 font-mono text-[9.5px] font-bold ${
                            prog.completed
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'bg-sky-500/20 text-sky-300'
                          }`}
                        >
                          {prog.completed ? 'DONE' : `${prog.stepIndex}/${prog.steps}`}
                        </span>
                      )}
                      <span
                        className={`rounded px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase ${tierColor}`}
                      >
                        {def.tier[0]}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={e => fire(e, { kind: 'reset_tasks' })}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-night-border bg-night-panel-2 py-2 font-mono text-[11px] font-bold text-slate-200 transition hover:border-cyan-400"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset All Tasks
            </button>
          </>
        )}

        {tab === 'world' && (
          <>
            {clock && (
              <div>
                <p className="mb-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-indigo-300">
                  Shift Clock {clock.running ? '' : '(paused until you pick an hour)'}
                </p>
                <div className="grid grid-cols-3 gap-1.5">
                  {SHIFT_HOURS.map((spec, hour) => (
                    <button
                      key={spec.label}
                      type="button"
                      onClick={e => fire(e, { kind: 'set_shift_hour', hour })}
                      className={`rounded-lg border px-2 py-1.5 font-mono text-[10px] font-bold transition ${
                        hour === SHIFT_CLOCK_CONSTANTS.THIRTEENTH_HOUR
                          ? 'border-rose-500/50 bg-rose-500/15 text-rose-200 hover:bg-rose-500/25'
                          : 'border-indigo-500/40 bg-indigo-500/10 text-indigo-200 hover:bg-indigo-500/20'
                      }`}
                    >
                      {hour === SHIFT_CLOCK_CONSTANTS.THIRTEENTH_HOUR ? '13th Hour' : spec.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Dummy Controls */}
            <div>
              <p className="mb-1.5 inline-flex items-center gap-1 font-mono text-[10px] font-bold uppercase tracking-wider text-cyan-300">
                <Bot className="h-3 w-3" />
                Dummy Shift-Bots &amp; AI
              </p>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={e => fire(e, { kind: 'toggle_bots_frozen' })}
                  className={`col-span-2 inline-flex items-center justify-center gap-1.5 rounded-lg border py-1.5 font-mono text-[11px] font-bold transition ${
                    botsFrozen
                      ? 'border-sky-400/50 bg-sky-500/15 text-sky-200 hover:bg-sky-500/25'
                      : 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25'
                  }`}
                >
                  {botsFrozen ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                  {botsFrozen ? 'Bots: FROZEN (Click to Unfreeze)' : 'Bots: LIVE AI (Click to Freeze)'}
                </button>
                <button
                  type="button"
                  onClick={e => fire(e, { kind: 'summon_dummy', asRole: 'employee' })}
                  className="inline-flex items-center justify-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2 py-1.5 font-mono text-[10px] font-bold text-emerald-200 transition hover:bg-emerald-500/20"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  Summon Innocent
                </button>
                <button
                  type="button"
                  onClick={e => fire(e, { kind: 'summon_dummy', asRole: 'saboteur' })}
                  className="inline-flex items-center justify-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/10 px-2 py-1.5 font-mono text-[10px] font-bold text-rose-200 transition hover:bg-rose-500/20"
                >
                  <ShieldAlert className="h-3.5 w-3.5" />
                  Summon Threat
                </button>
                <button
                  type="button"
                  onClick={e => fire(e, { kind: 'down_nearest_dummy' })}
                  className="inline-flex items-center justify-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/10 px-2 py-1.5 font-mono text-[10px] font-bold text-amber-200 transition hover:bg-amber-500/20"
                >
                  <Skull className="h-3.5 w-3.5" />
                  Down Nearest
                </button>
                <button
                  type="button"
                  onClick={e => fire(e, { kind: 'revive_all_dummies' })}
                  className="inline-flex items-center justify-center gap-1 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-2 py-1.5 font-mono text-[10px] font-bold text-cyan-200 transition hover:bg-cyan-500/20"
                >
                  <HeartPulse className="h-3.5 w-3.5" />
                  Revive All
                </button>
              </div>
            </div>

            {/* Sabotages & Meetings */}
            <div className="border-t border-night-border pt-2.5">
              <p className="mb-1.5 inline-flex items-center gap-1 font-mono text-[10px] font-bold uppercase tracking-wider text-rose-300">
                <Flame className="h-3 w-3" />
                Sabotages &amp; Meeting
              </p>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={e => fire(e, { kind: 'trigger_sabotage', sabotage: 'power' })}
                  className="inline-flex items-center justify-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/10 px-2 py-1.5 font-mono text-[10.5px] font-bold text-amber-200 transition hover:bg-amber-500/20"
                >
                  <Zap className="h-3.5 w-3.5" />
                  Power Outage
                </button>
                <button
                  type="button"
                  onClick={e => fire(e, { kind: 'trigger_sabotage', sabotage: 'meltdown' })}
                  className="inline-flex items-center justify-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/10 px-2 py-1.5 font-mono text-[10.5px] font-bold text-rose-200 transition hover:bg-rose-500/20"
                >
                  <Flame className="h-3.5 w-3.5" />
                  Meltdown
                </button>
                <button
                  type="button"
                  onClick={e => fire(e, { kind: 'trigger_sabotage', sabotage: 'lockdown' })}
                  className="rounded-lg border border-violet-500/40 bg-violet-500/10 px-2 py-1.5 font-mono text-[10.5px] font-bold text-violet-200 transition hover:bg-violet-500/20"
                >
                  Lockdown Room
                </button>
                <button
                  type="button"
                  disabled={!sabotage.kind}
                  onClick={e => fire(e, { kind: 'clear_sabotage' })}
                  className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2 py-1.5 font-mono text-[10.5px] font-bold text-emerald-200 transition hover:bg-emerald-500/20 disabled:opacity-40"
                >
                  Clear Sabotage
                </button>
                <button
                  type="button"
                  onClick={e => fire(e, { kind: 'force_meeting' })}
                  className="col-span-2 inline-flex items-center justify-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/15 py-1.5 font-mono text-[11px] font-bold text-cyan-200 transition hover:bg-cyan-500/25"
                >
                  <Bell className="h-3.5 w-3.5" />
                  Force Emergency Meeting
                </button>
              </div>
            </div>

            {/* Live Map Switcher */}
            <div className="border-t border-night-border pt-2.5">
              <p className="mb-1.5 inline-flex items-center gap-1 font-mono text-[10px] font-bold uppercase tracking-wider text-slate-300">
                <MapIcon className="h-3 w-3" />
                Live Map Switcher
              </p>
              <div className="grid grid-cols-2 gap-1.5">
                {MAP_CATALOG.map(m => {
                  const active = arena.id === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={e => fire(e, { kind: 'switch_map', mapId: m.id as MapId })}
                      className={`rounded-lg border px-2 py-1.5 text-left font-mono text-[10px] font-bold transition ${
                        active
                          ? 'border-amber-400 bg-amber-500/20 text-amber-100'
                          : 'border-night-border bg-night-bg/80 text-slate-300 hover:border-slate-500'
                      }`}
                    >
                      <span className="block truncate">{m.name.split('—')[0].trim()}</span>
                      <span className="block text-[9px] font-normal text-slate-400 uppercase">
                        {m.sizeClass} · {m.roomCount}R
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Win Checks Toggle */}
            <div className="border-t border-night-border pt-2.5">
              <button
                type="button"
                onClick={e => fire(e, { kind: 'toggle_win_checks' })}
                className={`inline-flex w-full items-center justify-center gap-1.5 rounded-lg border py-1.5 font-mono text-[11px] font-bold transition ${
                  winChecksEnabled
                    ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200'
                    : 'border-night-border bg-night-bg/80 text-slate-300 hover:border-amber-400'
                }`}
              >
                <Trophy className="h-3.5 w-3.5" />
                Win Checks: {winChecksEnabled ? 'ON (Match Can End)' : 'OFF (Free Testing)'}
              </button>
            </div>
          </>
        )}
      </div>
    </aside>
  );
}
