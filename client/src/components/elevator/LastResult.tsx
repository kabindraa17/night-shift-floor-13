import type { MeetingResult } from '@ns13/shared';
import { Armchair, DoorClosed } from 'lucide-react';
import { BotAvatar } from '../BotAvatar';
import { lastElevatorOutcome, shortName, type Person } from './people';
import { ShutDoors } from './ShutDoors';
import { useSize } from './useSize';

interface LastResultProps {
  result: MeetingResult;
  inside: Person[];
  /** False for someone who missed the elevator. They only learn who was named, not who got away. */
  sawInside: boolean;
}

/** 6 AM. The doors close, and the people voted out are left standing in the hallway with you. */
export function LastResult({ result, inside, sawInside }: LastResultProps) {
  const [ref, { w, h }] = useSize<HTMLDivElement>();
  const { staying, spared, leaving } = lastElevatorOutcome(result, inside);
  // Whoever keeps the doors open must stay in view, so the others stand to either side of the gap.
  const jammed = spared.length > 0;
  const onTheLeft = Math.ceil(staying.length / 2);
  const gap = jammed ? Math.min(w * 0.3, 200) : 0;
  const slots = Math.max(1, jammed ? onTheLeft * 2 : staying.length);
  const size = Math.round(Math.max(56, Math.min(240, h * 0.55, (w * 0.95 - gap) / slots / 0.8)));
  const place = Math.min(Math.max(size * 0.8, 110), (w * 0.95 - gap) / slots);
  const riderSize = Math.round(Math.min(230, h * 0.55, w * 0.4));
  const inDoorway = jammed ? spared : sawInside ? leaving : [];
  const riderPlace = Math.min(riderSize * 0.5, Math.min(w * 0.7, 440) / Math.max(1, inDoorway.length));

  return (
    <div ref={ref} className="relative isolate h-full w-full overflow-hidden bg-[#0b0d12]">
      <ShutDoors closing gapPct={jammed ? 34 : 0}>
        <div className="absolute inset-0 bg-gradient-to-b from-amber-100/60 to-amber-950/40" />
        <div className="absolute inset-x-0 bottom-0 flex justify-center">
          {inDoorway.map(p => (
            <span key={p.playerId} className="flex justify-center" style={{ width: riderPlace }}>
              <BotAvatar botId={p.botId} size={riderSize} />
            </span>
          ))}
        </div>
      </ShutDoors>

      {jammed && (
        <p className="absolute inset-x-0 top-1 z-20 mx-auto flex w-fit max-w-[94%] items-center gap-2 rounded-lg border-2 border-emerald-300 bg-emerald-950 px-3 py-1.5 text-xs font-bold text-emerald-50 shadow-2xl">
          <Armchair className="h-5 w-5 shrink-0 text-emerald-300" />
          <span>Reserved seat: {spared.map(p => shortName(p.name).text).join(', ')}</span>
        </p>
      )}

      <ul className="absolute inset-x-0 bottom-0 z-10 flex justify-center" style={{ paddingRight: (slots - staying.length) * place }}>
        {staying.map((p, i) => (
          <li
            key={p.playerId}
            className="flex flex-col items-center justify-end"
            style={{ width: place, marginRight: i + 1 === onTheLeft ? gap : 0 }}
          >
            <span className="z-10 max-w-full rounded-md border border-rose-300 bg-rose-950 px-1.5 py-0.5 text-center text-[11px] leading-tight font-bold [overflow-wrap:anywhere] text-rose-50">
              {shortName(p.name).text}
              {p.isMe && ' (you)'}
              <span className="flex items-center justify-center gap-0.5 text-[10px] text-rose-200">
                <DoorClosed className="h-3 w-3" />
                Stays
              </span>
            </span>
            <BotAvatar botId={p.botId} size={size} />
          </li>
        ))}
      </ul>
    </div>
  );
}
