import { useEffect, useRef, useState } from 'react';
import type { ArenaBlueprint, ChatMessage, MeetingView, OfferMeetingView, PlayerPublicState } from '@ns13/shared';
import { sound } from '../../audio/SoundEngine';
import { ChatPanel } from '../ChatPanel';
import { CallLog } from './CallLog';
import { CrowdScene } from './CrowdScene';
import { DoorSide } from './DoorSide';
import { ElevatorHeader } from './ElevatorHeader';
import { ElevatorResult } from './ElevatorResult';
import { MissedElevator } from './MissedElevator';
import { sortPeople } from './people';
import { VoteBar } from './VoteBar';
import './elevator.css';

interface ElevatorMeetingProps {
  view: MeetingView;
  offer: OfferMeetingView;
  arena: ArenaBlueprint;
  roomPlayers: PlayerPublicState[];
  localPlayerId: string;
  localAlive: boolean;
  currentRoomName: string;
  chatLog: ChatMessage[];
  onVote: (targetId: string) => void;
  onSendChat: (text: string, quick?: boolean) => void;
}

/** A meeting in The Offer: the people who made it to the elevator, stuck in it together. */
export function ElevatorMeeting({
  view,
  offer,
  arena,
  roomPlayers,
  localPlayerId,
  localAlive,
  currentRoomName,
  chatLog,
  onVote,
  onSendChat
}: ElevatorMeetingProps) {
  /** A player id, 'skip', or null. Nothing is sent until it is confirmed. */
  const [picked, setPicked] = useState<string | null>(null);
  const confirmRef = useRef<HTMLButtonElement | null>(null);
  const pickedFrom = useRef<HTMLElement | null>(null);

  // On the window, because a click on a name leaves nothing in the scene focused.
  useEffect(() => {
    if (picked === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPicked(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [picked]);

  // The confirm button is gone once nobody is picked, so a keyboard user goes back to where they were.
  useEffect(() => {
    if (picked === null) pickedFrom.current?.focus({ preventScroll: true });
  }, [picked]);

  const sawInside = offer.attending || !localAlive;
  if (!sawInside && view.stage !== 'reveal') return <MissedElevator view={view} offer={offer} />;

  const last = view.kind === 'last_elevator';
  const people = sortPeople(view.seats, offer, localPlayerId);
  const choices = last ? people.inside : [...people.inside, ...people.absent];
  const nameOf = (id: string | null) => choices.find(p => p.playerId === id)?.name ?? null;
  // The vote can close, or a person can leave, while they are picked.
  const pick = view.canVote && (nameOf(picked) !== null || (picked === 'skip' && !last)) ? picked : null;

  const choose = (id: string, byKeyboard: boolean) => {
    pickedFrom.current = byKeyboard && document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setPicked(id);
    if (byKeyboard) window.requestAnimationFrame(() => confirmRef.current?.focus());
  };
  const confirm = () => {
    if (pick === null) return;
    setPicked(null);
    sound.play('vote');
    onVote(pick);
  };
  const picking = { canPick: view.canVote, pickedId: pick, myVoteId: view.myVote, onPick: choose };

  return (
    <div className="ns13-ui fixed inset-0 z-40 flex items-center justify-center bg-[#050810]/92 p-3 backdrop-blur-md max-sm:p-1.5 [@media(max-height:500px)]:p-1.5">
      <div
        role="dialog"
        aria-label={last ? 'The last elevator' : 'Elevator stop'}
        className="flex h-full w-full lg:max-h-[800px] max-w-6xl flex-col overflow-hidden rounded-xl border-4 border-black bg-night-panel shadow-2xl"
      >
        <ElevatorHeader view={view} offer={offer} peopleInside={people.inside.length} />

        {view.stage === 'reveal' && view.result ? (
          <ElevatorResult view={view} result={view.result} people={people} sawInside={sawInside} />
        ) : (
          <div className="ns13-lift">
            <div className="ns13-lift-main">
              <div className="ns13-lift-floor">
                <div className="ns13-lift-car">
                  <CrowdScene people={people.inside} chatLog={chatLog} alarm={last} {...picking} />
                </div>
                <DoorSide absent={people.absent} dead={people.dead} last={last} {...picking} />
              </div>
              <VoteBar
                view={view}
                alive={localAlive}
                pickedName={nameOf(pick)}
                skipping={pick === 'skip'}
                votedName={nameOf(view.myVote)}
                votesIn={people.inside.filter(p => p.hasVoted).length}
                voters={people.inside.length}
                confirmRef={confirmRef}
                onSkip={() => choose('skip', false)}
                onConfirm={confirm}
                onCancel={() => setPicked(null)}
              />
            </div>

            <div className="ns13-lift-side gap-2 bg-night-bg p-2">
              <CallLog entries={offer.callLog} />
              <div className="ns13-lift-chat">
                <ChatPanel
                  messages={chatLog}
                  title="In the elevator"
                  localAlive={localAlive}
                  canSend
                  showQuickCallouts={localAlive}
                  canSkip={!last}
                  currentRoomName={currentRoomName}
                  arena={arena}
                  players={roomPlayers}
                  onSend={onSendChat}
                />
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
