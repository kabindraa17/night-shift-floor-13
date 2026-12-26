import { useEffect, useRef, useState } from 'react';
import {
  RADIO_PHRASES,
  type ArenaBlueprint,
  type PlayerPublicState,
  type RadioMessageView,
  type RadioPhrase,
  type RadioView
} from '@ns13/shared';
import { Ear, Radio, X, ZapOff } from 'lucide-react';
import { sound } from '../audio/SoundEngine';
import type { GameActions } from '../net/gameActions';

const SHOWN_SEC = 12;
const PLAIN: readonly RadioPhrase[] = ['at', 'meet', 'help', 'avoid', 'manager'];
const FIELD =
  'mt-0.5 w-full rounded-lg border border-slate-600 bg-slate-900 px-2 py-1.5 text-xs font-semibold text-white';

function Message({ m }: { m: RadioMessageView }) {
  const who = m.heard === 'mine' ? 'You' : m.fromName;
  const to = m.toName ? ` to ${m.toName}` : m.heard === 'me' ? ' to you' : '';
  return (
    <li
      className={`rounded-lg border-l-4 bg-[#0B101D]/92 px-2 py-1.5 text-xs leading-snug text-slate-100 shadow-xl ${
        m.text === null ? 'border-slate-500' : m.heard === 'tapped' ? 'border-rose-400' : m.heard === 'me' ? 'border-amber-300' : 'border-cyan-400'
      }`}
    >
      {m.text === null ? (
        <span className="text-slate-300 italic">{m.heard === 'mine' ? 'Your message was jammed' : 'Static… someone is jamming the radio'}</span>
      ) : (
        <>
          <span className="font-bold">{who}</span>
          <span className="text-slate-300">
            {to}
            {m.heard === 'tapped' ? ' (overheard)' : ''}:
          </span>{' '}
          {m.text}
        </>
      )}
    </li>
  );
}

/** The newest messages, shown for a few seconds. */
export function RadioFeed({ radio, touch }: { radio: RadioView | null; touch: boolean }) {
  const lastId = radio?.messages.at(-1)?.id ?? null;
  const lastMine = radio?.messages.at(-1)?.heard === 'mine';
  const seenRef = useRef(lastId);
  useEffect(() => {
    if (lastId === seenRef.current) return;
    seenRef.current = lastId;
    if (lastId && !lastMine) sound.play('radio');
  }, [lastId, lastMine]);

  const fresh = (radio?.messages ?? []).filter(m => m.ageSec < SHOWN_SEC).slice(touch ? -2 : -3);
  if (fresh.length === 0) return null;
  return (
    <ul
      role="log"
      aria-label="Radio messages"
      className={`pointer-events-none absolute z-[25] space-y-1.5 ${
        touch
          ? 'bottom-[19.25rem] left-3 w-72 [&_li:not(:last-child)]:hidden [@media(max-height:500px)]:bottom-[7rem] [@media(max-height:500px)]:left-1/2 [@media(max-height:500px)]:w-60 [@media(max-height:500px)]:-translate-x-1/2'
          : 'top-14 right-[16.25rem] w-64'
      }`}
    >
      {fresh.map(m => (
        <Message key={m.id} m={m} />
      ))}
    </ul>
  );
}

interface RadioPanelProps {
  radio: RadioView | null;
  arena: ArenaBlueprint;
  players: readonly PlayerPublicState[];
  localPlayerId: string;
  /** Name of the room the player is standing in. */
  currentRoomName: string;
  managerOn: boolean;
  open: boolean;
  touch: boolean;
  keyCap: string;
  onOpenChange: (open: boolean) => void;
  actions: GameActions;
}

export function RadioPanel({
  radio, arena, players, localPlayerId, currentRoomName, managerOn, open, touch, keyCap, onOpenChange, actions
}: RadioPanelProps) {
  const [toId, setToId] = useState('');
  const [personId, setPersonId] = useState('');
  /** Null follows the player from room to room. */
  const [pickedRoom, setPickedRoom] = useState<string | null>(null);
  if (!radio) return null;

  const others = players.filter(p => p.id !== localPlayerId && p.alive);
  const here = arena.rooms.find(r => r.name === currentRoomName) ?? arena.rooms[0];
  const place = arena.rooms.find(r => r.id === pickedRoom) ?? here;
  const target = others.find(p => p.id === toId) ?? null;
  const person = others.find(p => p.id === personId) ?? null;
  const waiting = radio.sendWaitSec > 0;
  const { killer } = radio;

  const send = (phrase: RadioPhrase) => {
    actions.night({
      kind: 'radio_send', phrase, roomId: place.id, toId: target?.id ?? null, personId: phrase === 'saw' ? (person?.id ?? null) : null
    });
    setPickedRoom(null);
    onOpenChange(false);
  };
  const say = (phrase: RadioPhrase) =>
    RADIO_PHRASES[phrase].replace('{room}', place.name).replace('{person}', person?.name ?? '…');
  const SAY =
    'w-full rounded-lg border border-slate-600 bg-slate-800/90 px-2.5 py-2 text-left text-xs font-semibold text-white transition hover:border-cyan-400 disabled:opacity-45';

  return (
    <>
      <button
        type="button"
        aria-label="Radio"
        aria-expanded={open}
        title="Walkie-talkie"
        onClick={e => {
          e.currentTarget.blur();
          onOpenChange(!open);
        }}
        className={`absolute z-20 inline-flex items-center gap-1.5 rounded-xl border-2 border-slate-700 bg-[#0B101D]/92 px-2.5 py-2 font-mono text-[11px] font-black text-slate-200 shadow-2xl transition hover:border-cyan-400 ${
          touch
            ? 'min-h-10 bottom-[15rem] left-3 [@media(max-height:500px)]:bottom-[6rem]! [@media(max-height:500px)]:left-36!'
            : 'bottom-11 left-20 sm:left-[22.7rem]'
        }`}
      >
        <Radio className="h-4 w-4 text-cyan-300" />
        {!touch && <span>{keyCap}</span>}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Walkie-talkie"
          className="absolute bottom-3 left-1/2 z-40 max-h-[calc(100%-1.5rem)] w-80 max-w-[calc(100vw-24px)] -translate-x-1/2 overflow-y-auto rounded-2xl border-2 border-cyan-500/50 bg-[#0B101D]/97 p-3 shadow-2xl [@media(max-height:500px)]:w-[30rem]"
        >
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-1.5 font-mono text-xs font-black text-cyan-200">
              <Radio className="h-4 w-4" />
              Walkie-talkie
            </h3>
            <button
              type="button"
              aria-label="Close radio"
              onClick={() => onOpenChange(false)}
              className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-1 grid grid-cols-2 gap-2">
            <label className="text-[11px] text-slate-300">
              Talk to
              <select
                value={target?.id ?? ''}
                onChange={e => {
                  setToId(e.target.value);
                  e.target.blur();
                }}
                className={FIELD}
              >
                <option value="">Everyone</option>
                {others.map(p => (
                  <option key={p.id} value={p.id}>
                    Only {p.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-[11px] text-slate-300">
              Room
              <select
                value={place.id}
                onChange={e => {
                  setPickedRoom(e.target.value);
                  e.target.blur();
                }}
                className={FIELD}
              >
                {arena.rooms.map(r => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="mt-2 grid gap-1.5 [@media(max-height:500px)]:grid-cols-2">
            {PLAIN.filter(p => p !== 'manager' || managerOn).map(p => (
              <button key={p} type="button" disabled={waiting} onClick={() => send(p)} className={SAY}>
                {say(p)}
              </button>
            ))}
            <div className="flex gap-1.5">
              <select
                aria-label="Who you saw"
                value={person?.id ?? ''}
                onChange={e => {
                  setPersonId(e.target.value);
                  e.target.blur();
                }}
                className={`${FIELD} mt-0! w-28! shrink-0`}
              >
                <option value="">I saw…</option>
                {others.map(p => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              <button type="button" disabled={waiting || !person} onClick={() => send('saw')} className={SAY}>
                {person ? say('saw') : 'Choose who you saw'}
              </button>
            </div>
          </div>
          {waiting && <p className="mt-1.5 text-[11px] text-slate-300">Ready in {radio.sendWaitSec}s</p>}

          {killer && (
            <div className="mt-2 grid grid-cols-2 gap-1.5 border-t border-slate-700 pt-2">
              <button
                type="button"
                disabled={killer.jamWaitSec > 0}
                onClick={() => actions.night({ kind: 'radio_jam' })}
                className="flex items-center gap-1.5 rounded-lg border border-rose-500/70 bg-rose-950/80 px-2.5 py-2 text-left text-xs font-semibold text-rose-100 disabled:opacity-55"
              >
                <ZapOff className="h-4 w-4 shrink-0" />
                {killer.jamLeftSec > 0 ? `Jamming ${killer.jamLeftSec}s` : killer.jamWaitSec > 0 ? `Jam in ${killer.jamWaitSec}s` : 'Jam all radios'}
              </button>
              <button
                type="button"
                disabled={killer.tapWaitSec > 0}
                onClick={() => actions.night({ kind: 'radio_tap' })}
                className="flex items-center gap-1.5 rounded-lg border border-rose-500/70 bg-rose-950/80 px-2.5 py-2 text-left text-xs font-semibold text-rose-100 disabled:opacity-55"
              >
                <Ear className="h-4 w-4 shrink-0" />
                {killer.tapLeftSec > 0 ? `Listening ${killer.tapLeftSec}s` : killer.tapWaitSec > 0 ? `Listen in ${killer.tapWaitSec}s` : 'Listen in'}
              </button>
            </div>
          )}

          {radio.messages.length > 0 && (
            <ul className="mt-2 space-y-1.5 border-t border-slate-700 pt-2 [@media(max-height:500px)]:hidden">
              {radio.messages.slice(-4).map(m => (
                <Message key={m.id} m={m} />
              ))}
            </ul>
          )}
        </div>
      )}
    </>
  );
}
