import type { SecretGoalView } from './goals.js';
import type { OfferView } from './offer.js';
import type { PairJobView, PairOfferView } from './pairs.js';
import type { RadioPhrase, RadioView } from './radio.js';
import type { ShiftBotId, Vec2 } from './types.js';

/** Contracts for the night features: Night Manager, rearranging floor, evidence, punishments, ghosts. */

export const NIGHT_CONSTANTS = {
  SNEAK_SPEED_FACTOR: 0.5,
  LURE_COOLDOWN_SEC: 45,
  LURE_DELAY_SEC: 4,
  MANAGER_KILLER_ID: 'night_manager',
  EVIDENCE_CARRY_MAX: 2,
  EVIDENCE_PICKUP_RADIUS: 70,
  /** Longest distance between two handcuffed players. */
  CUFF_LENGTH: 110,
  /** With fewer players alive than this, every punishment is an ejection. */
  PUNISH_MIN_LIVING: 4,
  GHOST_ENERGY_MAX: 100,
  GHOST_ENERGY_START: 40,
  GHOST_ENERGY_PER_TASK: 30,
  GHOST_COST: { flicker: 20, knock: 25, write: 45 }
} as const;

export type ManagerMode = 'dormant' | 'roam' | 'investigate' | 'hunt';

export interface NightManagerView {
  x: number;
  y: number;
  angle: number;
  mode: ManagerMode;
}

export interface DoorwayLine {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

/** What the elevator changed since the previous arrangement. */
export interface FloorChangeView {
  /** Goes up by one with each rearrangement. */
  count: number;
  opened: DoorwayLine[];
  closed: DoorwayLine[];
  /** Rooms near the changes, for the notice. */
  roomNames: string[];
}

export type EvidenceKind = 'badge_log' | 'cctv_still' | 'footprint_cast';

/** Evidence lying on the floor. Never says whether it is forged. */
export interface EvidencePickupView {
  id: string;
  kind: EvidenceKind;
  x: number;
  y: number;
}

export interface EvidenceItemView {
  id: string;
  kind: EvidenceKind;
  title: string;
  detail: string;
  /** Only filled in for the player who forged it. */
  forgedByMe: boolean;
}

export interface PresentedEvidenceView {
  id: string;
  kind: EvidenceKind;
  title: string;
  detail: string;
  presenterId: string;
  presenterName: string;
}

export type PunishmentKind = 'eject' | 'suspend' | 'handcuff';

/** Punishments are announced in the meeting, so names are public. Positions are sent only when visible. */
export interface PunishmentView {
  suspended: { name: string; botId: ShiftBotId } | null;
  cuffed: Array<{ name: string; botId: ShiftBotId }>;
  cuffLink: { a: Vec2; b: Vec2 } | null;
}

/** Fixed list: free text would let a ghost simply name the killer. */
export const GHOST_WORDS = [
  'RUN', 'HIDE', 'LIAR', 'TRUST', 'ALONE', 'TOGETHER', 'VENT', 'CAMERA', 'DARK', 'BEHIND', 'FAKE', 'LISTEN'
] as const;
export type GhostWord = (typeof GHOST_WORDS)[number];
export type GhostActKind = keyof typeof NIGHT_CONSTANTS.GHOST_COST;

export interface WhiteboardWordView {
  propId: string;
  x: number;
  y: number;
  word: GhostWord;
}

export interface NightSnapshot {
  /** Null when the Night Manager is off or out of the viewer's sight. */
  manager: NightManagerView | null;
  /** 0 (far) to 1 (on top of you). Drives the heartbeat and screen edge. */
  managerDread: number;
  evidence: EvidencePickupView[];
  punishment: PunishmentView;
  whiteboards: WhiteboardWordView[];
}

export const EMPTY_NIGHT_SNAPSHOT: NightSnapshot = {
  manager: null,
  managerDread: 0,
  evidence: [],
  punishment: { suspended: null, cuffed: [], cuffLink: null },
  whiteboards: []
};

export interface NightPrivateState {
  sneaking: boolean;
  lightOff: boolean;
  /** Null when this player cannot lure the Night Manager. */
  lureCooldownSec: number | null;
  carried: EvidenceItemView[];
  forgeLeft: number;
  destroyLeft: number;
  suspended: boolean;
  cuffedToName: string | null;
  /** This player's own secret goal, or null when goals are off. */
  goal: SecretGoalView | null;
  pairJob: PairJobView | null;
  pairOffer: PairOfferView | null;
  /** Null when the radio is off. */
  radio: RadioView | null;
  /** Null outside The Offer. */
  offer: OfferView | null;
  /** Null while alive. */
  ghostEnergy: number | null;
  /** Seconds until this ghost may haunt in any way again. Zero while alive. */
  ghostWaitSec: number;
}

export type NightAction =
  | { kind: 'lure' }
  | { kind: 'task_failed' }
  /** Joins the nearest two-person job in reach. */
  | { kind: 'pair_help' }
  /** toId is null for everyone. personId is who an "I saw" message names. */
  | { kind: 'radio_send'; phrase: RadioPhrase; roomId: string; toId: string | null; personId: string | null }
  | { kind: 'radio_jam' }
  | { kind: 'radio_tap' }
  | { kind: 'phone_answer' }
  | { kind: 'offer_reply'; accept: boolean }
  | { kind: 'evidence_collect'; id: string }
  | { kind: 'evidence_present'; id: string }
  /** targetId is who the forged item points at. */
  | { kind: 'evidence_forge'; evidence: EvidenceKind; targetId: string }
  /** Destroys a pickup in reach, or one the actor carries. */
  | { kind: 'evidence_destroy'; id: string }
  | { kind: 'ghost_knock' }
  | { kind: 'ghost_write'; word: GhostWord };
