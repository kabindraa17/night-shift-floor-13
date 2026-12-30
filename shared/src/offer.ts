import type { HostSettings } from './types.js';

/** Rules and contracts for The Offer, where nobody starts as the killer. See docs/THE_OFFER.md. */

export const OFFER_RULES = {
  MIN_HOUR_SEC: 45,
  /** Share of all jobs, in percent, that adds one more seat each. */
  POWER_STEPS: [80],
  JOB_LIGHT_SEC: 60,
  JOB_NOISE: 420,

  STOP_HOURS: [2, 4],
  BOARDING_SEC: 20,
  ELEVATOR_RADIUS: 170,

  FIRST_RING_SEC: 15,
  RING_SEC: 18,
  RING_GAP_SEC: 14,
  RING_HEAR_RADIUS: 700,
  PHONE_RADIUS: 70,
  CALL_SEC: 12,

  LIGHTS_OUT_SEC: 6,
  POINT_OUT_SEC: 5,
  POINT_OUT_RADIUS: 150,
  /** How long the Night Manager is told where a pointed-out player is. */
  POINTED_OUT_SEC: 12,
  /** Deals made from this hour on include safe passage. */
  SAFE_PASSAGE_HOUR: 4,

  /** The Night Manager is one level more aggressive from this hour on. */
  MANAGER_WORSE_HOUR: 4,
  /** Its rest after a kill is tuned for this many players, and longer for fewer. */
  MANAGER_TUNED_FOR: 12
} as const;

/** What each hour says in this mode, where nobody has a takedown to recharge. */
export const OFFER_HOURS: readonly string[] = [
  'Shift starts. If a phone rings, someone should answer.',
  'The building settles in for the night.',
  'Lights are failing. The elevator is here.',
  'The phones still work. Some lights do not.',
  'The elevator is here. The Night Manager is less patient.',
  'Last hour. Be in the elevator at 6 AM.'
];

export type DealKind = 'lights_out' | 'point_out' | 'miss_stop';
export type DealStatus = 'open' | 'paid' | 'broken';

export function baseSeats(players: number): number {
  return Math.max(2, Math.floor(players / 2) - 1);
}

export function seatsFor(players: number, powerPct: number): number {
  return baseSeats(players) + OFFER_RULES.POWER_STEPS.filter(step => powerPct >= step).length;
}

/** What a match of The Offer really runs with. The host's own settings come back in the lobby. */
export function offerSettings(s: HostSettings): HostSettings {
  return {
    ...s,
    shiftClock: true,
    shiftHourSec: Math.max(s.shiftHourSec, OFFER_RULES.MIN_HOUR_SEC),
    nightManager: true,
    evidence: false,
    altPunishments: false,
    secretGoals: false
  };
}

export interface PhoneView {
  id: string;
  x: number;
  y: number;
  roomName: string;
  /** As far as this player can tell: ringing is heard, busy has to be seen. */
  state: 'idle' | 'ringing' | 'busy';
}

export interface CallView {
  line: string;
  /** Null when there is nothing on offer. */
  terms: string | null;
  reward: string | null;
  secondsLeft: number;
}

export interface DebtView {
  kind: DealKind;
  terms: string;
  status: DealStatus;
  /** 0 to 1. */
  progress: number;
  safePassage: boolean;
}

/** Everything one player knows about the mode during the shift. */
export interface OfferView {
  seats: number;
  powerPct: number;
  /** Power at which the next seat is added, or null when there are no more to gain. */
  nextSeatAtPct: number | null;
  phones: PhoneView[];
  ringSecondsLeft: number | null;
  call: CallView | null;
  /** The player's latest deal. */
  debt: DebtView | null;
  elevator: {
    x: number;
    y: number;
    radius: number;
    /** Seconds until the doors close at a stop, or null while there is none. */
    boardingSec: number | null;
    /** For example "2 AM". */
    nextStop: string;
    lastStop: boolean;
    inside: boolean;
  };
}

export interface CallLogEntry {
  clockLabel: string;
  roomName: string;
  answered: boolean;
}

/** The part of a meeting only this mode has. */
export interface OfferMeetingView {
  attending: boolean;
  attendeeIds: string[];
  /** Empty for anyone who missed the elevator. */
  callLog: CallLogEntry[];
  /** Votes each player starts the 6 AM vote with. */
  marks: Array<{ playerId: string; count: number }>;
  seats: number;
  /** How many must stay behind. Zero except at 6 AM. */
  mustStay: number;
}

export type OfferFate = 'escaped' | 'voted_off' | 'collected' | 'missed' | 'caught';

export interface OfferRecapPerson {
  playerId: string;
  fate: OfferFate;
  refused: number;
  deals: Array<{ terms: string; status: DealStatus; clockLabel: string; roomName: string }>;
}

export interface OfferRecap {
  seats: number;
  people: OfferRecapPerson[];
}
