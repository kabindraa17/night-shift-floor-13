import type { MeetingResult, MeetingView } from '@ns13/shared';
import { VoteBreakdown } from '../VoteBreakdown';
import { LastResult } from './LastResult';
import type { PeopleByPlace } from './people';
import { StopResult } from './StopResult';

interface ElevatorResultProps {
  view: MeetingView;
  result: MeetingResult;
  people: PeopleByPlace;
  sawInside: boolean;
}

export function ElevatorResult({ view, result, people, sawInside }: ElevatorResultProps) {
  const last = view.kind === 'last_elevator';
  const seconds = Math.max(1, Math.ceil(view.stageRemainingSec));
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
      <div className="min-h-80 flex-1 [@media(max-height:500px)]:min-h-44">
        {last ? (
          <LastResult result={result} inside={people.inside} sawInside={sawInside} />
        ) : (
          <StopResult result={result} people={[...people.inside, ...people.absent]} />
        )}
      </div>
      <div className="flex shrink-0 flex-col items-center gap-2 border-t-2 border-black bg-night-panel p-3">
        <div className="text-center" role="status">
          <p className="text-base font-black text-white">{result.revealText}</p>
          <p className="text-xs text-slate-300">
            {last ? 'Everyone else is going home.' : `The doors open in ${seconds}s.`}
          </p>
        </div>
        <VoteBreakdown result={result} seats={view.seats} anonymousVoting={view.anonymousVoting} />
      </div>
    </div>
  );
}
