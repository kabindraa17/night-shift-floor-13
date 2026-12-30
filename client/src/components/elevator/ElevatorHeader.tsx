import type { MeetingView, OfferMeetingView } from '@ns13/shared';
import { Armchair, TriangleAlert, UserRoundX } from 'lucide-react';

interface ElevatorHeaderProps {
  view: MeetingView;
  offer: OfferMeetingView;
  peopleInside: number;
}

const STAGES = {
  discussion: { label: 'Talk', chip: 'border-amber-400/60 text-amber-200', bar: 'bg-amber-400' },
  voting: { label: 'Vote', chip: 'border-cyan-400/60 text-cyan-200', bar: 'bg-cyan-400' },
  reveal: { label: 'Result', chip: 'border-rose-400/60 text-rose-200', bar: 'bg-rose-400' }
} as const;

/** The strip above the doors: floor number, time left and how many of these people fit. */
export function ElevatorHeader({ view, offer, peopleInside }: ElevatorHeaderProps) {
  const last = view.kind === 'last_elevator';
  const deciding = view.stage !== 'reveal';
  const stage = STAGES[view.stage];
  const pct = view.stageDurationSec > 0 ? Math.max(0, Math.min(100, (view.stageRemainingSec / view.stageDurationSec) * 100)) : 0;
  return (
    <header className="ns13-steel shrink-0 border-b-4 border-black">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2 [@media(max-height:500px)]:py-1">
        <span
          aria-hidden="true"
          className={`rounded border-2 border-black bg-[#160506] px-2 py-0.5 font-mono text-2xl leading-none font-black tracking-widest ${
            last ? 'text-rose-400' : 'text-amber-300'
          }`}
        >
          13
        </span>
        <div className="min-w-36 flex-1">
          <h2 className="text-sm font-black text-white">{last ? 'The last elevator' : 'Elevator stop'}</h2>
          <p className={`text-[11px] text-slate-300 ${last && deciding ? 'max-lg:hidden' : ''}`}>
            {!last ? `${offer.seats} seats at 6 AM so far.` : deciding ? 'It will not move with this many people.' : 'The doors are closing.'}
            {view.anonymousVoting ? ' Votes are secret.' : ''}
          </p>
        </div>
        <span className={`rounded-lg border bg-black/60 px-2.5 py-1 font-mono text-xs font-black ${stage.chip}`}>
          {stage.label} · {Math.ceil(view.stageRemainingSec)}s
        </span>
        {last && deciding && <OverCapacity people={peopleInside} seats={offer.seats} mustStay={offer.mustStay} />}
      </div>
      <div className="h-1.5 w-full bg-black/70">
        <div className={`h-full transition-all duration-200 ${stage.bar}`} style={{ width: `${pct}%` }} />
      </div>
    </header>
  );
}

function OverCapacity({ people, seats, mustStay }: { people: number; seats: number; mustStay: number }) {
  return (
    <div
      role="img"
      aria-label={`Over capacity. ${people} people, ${seats} seats. ${mustStay} must stay.`}
      className="flex flex-wrap items-center justify-center gap-x-3 gap-y-0.5 rounded-lg border-2 border-rose-400 bg-[#2a070d] px-2.5 py-1 text-rose-100 max-sm:w-full [@media(max-height:500px)]:py-0"
    >
      <span className="inline-flex items-center gap-1 font-mono text-xs font-black tracking-wide text-rose-200">
        <TriangleAlert className="h-4 w-4" />
        OVER CAPACITY
      </span>
      <span className="inline-flex items-center gap-0.5">
        {Array.from({ length: seats }, (_, i) => (
          <Armchair key={`seat-${i}`} className="h-4 w-4 text-emerald-300" />
        ))}
        {Array.from({ length: mustStay }, (_, i) => (
          <UserRoundX key={`stay-${i}`} className="h-4 w-4 text-rose-300" />
        ))}
      </span>
      <span className="text-xs font-bold">
        {people} people, {seats} seats. <b className="text-white">{mustStay} must stay.</b>
      </span>
    </div>
  );
}
