import {
  RADIO_PHRASES,
  RADIO_RULES,
  roleCanTakedown,
  type ActionAck,
  type NightAction,
  type RadioMessageView,
  type RadioView
} from '@ns13/shared';
import { radioNoise } from './NightManagerEngine.js';
import { isSuspended } from './PunishmentEngine.js';
import type { ManagedRoom, ServerPlayer } from './serverTypes.js';

type Heard = Omit<RadioMessageView, 'ageSec'> & { atSec: number };

/** A call bots may answer. Shared by everyone who heard it, so only a few of them come. */
export interface RadioCall {
  roomId: string;
  untilSec: number;
  takers: number;
}

export interface RadioState {
  inbox: Map<string, { count: number; messages: Heard[] }>;
  sendReady: Map<string, number>;
  jamUntilSec: number;
  jamReady: Map<string, number>;
  /** Who is jamming right now. */
  jammerId: string | null;
  tapUntil: Map<string, number>;
  tapReady: Map<string, number>;
  /** The latest call each bot has heard and not yet thought about. */
  calls: Map<string, RadioCall>;
  nextBotSec: number;
}

const FIRST_JAM_SEC = 20;
const CALL_SEC = 10;

export function createRadioState(): RadioState {
  return {
    inbox: new Map(), sendReady: new Map(), jamUntilSec: 0, jamReady: new Map(), jammerId: null,
    tapUntil: new Map(), tapReady: new Map(), calls: new Map(), nextBotSec: 15
  };
}

const left = (room: ManagedRoom, at: number | undefined, fallback = 0): number =>
  Math.max(0, Math.ceil((at ?? fallback) - room.elapsedSec));

const isJammed = (room: ManagedRoom): boolean => room.night.radio.jamUntilSec > room.elapsedSec;

function canUse(room: ManagedRoom, p: ServerPlayer): ActionAck {
  if (room.phase !== 'playing') return { ok: false, error: 'The radio only works during a shift.' };
  if (!p.alive) return { ok: false, error: 'Ghosts cannot use the radio.' };
  if (p.inShaftId) return { ok: false, error: 'No signal inside a service shaft.' };
  return { ok: true };
}

/** Message numbers are counted per listener, so a gap never reveals that others are talking in private. */
function deliver(room: ManagedRoom, to: ServerPlayer, msg: Omit<Heard, 'id' | 'atSec'>): void {
  const { inbox } = room.night.radio;
  const box = inbox.get(to.id) ?? { count: 0, messages: [] };
  box.count += 1;
  box.messages.push({ ...msg, id: `r${box.count}`, atSec: room.elapsedSec });
  if (box.messages.length > RADIO_RULES.HISTORY) box.messages.shift();
  inbox.set(to.id, box);
  to.privateDirty = true;
}

export function sendRadio(
  room: ManagedRoom,
  actor: ServerPlayer,
  { phrase, roomId, toId, personId }: Extract<NightAction, { kind: 'radio_send' }>
): ActionAck {
  const usable = canUse(room, actor);
  if (!usable.ok) return usable;
  const { radio } = room.night;
  const wait = left(room, radio.sendReady.get(actor.id));
  if (wait > 0) return { ok: false, error: `Radio recharging (${wait}s).` };
  const place = room.arena.rooms.find(r => r.id === roomId);
  if (!place || !Object.hasOwn(RADIO_PHRASES, phrase)) return { ok: false, error: 'Unknown message.' };
  if (phrase === 'manager' && !room.settings.nightManager) return { ok: false, error: 'Unknown message.' };

  // Only what everyone knows decides who can be named, so a refusal never reveals a hidden death.
  const known = (id: unknown): ServerPlayer | null => {
    const p = typeof id === 'string' ? room.players.get(id) : undefined;
    return p && !p.publiclyDead && p.id !== actor.id ? p : null;
  };
  const to = toId === null ? null : known(toId);
  if (toId !== null && !to) return { ok: false, error: 'Nobody by that name is on shift.' };
  const person = phrase === 'saw' ? known(personId) : null;
  if (phrase === 'saw' && !person) return { ok: false, error: 'Choose who you saw.' };

  const text = RADIO_PHRASES[phrase].replace('{room}', place.name).replace('{person}', person?.name ?? '');
  const jammed = isJammed(room);
  const voice = { fromName: actor.disguisedName ?? actor.name, fromBotId: actor.disguisedAsBotId ?? actor.botId };
  const clear = jammed ? { text: null, fromName: null, fromBotId: null } : { text, ...voice };
  const call: RadioCall | null =
    !jammed && (phrase === 'help' || phrase === 'meet')
      ? { roomId, untilSec: room.elapsedSec + CALL_SEC, takers: 0 }
      : null;

  radio.sendReady.set(actor.id, room.elapsedSec + RADIO_RULES.SEND_COOLDOWN_SEC);
  deliver(room, actor, { ...clear, heard: 'mine', toName: to?.name ?? null });
  for (const p of room.players.values()) {
    if (p.id === actor.id) continue;
    if (!to || p.id === to.id) {
      deliver(room, p, { ...clear, heard: to ? 'me' : 'all', toName: null });
      if (p.isBot && p.alive && call) radio.calls.set(p.id, call);
    } else if (!p.alive || (radio.tapUntil.get(p.id) ?? 0) > room.elapsedSec) {
      deliver(room, p, { ...clear, heard: 'tapped', toName: jammed ? null : to.name });
    }
  }
  if (room.settings.nightManager) radioNoise(room, actor);
  return { ok: true };
}

function canMeddle(room: ManagedRoom, actor: ServerPlayer): ActionAck {
  if (!roleCanTakedown(actor.role)) return { ok: false, error: 'Your radio cannot do that.' };
  if (isSuspended(room, actor.id)) return { ok: false, error: 'You are suspended until the next meeting.' };
  return canUse(room, actor);
}

export function jamRadio(room: ManagedRoom, actor: ServerPlayer): ActionAck {
  const usable = canMeddle(room, actor);
  if (!usable.ok) return usable;
  const { radio } = room.night;
  const wait = left(room, radio.jamReady.get(actor.id), FIRST_JAM_SEC);
  if (wait > 0) return { ok: false, error: `Jammer recharging (${wait}s).` };
  radio.jamUntilSec = room.elapsedSec + RADIO_RULES.JAM_SEC;
  radio.jammerId = actor.id;
  radio.jamReady.set(actor.id, room.elapsedSec + RADIO_RULES.JAM_COOLDOWN_SEC);
  actor.privateDirty = true;
  return { ok: true };
}

export function tapRadio(room: ManagedRoom, actor: ServerPlayer): ActionAck {
  const usable = canMeddle(room, actor);
  if (!usable.ok) return usable;
  const { radio } = room.night;
  const wait = left(room, radio.tapReady.get(actor.id));
  if (wait > 0) return { ok: false, error: `Scanner recharging (${wait}s).` };
  radio.tapUntil.set(actor.id, room.elapsedSec + RADIO_RULES.TAP_SEC);
  radio.tapReady.set(actor.id, room.elapsedSec + RADIO_RULES.TAP_COOLDOWN_SEC);
  actor.privateDirty = true;
  return { ok: true };
}

/** Jamming, listening in and calls for help do not outlast the round. */
export function onMeetingStart(room: ManagedRoom): void {
  const { radio } = room.night;
  radio.jamUntilSec = 0;
  radio.tapUntil.clear();
  radio.calls.clear();
}

export function radioFor(room: ManagedRoom, p: ServerPlayer): RadioView | null {
  if (!room.settings.radio) return null;
  const { radio } = room.night;
  return {
    sendWaitSec: left(room, radio.sendReady.get(p.id)),
    messages: (radio.inbox.get(p.id)?.messages ?? []).map(({ atSec, ...m }) => ({
      ...m,
      ageSec: Math.floor(room.elapsedSec - atSec)
    })),
    killer:
      p.alive && roleCanTakedown(p.role)
        ? {
            jamLeftSec: radio.jammerId === p.id ? left(room, radio.jamUntilSec) : 0,
            jamWaitSec: left(room, radio.jamReady.get(p.id), FIRST_JAM_SEC),
            tapLeftSec: left(room, radio.tapUntil.get(p.id)),
            tapWaitSec: left(room, radio.tapReady.get(p.id))
          }
        : null
  };
}
