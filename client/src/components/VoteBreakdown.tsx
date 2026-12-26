import type { MeetingResult, MeetingSeat } from '@ns13/shared';
import { BotAvatar } from './BotAvatar';
import { PUNISHMENTS } from './punishmentMeta';

interface VoteBreakdownProps {
  result: MeetingResult;
  seats: MeetingSeat[];
  anonymousVoting: boolean;
}

export function VoteBreakdown({ result, seats, anonymousVoting }: VoteBreakdownProps) {
  if (result.tallies.length === 0) return null;
  const seatById = new Map(seats.map(s => [s.playerId, s]));
  return (
    <div className="w-full max-w-2xl rounded-xl border border-night-border bg-night-bg/85 p-3">
      <div className="mb-2 font-mono text-[10.5px] font-extrabold uppercase tracking-wider text-slate-400">
        Vote Breakdown {anonymousVoting ? '(Anonymous)' : ''}
      </div>
      {result.punishmentVotes && (
        <p className="mb-2 flex flex-wrap gap-x-4 gap-y-1 font-mono text-xs text-slate-200">
          {PUNISHMENTS.map(({ kind, label, Icon }) => (
            <span key={kind} className="inline-flex items-center gap-1.5">
              <Icon className="h-3.5 w-3.5" />
              {label}: {result.punishmentVotes?.[kind]}
            </span>
          ))}
        </p>
      )}
      <div className="grid gap-2 sm:grid-cols-2">
        {result.tallies.map(tally => {
          const targetSeat = tally.targetId === 'skip' ? null : seatById.get(tally.targetId);
          const label = tally.targetId === 'skip' ? 'Skipped Vote' : (targetSeat?.name ?? tally.targetId);
          return (
            <div
              key={tally.targetId}
              className="flex items-center justify-between gap-2 rounded-lg border border-night-border bg-night-panel px-2.5 py-1.5"
            >
              <div className="flex items-center gap-2">
                {targetSeat && <BotAvatar botId={targetSeat.botId} size={28} />}
                <span className="font-mono text-xs font-bold text-slate-200">{label}</span>
              </div>
              <div className="flex items-center gap-1">
                {anonymousVoting ? (
                  <span className="rounded bg-slate-700/80 px-2 py-0.5 font-mono text-xs font-black text-cyan-200">
                    {tally.count} {tally.count === 1 ? 'vote' : 'votes'}
                  </span>
                ) : (
                  tally.voterIds.map(vid => {
                    const voter = seatById.get(vid);
                    return voter ? (
                      <div key={vid} title={voter.name}>
                        <BotAvatar botId={voter.botId} size={24} />
                      </div>
                    ) : null;
                  })
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
