import { OFFER_RULES, type CallLogEntry, type NightAction, type OfferView, type Vec2 } from '@ns13/shared';
import { Armchair, Check, DoorOpen, Phone, PhoneCall, PhoneMissed, PhoneOff, X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { sound } from '../audio/SoundEngine';

const RING_EVERY_MS = 1800;

/** Seats and power, shown where other modes show the task total. */
export function SeatMeter({ offer }: { offer: OfferView }) {
  return (
    <div className="rounded-xl border-2 border-slate-700/90 bg-[#0B101D]/90 px-2.5 py-2 font-mono shadow-2xl backdrop-blur-sm">
      <div className="flex items-center justify-between text-[11px] font-black text-slate-100">
        <span className="inline-flex items-center gap-1.5">
          <Armchair className="h-3.5 w-3.5 text-amber-300" />
          {offer.seats} seats at 6 AM
        </span>
        <span className="text-emerald-300">{offer.powerPct}%</span>
      </div>
      <div className="relative mt-1 h-3 w-full overflow-hidden rounded-md border border-slate-700 bg-slate-950">
        <div
          className="h-full bg-gradient-to-r from-emerald-500 to-teal-300 transition-all duration-300"
          style={{ width: `${offer.powerPct}%` }}
        />
        {OFFER_RULES.POWER_STEPS.map(step => (
          <div key={step} className="absolute inset-y-0 w-0.5 bg-amber-300" style={{ left: `${step}%` }} />
        ))}
      </div>
      <p className="mt-1 text-[10px] text-slate-300">
        {offer.nextSeatAtPct === null
          ? 'The elevator is at full power'
          : `Jobs power the elevator: one more seat at ${offer.nextSeatAtPct}%`}
      </p>
    </div>
  );
}

/** The player's own deal. Only they can see it. */
export function DebtCard({ offer }: { offer: OfferView }) {
  const debt = offer.debt;
  if (!debt) return null;
  const tone =
    debt.status === 'paid'
      ? 'border-emerald-400/70 bg-emerald-950/90 text-emerald-100'
      : debt.status === 'broken'
        ? 'border-slate-600 bg-slate-950/90 text-slate-300'
        : 'border-rose-400/70 bg-rose-950/90 text-rose-100';
  return (
    <div className={`rounded-xl border-2 px-2.5 py-2 shadow-2xl backdrop-blur-sm ${tone}`} role="status">
      <p className="font-mono text-[11px] font-black">
        {debt.status === 'paid'
          ? 'Your seat is reserved'
          : debt.status === 'broken'
            ? 'You broke your deal'
            : 'You owe a favor'}
      </p>
      <p className="mt-0.5 text-[11px] leading-snug">
        {debt.status === 'paid'
          ? debt.safePassage
            ? 'No vote can take it, and the Night Manager leaves you alone. Be in the elevator at 6 AM.'
            : 'No vote can take it. Be in the elevator at 6 AM.'
          : debt.status === 'broken'
            ? 'No reserved seat. Another call may bring another offer.'
            : `${debt.terms} Finish it before 6 AM or you stay.`}
      </p>
      {debt.status === 'open' && debt.kind !== 'miss_stop' && (
        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-black/50">
          <div className="h-full bg-rose-300 transition-all duration-200" style={{ width: `${debt.progress * 100}%` }} />
        </div>
      )}
    </div>
  );
}

interface OfferHudProps {
  offer: OfferView;
  position: Vec2 | null;
  alive: boolean;
  onAction: (action: NightAction) => void;
}

/** The ringing, the call itself and the elevator countdown. */
export function OfferHud({ offer, position, alive, onAction }: OfferHudProps) {
  const ringing = offer.phones.find(p => p.state === 'ringing') ?? null;
  const at = useRef<{ from: Vec2 | null; phone: Vec2 | null }>({ from: null, phone: null });
  at.current = { from: position, phone: ringing };

  const ringingId = ringing?.id ?? null;
  useEffect(() => {
    if (!ringingId) return;
    const ring = () => {
      const { from, phone } = at.current;
      if (from && phone) sound.playSpatial('lure', phone.x - from.x, phone.y - from.y, OFFER_RULES.RING_HEAR_RADIUS);
    };
    ring();
    const timer = window.setInterval(ring, RING_EVERY_MS);
    return () => window.clearInterval(timer);
  }, [ringingId]);

  const { elevator, call } = offer;
  return (
    <>
      <div className="pointer-events-none absolute top-14 left-1/2 z-20 flex w-72 max-w-[calc(100%-24px)] -translate-x-1/2 flex-col gap-1.5 max-sm:top-auto max-sm:bottom-76">
        {alive && elevator.boardingSec !== null && (
          <div
            role="status"
            className={`rounded-xl border-2 px-3 py-2 text-center shadow-2xl ${
              elevator.inside ? 'border-emerald-400 bg-emerald-950/95 text-emerald-100' : 'border-amber-400 bg-amber-950/95 text-amber-100'
            }`}
          >
            <p className="inline-flex items-center gap-1.5 font-mono text-xs font-black">
              <DoorOpen className="h-4 w-4" />
              Doors close in {elevator.boardingSec}s
            </p>
            <p className="text-[11px]">{elevator.inside ? 'You are in the elevator.' : 'Get to the elevator to talk and vote.'}</p>
          </div>
        )}
        {alive && ringing && !call && (
          <div className="rounded-xl border border-rose-400/70 bg-[#1B0B12]/92 px-3 py-1.5 text-center text-[11px] text-rose-100 shadow-xl">
            <span className="inline-flex items-center gap-1.5 font-mono text-xs font-black">
              <PhoneCall className="h-3.5 w-3.5" />
              Phone ringing in {ringing.roomName} · {offer.ringSecondsLeft}s
            </span>
            <br />
            If nobody answers, the Night Manager comes to it.
          </div>
        )}
      </div>

      {call && (
        <div
          role="dialog"
          aria-label="Phone call"
          className="pointer-events-auto absolute bottom-28 left-1/2 z-30 w-[22rem] max-w-[calc(100%-24px)] -translate-x-1/2 rounded-2xl border-2 border-rose-500/70 bg-[#14070C]/96 p-4 text-slate-100 shadow-[0_0_60px_rgba(225,29,72,0.35)]"
        >
          <p className="flex items-center justify-between font-mono text-[11px] font-black text-rose-300">
            <span className="inline-flex items-center gap-1.5">
              <Phone className="h-3.5 w-3.5" />
              The Night Manager
            </span>
            <span>{call.secondsLeft}s</span>
          </p>
          <p className="mt-2 text-sm font-semibold">“{call.line}”</p>
          {call.terms && (
            <dl className="mt-2 space-y-1.5 text-xs leading-snug">
              <div>
                <dt className="font-bold text-rose-300">You do this</dt>
                <dd>{call.terms}</dd>
              </div>
              <div>
                <dt className="font-bold text-emerald-300">You get this</dt>
                <dd>{call.reward}</dd>
              </div>
            </dl>
          )}
          <div className="mt-3 flex gap-2">
            {call.terms && (
              <button
                type="button"
                onClick={() => onAction({ kind: 'offer_reply', accept: true })}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-rose-400 bg-rose-600/80 px-3 py-2 text-xs font-bold text-white transition hover:bg-rose-500"
              >
                <Check className="h-4 w-4" />
                Accept [1]
              </button>
            )}
            <button
              type="button"
              onClick={() => onAction({ kind: 'offer_reply', accept: false })}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-500 bg-slate-800 px-3 py-2 text-xs font-bold text-slate-100 transition hover:bg-slate-700"
            >
              {call.terms ? <X className="h-4 w-4" /> : <PhoneOff className="h-4 w-4" />}
              {call.terms ? 'Refuse [2]' : 'Hang up [2]'}
            </button>
          </div>
        </div>
      )}
    </>
  );
}

/** What the phones did since the last stop. It never says who picked up. */
export function CallLog({ entries }: { entries: readonly CallLogEntry[] }) {
  return (
    <section className="rounded-xl border border-rose-500/35 bg-rose-950/25 p-3">
      <h3 className="inline-flex items-center gap-1.5 text-xs font-bold text-rose-200">
        <Phone className="h-3.5 w-3.5" />
        Call log since the last stop
      </h3>
      {entries.length === 0 ? (
        <p className="mt-1 text-xs text-slate-300">No phone rang.</p>
      ) : (
        <ul className="mt-1.5 grid gap-x-4 gap-y-1 text-xs text-slate-200 sm:grid-cols-2">
          {entries.map((c, i) => (
            <li key={i} className="flex items-center gap-1.5">
              {c.answered ? (
                <PhoneCall className="h-3.5 w-3.5 shrink-0 text-rose-300" />
              ) : (
                <PhoneMissed className="h-3.5 w-3.5 shrink-0 text-slate-500" />
              )}
              <span className="shrink-0 font-mono text-slate-400">{c.clockLabel}</span>
              <span className="truncate">
                {c.roomName}: <b className={c.answered ? 'text-rose-200' : 'text-slate-400'}>{c.answered ? 'answered' : 'no answer'}</b>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
