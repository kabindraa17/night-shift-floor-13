import type { ChatMessage } from '@ns13/shared';
import { useSettings } from '../../settings/settings';
import { BotAvatar } from '../BotAvatar';
import { placeBubbles, type Rect, type Speaker } from './bubbles';
import { Car } from './Car';
import { NAME_WIDTH, NARROW_CAR, TAG_LINE, faceOf, layoutCrowd } from './crowdLayout';
import { describePerson, type Person } from './people';
import { PersonTag, tagLines } from './PersonTag';
import { SpeechBubbles } from './SpeechBubbles';
import { useSize } from './useSize';
import { useSpeech } from './useSpeech';

interface CrowdSceneProps {
  people: Person[];
  chatLog: ChatMessage[];
  alarm: boolean;
  /** Whether people can be picked right now. */
  canPick: boolean;
  pickedId: string | null;
  myVoteId: string | null;
  onPick: (id: string, byKeyboard: boolean) => void;
}

/** Everyone in the elevator, packed in rows. Names and speech are drawn over the crowd so nobody hides them. */
export function CrowdScene({ people, chatLog, alarm, canPick, pickedId, myVoteId, onPick }: CrowdSceneProps) {
  const { colorNames } = useSettings();
  const [ref, { w, h }] = useSize<HTMLDivElement>();
  const heard = useSpeech(chatLog);
  const { spots, rows, spacing } = layoutCrowd(people.length, w, h);

  const standing = spots.map((spot, i) => {
    const person = people[i];
    const state = {
      picked: pickedId === person.playerId,
      myVote: myVoteId === person.playerId,
      showColor: colorNames
    };
    const tagH = tagLines(person, state) * TAG_LINE + 2;
    const tag: Rect = { x: spot.x - spacing / 2 + 2, y: spot.top - tagH, w: spacing - 4, h: tagH };
    return { person, spot, state, tag };
  });

  const bubbles = placeBubbles(
    heard,
    new Map(standing.map(({ person, spot, tag }): [string, Speaker] => [person.playerId, { x: spot.x, y: tag.y }])),
    standing.map(s => s.tag),
    spots.map(faceOf),
    { w, h },
    w < NARROW_CAR ? 2 : 3
  );
  const speaking = new Set(bubbles.map(b => b.line.message.senderId));

  return (
    <div ref={ref} role="group" aria-label="People in the elevator" className="absolute inset-0 isolate overflow-clip bg-[#0b0d12]">
      {/* Clipped, not hidden: a hidden overflow still scrolls when a person at the edge gets focus. */}
      <Car width={w} height={h} alarm={alarm} />

      {standing.map(({ person, spot, state }, i) => (
        <button
          key={person.playerId}
          type="button"
          disabled={!canPick}
          aria-pressed={state.picked || state.myVote}
          aria-label={describePerson(person, state)}
          onClick={e => onPick(person.playerId, e.detail === 0)}
          className={`group absolute touch-manipulation rounded-2xl focus-visible:outline-4 focus-visible:-outline-offset-4 focus-visible:outline-cyan-300 ${
            canPick ? 'cursor-pointer' : 'cursor-default'
          }`}
          style={{ left: spot.x - spacing / 2, top: spot.top, width: spacing, height: spot.size, zIndex: spot.row + 1 }}
        >
          <span
            className="ns13-shuffle pointer-events-none absolute top-0 block"
            style={{
              left: (spacing - spot.size) / 2,
              animationDelay: `${-i * 0.9}s`,
              // The lamp hangs over the front, so the back rows stand in the dark.
              filter: `brightness(${state.picked || state.myVote ? 1.15 : 1 - (rows - 1 - spot.row) * 0.2}) drop-shadow(0 0 7px rgba(0,0,0,0.85))`
            }}
          >
            <BotAvatar botId={person.botId} size={Math.round(spot.size)} />
          </span>
          {canPick && (
            <span className="pointer-events-none absolute inset-x-1 inset-y-0 rounded-2xl bg-gradient-to-t from-rose-400/35 to-transparent opacity-0 transition group-hover:opacity-100" />
          )}
        </button>
      ))}

      <div className="pointer-events-none absolute inset-0 z-10 shadow-[inset_0_0_90px_30px_rgba(0,0,0,0.75)]" />

      {/* Clicking a name picks that person too. Keyboards and screen readers use the person instead. */}
      <div aria-hidden="true" className="absolute inset-0 z-30 pointer-events-none">
        <SpeechBubbles bubbles={bubbles} layer="tails" />
        {standing.map(({ person, state, tag }) => (
          <span
            key={person.playerId}
            title={person.name}
            onClick={canPick ? () => onPick(person.playerId, false) : undefined}
            className={`absolute flex items-end justify-center ${canPick ? 'pointer-events-auto cursor-pointer' : ''}`}
            style={{ left: tag.x, top: tag.y, width: tag.w, height: tag.h }}
          >
            <PersonTag person={person} {...state} speaking={speaking.has(person.playerId)} roomy={spacing >= NAME_WIDTH} />
          </span>
        ))}
        <SpeechBubbles bubbles={bubbles} layer="text" />
      </div>
    </div>
  );
}
