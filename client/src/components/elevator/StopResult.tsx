import type { ReactNode } from 'react';
import type { MeetingResult } from '@ns13/shared';
import { DoorOpen, Link2, TriangleAlert } from 'lucide-react';
import { BotAvatar } from '../BotAvatar';
import { Car } from './Car';
import { shortName, votesText, type Person } from './people';
import { useSize } from './useSize';

/** After a 2 or 4 AM vote: who starts 6 AM with a vote against them, and who they are cuffed to. */
export function StopResult({ result, people }: { result: MeetingResult; people: Person[] }) {
  const [ref, { w, h }] = useSize<HTMLDivElement>();
  const [target, partner] = result.punishedNames.flatMap(name => people.find(p => p.name === name) ?? []);
  const size = Math.round(Math.min(300, h * 0.68, h - 92, w * 0.42));

  return (
    <div ref={ref} className="relative isolate h-full w-full overflow-hidden bg-[#0b0d12]">
      <Car width={w} height={h} alarm={false} />
      {target ? (
        <div className="absolute inset-x-0 bottom-3 flex items-end justify-center">
          <Named person={target} size={size}>
            <span className="inline-flex items-center gap-1 rounded-md bg-amber-300 px-2 py-1 text-xs font-extrabold text-amber-950">
              <TriangleAlert className="h-4 w-4 shrink-0" />
              {votesText(Math.max(1, target.marks))} at 6 AM
            </span>
          </Named>
          {partner && (
            <>
              <Named person={partner} size={size}>
                <span className="rounded-md bg-slate-700 px-2 py-1 text-xs font-bold text-slate-100">Until the next stop</span>
              </Named>
              <span
                className="absolute z-10 inline-flex flex-col items-center rounded-lg border-2 border-slate-300 bg-slate-900 px-1.5 py-0.5 text-[11px] font-bold text-slate-100"
                style={{ bottom: size * 0.22 }}
              >
                <Link2 className="h-5 w-5" />
                Cuffed
              </span>
            </>
          )}
        </div>
      ) : (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-slate-100">
          <DoorOpen className="h-16 w-16 text-amber-200" />
          <p className="rounded bg-black/60 px-3 py-1 text-sm font-bold">Nobody gets a vote against them</p>
        </div>
      )}
    </div>
  );
}

function Named({ person, size, children }: { person: Person; size: number; children: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-1" style={{ width: Math.max(size * 0.7, 150) }}>
      {children}
      <span className="max-w-full rounded-md border border-white/20 bg-[#0a0d14] px-2 py-0.5 text-center text-sm font-bold [overflow-wrap:anywhere] text-white">
        {shortName(person.name).text}
        {person.isMe && ' (you)'}
      </span>
      <BotAvatar botId={person.botId} size={size} />
    </div>
  );
}
