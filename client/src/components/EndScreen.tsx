import { ROLE_SPECS, type Faction, type MatchOutcome } from '@ns13/shared';
import { ArrowLeft, Clock, ClipboardCheck, LogOut, Skull, Trophy, Users } from 'lucide-react';
import { useState } from 'react';
import { BotAvatar } from './BotAvatar';
import { OfferRecapList } from './OfferRecapList';
import { AwardList, MatchTimeline, PlayerStatTable, SecretGoalList, formatDuration } from './MatchRecap';

interface EndScreenProps {
  outcome: MatchOutcome | null;
  localPlayerId: string;
  isHost: boolean;
  onReturnToLobby: () => void;
  onLeaveRoom: () => void;
}

const WINNER_LABELS: Record<MatchOutcome['winner'], { title: string; color: string }> = {
  protagonists: { title: 'EMPLOYEES WIN', color: 'text-emerald-300' },
  antagonists: { title: 'ANTAGONISTS WIN', color: 'text-rose-300' },
  scapegoat: { title: 'SCAPEGOAT SOLO WIN', color: 'text-amber-300' },
  whistleblower: { title: 'WHISTLEBLOWER SOLO WIN', color: 'text-amber-300' },
  rogue_agent: { title: 'ROGUE AGENT SOLO WIN', color: 'text-violet-300' },
  survivors: { title: 'THE ELEVATOR HAS LEFT', color: 'text-emerald-300' },
  night_manager: { title: 'NOBODY CLOCKED OUT', color: 'text-rose-300' }
};

type RecapTab = 'roles' | 'timeline' | 'stats';

const TABS: ReadonlyArray<{ id: RecapTab; label: string }> = [
  { id: 'roles', label: 'Roles' },
  { id: 'timeline', label: 'Timeline' },
  { id: 'stats', label: 'Stats' }
];

export function EndScreen({
  outcome,
  localPlayerId,
  isHost,
  onReturnToLobby,
  onLeaveRoom
}: EndScreenProps) {
  const [tab, setTab] = useState<RecapTab>('roles');
  if (!outcome) return null;

  const meta = WINNER_LABELS[outcome.winner];
  const winnerSet = new Set(outcome.winnerIds);
  const localWon = winnerSet.has(localPlayerId);

  const groups: Array<{ faction: Faction; title: string; accent: string }> = [
    { faction: 'protagonist', title: 'Protagonists', accent: 'text-cyan-300' },
    { faction: 'antagonist', title: 'Antagonists', accent: 'text-rose-300' },
    { faction: 'neutral', title: 'Third Party', accent: 'text-amber-300' }
  ];

  return (
    <div className="ns13-ui fixed inset-0 z-40 flex items-center justify-center overflow-y-auto bg-[#050810]/90 p-4 backdrop-blur-md">
      <div className="my-auto w-full max-w-3xl rounded-2xl border border-night-border bg-night-panel p-4 shadow-2xl sm:p-6">
        {/* Personal Victory / Defeat Banner */}
        <div className="text-center">
          <div
            className={`mb-2 inline-flex items-center gap-2 rounded-full border px-4 py-1 font-mono text-xs font-black tracking-widest uppercase ${
              localWon
                ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200'
                : 'border-rose-500/50 bg-rose-500/15 text-rose-200'
            }`}
          >
            <Trophy className="h-3.5 w-3.5" />
            {outcome.offer ? (localWon ? 'YOU GOT OUT' : 'YOU STAYED') : localWon ? 'VICTORY' : 'DEFEAT'}
          </div>
          <h2 className={`font-mono text-2xl font-black tracking-wider ${meta.color}`}>
            {meta.title}
          </h2>
          <p className="mt-1.5 text-sm text-slate-300">{outcome.reason}</p>
        </div>

        {/* Match Stats Row */}
        <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <div className="rounded-xl border border-night-border bg-night-bg/85 p-2.5 text-center">
            <div className="inline-flex items-center gap-1 font-mono text-[10px] text-slate-400 uppercase">
              <Clock className="h-3 w-3 text-cyan-400" />
              Duration
            </div>
            <div className="mt-0.5 font-mono text-sm font-black text-white">
              {formatDuration(outcome.stats.durationSec)}
            </div>
            {outcome.stats.endedAtLabel && (
              <div className="font-mono text-[10px] text-slate-400">
                Ended {outcome.stats.endedAtLabel}
              </div>
            )}
          </div>
          <div className="rounded-xl border border-night-border bg-night-bg/85 p-2.5 text-center">
            <div className="inline-flex items-center gap-1 font-mono text-[10px] text-slate-400 uppercase">
              <ClipboardCheck className="h-3 w-3 text-emerald-400" />
              Tasks
            </div>
            <div className="mt-0.5 font-mono text-sm font-black text-emerald-300">
              {Math.round(outcome.stats.taskBarPct)}%
            </div>
          </div>
          <div className="rounded-xl border border-night-border bg-night-bg/85 p-2.5 text-center">
            <div className="inline-flex items-center gap-1 font-mono text-[10px] text-slate-400 uppercase">
              <Users className="h-3 w-3 text-amber-400" />
              Meetings
            </div>
            <div className="mt-0.5 font-mono text-sm font-black text-amber-200">
              {outcome.stats.meetingsHeld}
            </div>
          </div>
          <div className="rounded-xl border border-night-border bg-night-bg/85 p-2.5 text-center">
            <div className="inline-flex items-center gap-1 font-mono text-[10px] text-slate-400 uppercase">
              <Skull className="h-3 w-3 text-rose-400" />
              {outcome.offer ? 'Caught' : 'Takedowns'}
            </div>
            <div className="mt-0.5 font-mono text-sm font-black text-rose-300">
              {outcome.stats.takedowns}
            </div>
          </div>
        </div>

        {outcome.stats.ejectedNames.length > 0 && (
          <div className="mt-2.5 rounded-xl border border-night-border bg-night-bg/60 px-3 py-1.5 text-center font-mono text-[11px] text-slate-300">
            {outcome.offer ? 'Voted off' : 'Ejected'}: <span className="font-bold text-rose-200">{outcome.stats.ejectedNames.join(', ')}</span>
          </div>
        )}

        <div className="mt-5 flex gap-1.5" role="tablist">
          {TABS.map(t => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className={`flex-1 rounded-xl border px-3 py-1.5 font-mono text-xs font-bold transition ${
                tab === t.id
                  ? 'border-cyan-400 bg-cyan-500/20 text-cyan-100'
                  : 'border-night-border bg-night-bg/60 text-slate-400 hover:border-slate-600 hover:text-slate-200'
              }`}
            >
              {outcome.offer && t.id === 'roles' ? 'Deals' : t.label}
            </button>
          ))}
        </div>

        <div className="mt-3 sm:h-[46dvh] sm:overflow-y-auto sm:pr-1">
          {tab === 'timeline' && <MatchTimeline outcome={outcome} />}
          {tab === 'stats' && <PlayerStatTable outcome={outcome} localPlayerId={localPlayerId} />}
          {tab === 'roles' && (
            <>
              <OfferRecapList outcome={outcome} />
              <div className="space-y-3">
                {!outcome.offer && groups.map(group => {
                  const members = outcome.roleReveal.filter(
                    entry => ROLE_SPECS[entry.role].faction === group.faction
                  );
                  if (members.length === 0) return null;
                  return (
                    <div key={group.faction}>
                      <h3 className={`mb-1.5 font-mono text-[11px] font-extrabold uppercase tracking-wider ${group.accent}`}>
                        {group.title} ({members.length})
                      </h3>
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                        {members.map(entry => {
                          const spec = ROLE_SPECS[entry.role];
                          const won = winnerSet.has(entry.playerId);
                          return (
                            <div
                              key={entry.playerId}
                              className={`flex items-center gap-2 rounded-xl border p-2 ${
                                won
                                  ? 'border-emerald-400/55 bg-emerald-500/10'
                                  : 'border-night-border bg-night-bg/80'
                              }`}
                            >
                              <BotAvatar botId={entry.botId} size={36} dead={!entry.alive} />
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1">
                                  <span className="truncate text-xs font-bold text-slate-100">
                                    {entry.name}
                                  </span>
                                  {!entry.alive && (
                                    <span className="rounded bg-slate-800 px-1 font-mono text-[9px] text-cyan-300">
                                      GHOST
                                    </span>
                                  )}
                                </div>
                                <div className={`truncate font-mono text-[10.5px] font-bold ${group.accent}`}>
                                  {spec.name}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
              <AwardList outcome={outcome} />
              <SecretGoalList outcome={outcome} />
            </>
          )}
        </div>

        {/* Footer Actions */}
        <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
          {isHost ? (
            <button
              type="button"
              onClick={onReturnToLobby}
              className="inline-flex items-center gap-2 rounded-xl border border-cyan-400/60 bg-cyan-500/20 px-5 py-2.5 font-mono text-xs font-extrabold tracking-wider text-cyan-100 uppercase transition hover:bg-cyan-500/30"
            >
              <ArrowLeft className="h-4 w-4" />
              Return to Elevator Lobby
            </button>
          ) : (
            <span className="font-mono text-xs text-slate-400">
              Waiting for Host to return to lobby...
            </span>
          )}
          <button
            type="button"
            onClick={onLeaveRoom}
            className="inline-flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 font-mono text-xs font-extrabold tracking-wider text-rose-200 uppercase transition hover:bg-rose-500/20"
          >
            <LogOut className="h-4 w-4" />
            Leave
          </button>
        </div>
      </div>
    </div>
  );
}
