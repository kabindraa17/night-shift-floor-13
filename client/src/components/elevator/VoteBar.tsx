import type { RefObject } from 'react';
import type { MeetingView } from '@ns13/shared';
import { Check, SkipForward } from 'lucide-react';

interface VoteBarProps {
  view: MeetingView;
  alive: boolean;
  /** Name of the picked person, or null. */
  pickedName: string | null;
  skipping: boolean;
  votedName: string | null;
  votesIn: number;
  voters: number;
  confirmRef: RefObject<HTMLButtonElement | null>;
  onSkip: () => void;
  onConfirm: () => void;
  onCancel: () => void;
}

/** Says what to do now, and holds the second click that locks a vote. */
export function VoteBar({ view, alive, pickedName, skipping, votedName, votesIn, voters, confirmRef, onSkip, onConfirm, onCancel }: VoteBarProps) {
  const last = view.kind === 'last_elevator';
  const mustStay = view.offer?.mustStay ?? 0;
  const asking = pickedName !== null || skipping;

  const text = (): string => {
    if (pickedName !== null) return last ? `Leave ${pickedName} behind?` : `Vote for ${pickedName}?`;
    if (skipping) return 'Skip this vote?';
    if (!alive) return 'You are dead. You can only watch.';
    if (view.stage === 'discussion') return `Talk first. Voting starts in ${Math.ceil(view.stageRemainingSec)}s.`;
    if (view.myVote === 'skip') return 'You skipped. Waiting for the others.';
    if (votedName !== null) return `You voted for ${votedName}. Waiting for the others.`;
    if (last) {
      return mustStay === 1
        ? 'Pick who stays behind. The person with the most votes stays.'
        : `Pick who stays behind. The ${mustStay} people with the most votes stay.`;
    }
    return 'Pick someone, or skip. The person with the most votes starts 6 AM with one vote against them.';
  };

  return (
    <div className="flex min-h-14 shrink-0 flex-wrap items-center justify-between gap-2 border-t-2 border-black bg-night-panel-2 px-3 py-2 [@media(max-height:500px)]:min-h-0 [@media(max-height:500px)]:py-1">
      <p role="status" className={`min-w-0 flex-1 basis-40 text-xs ${asking ? 'text-sm font-bold text-white' : 'text-slate-200'}`}>
        {text()}
        {view.stage === 'voting' && !asking && (
          <span className="ml-1 whitespace-nowrap text-slate-400">
            {votesIn} of {voters} voted.
          </span>
        )}
      </p>
      {asking ? (
        <div className="flex gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="min-h-10 touch-manipulation rounded-xl border border-slate-500 bg-slate-800 px-3 text-xs font-bold text-slate-100 transition hover:bg-slate-700 focus-visible:outline-3 focus-visible:outline-cyan-300"
          >
            Cancel
          </button>
          <button
            ref={confirmRef}
            type="button"
            // Holding Enter on a person must not run on into this button.
            onKeyDown={e => e.repeat && e.preventDefault()}
            onClick={onConfirm}
            className="inline-flex min-h-10 touch-manipulation items-center gap-1.5 rounded-xl border border-rose-300 bg-rose-600 px-4 text-xs font-black text-white transition hover:bg-rose-500 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-cyan-300"
          >
            <Check className="h-4 w-4" />
            {skipping ? 'Skip vote' : 'Lock in vote'}
          </button>
        </div>
      ) : (
        !last &&
        view.canVote && (
          <button
            type="button"
            onClick={onSkip}
            className="inline-flex min-h-10 touch-manipulation items-center gap-1.5 rounded-xl border border-amber-500/60 bg-amber-500/15 px-4 text-xs font-bold text-amber-100 transition hover:bg-amber-500/30 focus-visible:outline-3 focus-visible:outline-cyan-300"
          >
            <SkipForward className="h-4 w-4" />
            Skip
          </button>
        )
      )}
    </div>
  );
}
