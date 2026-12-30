import type { DealStatus, MatchOutcome, OfferFate } from '@ns13/shared';
import { BotAvatar } from './BotAvatar';

const FATES: Record<OfferFate, { label: string; color: string }> = {
  escaped: { label: 'Escaped', color: 'text-emerald-300' },
  voted_off: { label: 'Voted off', color: 'text-amber-300' },
  collected: { label: 'Kept by the Night Manager', color: 'text-rose-300' },
  missed: { label: 'Missed the last elevator', color: 'text-slate-300' },
  caught: { label: 'Caught during the night', color: 'text-rose-300' }
};

const STATUS: Record<DealStatus, string> = { paid: 'Done', open: 'Never finished', broken: 'Broken' };

/** Who made which deal, once the match is over. */
export function OfferRecapList({ outcome }: { outcome: MatchOutcome }) {
  if (!outcome.offer) return null;
  return (
    <ul className="grid gap-2 sm:grid-cols-2">
      {outcome.offer.people.map(person => {
        const who = outcome.roleReveal.find(r => r.playerId === person.playerId);
        if (!who) return null;
        const fate = FATES[person.fate];
        return (
          <li
            key={person.playerId}
            className={`flex gap-2.5 rounded-xl border p-2.5 ${
              person.deals.length > 0 ? 'border-rose-500/50 bg-rose-950/25' : 'border-night-border bg-night-bg/80'
            }`}
          >
            <BotAvatar botId={who.botId} size={38} dead={!who.alive} />
            <div className="min-w-0 flex-1 text-xs leading-snug">
              <p className="flex flex-wrap items-baseline justify-between gap-x-2">
                <b className="truncate text-slate-100">{who.name}</b>
                <span className={`font-bold ${fate.color}`}>{fate.label}</span>
              </p>
              {person.deals.map((d, i) => (
                <p key={i} className="mt-1 text-rose-100">
                  <span className="text-slate-400">
                    {d.clockLabel}, {d.roomName}.
                  </span>{' '}
                  {d.terms} <b>{STATUS[d.status]}.</b>
                </p>
              ))}
              {person.deals.length === 0 && (
                <p className="mt-1 text-slate-400">
                  {person.refused > 0
                    ? `Turned down ${person.refused === 1 ? 'an offer' : `${person.refused} offers`}`
                    : 'Never got an offer'}
                </p>
              )}
              {person.deals.length > 0 && person.refused > 0 && (
                <p className="mt-1 text-slate-400">Also turned down {person.refused}</p>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
