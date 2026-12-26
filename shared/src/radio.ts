import type { ShiftBotId } from './types.js';

/** Contracts for walkie-talkies: short set messages during a shift, which killers can jam or listen in on. */

export const RADIO_RULES = {
  SEND_COOLDOWN_SEC: 8,
  JAM_SEC: 15,
  JAM_COOLDOWN_SEC: 60,
  TAP_SEC: 25,
  TAP_COOLDOWN_SEC: 50,
  /** Messages each player keeps. */
  HISTORY: 8
} as const;

/** Fixed phrases keep it quick to use on a phone and leave the real arguments to meetings. */
export const RADIO_PHRASES = {
  at: "I'm in {room}.",
  meet: 'Meet me in {room}.',
  help: 'I need a hand in {room}.',
  avoid: 'Stay away from {room}.',
  manager: 'The Night Manager is near {room}!',
  saw: 'I saw {person} in {room}.'
} as const;
export type RadioPhrase = keyof typeof RADIO_PHRASES;

export interface RadioMessageView {
  id: string;
  /** Null when jamming turned the message into static. */
  text: string | null;
  /** The voice as it sounds, so a disguised Mimic sounds like the player it copied. Null for static. */
  fromName: string | null;
  fromBotId: ShiftBotId | null;
  /** all: everyone. me: only this player. mine: sent by this player. tapped: overheard. */
  heard: 'all' | 'me' | 'mine' | 'tapped';
  /** Who a private message was for. Only for messages this player sent or overheard. */
  toName: string | null;
  ageSec: number;
}

export interface RadioView {
  sendWaitSec: number;
  messages: RadioMessageView[];
  /** Null for players who cannot jam or listen in. */
  killer: { jamLeftSec: number; jamWaitSec: number; tapLeftSec: number; tapWaitSec: number } | null;
}
