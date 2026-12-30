import type { MeetingView, OfferMeetingView } from '@ns13/shared';
import { ShutDoors } from './ShutDoors';

/** For someone alive who was not there when the doors closed. It must not give away anything said inside. */
export function MissedElevator({ view, offer }: { view: MeetingView; offer: OfferMeetingView }) {
  const last = view.kind === 'last_elevator';
  return (
    <div className="ns13-ui fixed inset-0 z-40 flex items-center justify-center bg-[#050810]/92 p-4 backdrop-blur-md">
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-night-border bg-night-panel text-center shadow-2xl" role="status">
        <div className="relative h-60 overflow-hidden border-b-4 border-black bg-[#0b0d12] [@media(max-height:500px)]:h-32">
          <ShutDoors lit />
        </div>
        <div className="p-5">
          <h2 className="text-lg font-bold text-white">{last ? 'You missed the last elevator' : 'You missed the elevator'}</h2>
          <p className="mt-1.5 text-sm text-slate-300">
            {last
              ? 'It is too full, and the people in it are choosing who stays behind.'
              : `${offer.attendeeIds.length} people are talking without you. They can vote for you.`}
          </p>
          <p className="mt-3 font-mono text-xs text-slate-400">
            {view.stage === 'discussion' ? 'Talking' : 'Voting'}: {Math.ceil(view.stageRemainingSec)}s
          </p>
        </div>
      </div>
    </div>
  );
}
