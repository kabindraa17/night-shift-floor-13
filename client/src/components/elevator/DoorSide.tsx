import { Bot, Check, DoorClosed, TriangleAlert } from 'lucide-react';
import { BotAvatar } from '../BotAvatar';
import { describePerson, shortName, type Person } from './people';

interface DoorSideProps {
  absent: Person[];
  dead: Person[];
  /** At 6 AM the people outside are already left behind, so nobody can vote for them. */
  last: boolean;
  canPick: boolean;
  pickedId: string | null;
  myVoteId: string | null;
  onPick: (id: string, byKeyboard: boolean) => void;
}

/** The closed doors, with a list of who is on the wrong side of them. */
export function DoorSide({ absent, dead, last, canPick, pickedId, myVoteId, onPick }: DoorSideProps) {
  return (
    <aside
      aria-label="Not in the elevator"
      data-empty={absent.length + dead.length === 0}
      className="ns13-lift-doors ns13-steel relative p-2"
    >
      <div className="pointer-events-none absolute ns13-lift-seam inset-y-0 left-1/2 w-1 -translate-x-1/2 bg-black/70" />
      <h3 className="relative inline-flex items-center gap-1 rounded bg-black/75 px-2 py-1 text-[11px] font-bold text-amber-200">
        <DoorClosed className="h-3.5 w-3.5 shrink-0" />
        {absent.length === 0 ? 'Everyone alive is here' : last ? 'Left behind' : 'Not here'}
      </h3>
      {absent.length > 0 && (
        <ul className="relative">
          {absent.map(p => {
            const state = { picked: pickedId === p.playerId, myVote: myVoteId === p.playerId };
            const chosen = state.picked || state.myVote;
            const { text, isBot } = shortName(p.name);
            const look = `flex w-full min-h-9 items-center gap-1.5 rounded-lg border px-1.5 py-1 text-left text-[11px] font-bold ${
              chosen ? 'border-rose-300 bg-rose-950 text-rose-50' : 'border-white/15 bg-[#0a0d14]/90 text-slate-200'
            }`;
            const content = (
              <>
                <BotAvatar botId={p.botId} size={26} className={last ? 'grayscale' : ''} />
                <span className="min-w-0 flex-1 leading-tight">
                  <span className="flex items-center gap-1">
                    <span className="[overflow-wrap:anywhere]">{text}</span>
                    {isBot && <Bot className="h-3 w-3 shrink-0 text-slate-400" />}
                  </span>
                  {p.marks > 0 && (
                    <span className="flex items-center gap-0.5 text-[10px] text-amber-300">
                      <TriangleAlert className="h-3 w-3 shrink-0" />
                      {p.marks} against
                    </span>
                  )}
                  {chosen && <span className="block text-[10px] text-rose-200">{state.myVote ? 'Your vote' : 'Vote?'}</span>}
                </span>
                {chosen && <Check className="h-3.5 w-3.5 shrink-0" />}
              </>
            );
            return (
              <li key={p.playerId}>
                {last ? (
                  <span className={look}>{content}</span>
                ) : (
                  <button
                    type="button"
                    disabled={!canPick}
                    aria-pressed={chosen}
                    aria-label={`${describePerson(p, state)}. Not here`}
                    onClick={e => onPick(p.playerId, e.detail === 0)}
                    className={`${look} touch-manipulation transition focus-visible:outline-3 focus-visible:outline-cyan-300 enabled:cursor-pointer enabled:hover:border-rose-300`}
                  >
                    {content}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {dead.length > 0 && (
        <p className="relative rounded bg-black/75 px-2 py-1 text-[11px] leading-snug text-slate-300">
          <span className="font-bold text-slate-200">Dead: </span>
          {dead.map((p, i) => (
            <span key={p.playerId}>
              {i > 0 && ', '}
              <s className="decoration-rose-400">{shortName(p.name).text}</s>
            </span>
          ))}
        </p>
      )}
    </aside>
  );
}
