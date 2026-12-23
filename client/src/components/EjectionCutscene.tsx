import { useEffect, useState } from 'react';
import type { MeetingResult, MeetingSeat } from '@ns13/shared';
import { BotAvatar } from './BotAvatar';

interface EjectionCutsceneProps {
  result: MeetingResult;
  seats: MeetingSeat[];
  anonymousVoting: boolean;
  remainingSec: number;
}

export function EjectionCutscene({
  result,
  seats,
  anonymousVoting,
  remainingSec
}: EjectionCutsceneProps) {
  const [typedCount, setTypedCount] = useState(0);

  useEffect(() => {
    setTypedCount(0);
    const len = result.revealText.length;
    const timer = window.setInterval(() => {
      setTypedCount(prev => {
        if (prev >= len) {
          window.clearInterval(timer);
          return len;
        }
        return prev + 1;
      });
    }, 35);
    return () => window.clearInterval(timer);
  }, [result.revealText]);

  const seatById = new Map(seats.map(s => [s.playerId, s]));

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-5 p-4">
      {/* Elevator Door Stage */}
      <div className="relative flex h-44 w-full max-w-lg items-center justify-center overflow-hidden rounded-2xl border-2 border-slate-700 bg-[#050810] shadow-2xl">
        {/* Background Elevator Shaft */}
        <div className="flex flex-col items-center gap-2">
          {result.ejectedBotId ? (
            <>
              <BotAvatar botId={result.ejectedBotId} size={84} />
              <span className="font-mono text-xs font-extrabold tracking-widest text-rose-300 uppercase">
                {result.ejectedName} → FLOOR B99
              </span>
            </>
          ) : (
            <span className="font-mono text-sm font-extrabold tracking-widest text-slate-400 uppercase">
              ELEVATOR STANDING BY
            </span>
          )}
        </div>

        {/* Sliding Metallic Elevator Doors (when someone is ejected) */}
        {result.ejectedId && (
          <>
            <div className="ns13-elevator-left pointer-events-none absolute top-0 bottom-0 left-0 w-1/2 border-r-2 border-amber-500/50 bg-gradient-to-r from-slate-800 via-slate-700 to-slate-800/95">
              <div className="absolute inset-y-4 right-3 w-1 rounded bg-slate-900/60" />
            </div>
            <div className="ns13-elevator-right pointer-events-none absolute top-0 right-0 bottom-0 w-1/2 border-l-2 border-amber-500/50 bg-gradient-to-l from-slate-800 via-slate-700 to-slate-800/95">
              <div className="absolute inset-y-4 left-3 w-1 rounded bg-slate-900/60" />
            </div>
          </>
        )}
      </div>

      {/* Typed Reveal Text */}
      <div className="text-center">
        <p className="min-h-[28px] font-mono text-lg font-black tracking-wide text-white">
          {result.revealText.slice(0, typedCount)}
          {typedCount < result.revealText.length && (
            <span className="animate-pulse text-cyan-400">▌</span>
          )}
        </p>
        <p className="mt-1 font-mono text-xs text-slate-400">
          Resuming shift in {Math.max(1, Math.ceil(remainingSec))}s...
        </p>
      </div>

      {/* Vote Tallies */}
      {result.tallies.length > 0 && (
        <div className="w-full max-w-2xl rounded-xl border border-night-border bg-night-bg/85 p-3">
          <div className="mb-2 font-mono text-[10.5px] font-extrabold uppercase tracking-wider text-slate-400">
            Vote Breakdown {anonymousVoting ? '(Anonymous)' : ''}
          </div>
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
      )}
    </div>
  );
}
