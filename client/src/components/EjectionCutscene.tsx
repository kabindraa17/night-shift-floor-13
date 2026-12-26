import { useEffect, useState } from 'react';
import type { MeetingResult, MeetingSeat } from '@ns13/shared';
import { BotAvatar } from './BotAvatar';
import { VoteBreakdown } from './VoteBreakdown';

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

      <VoteBreakdown result={result} seats={seats} anonymousVoting={anonymousVoting} />
    </div>
  );
}
