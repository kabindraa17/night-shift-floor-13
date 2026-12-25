import type { MapId, RoomPhase } from './types.js';

export type EmoteId = 'wave' | 'thumbs_up' | 'laugh' | 'suspicious' | 'scared' | 'sleepy' | 'follow_me' | 'heart';

export interface EmoteSpec {
  id: EmoteId;
  label: string;
  glyph: string;
}

export const EMOTES: readonly EmoteSpec[] = [
  { id: 'wave', label: 'Wave', glyph: '👋' },
  { id: 'thumbs_up', label: 'Good job', glyph: '👍' },
  { id: 'laugh', label: 'Laugh', glyph: '😂' },
  { id: 'suspicious', label: 'Suspicious', glyph: '🤨' },
  { id: 'scared', label: 'Scared', glyph: '😱' },
  { id: 'sleepy', label: 'Sleepy', glyph: '😴' },
  { id: 'follow_me', label: 'Follow me', glyph: '👉' },
  { id: 'heart', label: 'Thanks', glyph: '❤️' }
];

export const SOCIAL_CONSTANTS = {
  EMOTE_DURATION_SEC: 2.5,
  EMOTE_COOLDOWN_SEC: 1.5,
  HAUNT_COOLDOWN_SEC: 20,
  /** Living players inside this radius of the ghost see and hear the haunt. */
  HAUNT_RADIUS: 260,
  /** How long the lights near a haunt flicker on the client. */
  HAUNT_FLICKER_SEC: 1.6
} as const;

export interface PublicRoomInfo {
  code: string;
  hostName: string;
  mapId: MapId;
  phase: RoomPhase;
  /** Connected humans. */
  humans: number;
  /** Everyone seated, including bots. */
  seated: number;
  capacity: number;
  /** True when a new player can join right now. */
  joinable: boolean;
}
