import type { MeetingResult, MeetingSeat } from '@ns13/shared';
import { DoorClosed, Link2, Lock, TriangleAlert } from 'lucide-react';
import { BotAvatar } from './BotAvatar';
import { VoteBreakdown } from './VoteBreakdown';

interface PunishmentRevealProps {
  result: MeetingResult;
  seats: MeetingSeat[];
  anonymousVoting: boolean;
  remainingSec: number;
}

/** Vote result for anything but an ejection. No role is shown. */
export function PunishmentReveal({ result, seats, anonymousVoting, remainingSec }: PunishmentRevealProps) {
  const cuffed = result.reason === 'handcuffed';
  const stays = result.reason === 'left_behind';
  const marked = result.reason === 'marked';
  const Icon = cuffed ? Link2 : stays ? DoorClosed : marked ? TriangleAlert : Lock;
  const people = result.punishedNames.map(name => ({ name, seat: seats.find(s => s.name === name) }));

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-5 overflow-y-auto p-4">
      <div
        className={`flex min-h-44 py-4 w-full max-w-lg shrink-0 flex-wrap items-center justify-center gap-4 rounded-2xl border-2 bg-[#050810] shadow-2xl ${
          cuffed ? 'border-amber-400/60' : 'border-sky-400/60'
        }`}
      >
        {people.map(({ name, seat }, i) => (
          <div key={name} className="contents">
            {i > 0 && cuffed && <Icon className="h-10 w-10 text-amber-300" />}
            <div className="flex w-32 flex-col items-center gap-2">
              {seat && <BotAvatar botId={seat.botId} size={76} />}
              <span className="max-w-full truncate font-mono text-xs font-extrabold text-slate-100">{name}</span>
            </div>
          </div>
        ))}
        {!cuffed && <Icon className="h-10 w-10 text-sky-300" />}
      </div>

      <div className="text-center" role="status">
        <p className="font-mono text-lg font-black tracking-wide text-white">{result.revealText}</p>
        <p className="mt-1 font-mono text-xs text-slate-300">
          {cuffed
            ? 'They cannot walk apart.'
            : stays
              ? 'Everyone else is going home.'
              : marked
                ? 'Nothing else happens to them until then.'
                : 'No abilities, but they can still work, report and vote.'}
        </p>
        <p className="mt-1 font-mono text-xs text-slate-400">
          {stays ? 'The doors close' : 'Resuming shift'} in {Math.max(1, Math.ceil(remainingSec))}s...
        </p>
      </div>

      <VoteBreakdown result={result} seats={seats} anonymousVoting={anonymousVoting} />
    </div>
  );
}
