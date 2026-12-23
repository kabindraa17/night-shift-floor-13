export interface Vec2 {
  x: number;
  y: number;
}

export type WallKind = 'SOLID' | 'GLASS';

export interface WallSegment {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  kind: WallKind;
}

export interface RoomZone {
  id: string;
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
  floorColor: string;
}

export type MapId = 'basement_b2' | 'skybridge_13' | 'floor13' | 'penthouse14';

export type MapSizeClass = 'small' | 'large';

export interface MapSummary {
  id: MapId;
  name: string;
  subtitle: string;
  sizeClass: MapSizeClass;
  recommendedMin: number;
  recommendedMax: number;
  roomCount: number;
  width: number;
  height: number;
  hasGlassWalls: boolean;
  cctvCount: number;
}

export interface ArenaBlueprint {
  id: string;
  name: string;
  width: number;
  height: number;
  walls: WallSegment[];
  rooms: RoomZone[];
  spawnPoints: Vec2[];
}

export type Faction = 'protagonist' | 'antagonist' | 'neutral';

export type RoleId =
  | 'employee'
  | 'detective'
  | 'medic'
  | 'security_lead'
  | 'night_guard'
  | 'saboteur'
  | 'mimic'
  | 'cleaner'
  | 'scapegoat'
  | 'whistleblower'
  | 'rogue_agent';

export type VisorGlyph =
  | 'checkmark'
  | 'audiowave'
  | 'glasses'
  | 'shield'
  | 'sparkle'
  | 'smile'
  | 'barchart'
  | 'tools'
  | 'scales'
  | 'signal'
  | 'gear'
  | 'utensils';

export type AccessoryKind =
  | 'clipboard'
  | 'headphones'
  | 'antenna'
  | 'security_cap'
  | 'beret'
  | 'sprout'
  | 'bow'
  | 'hardhat'
  | 'bowtie'
  | 'halo'
  | 'beanie'
  | 'toque';

export type ShiftBotId =
  | 'elena'
  | 'marcus'
  | 'priya'
  | 'kenji'
  | 'sora'
  | 'devon'
  | 'nadia'
  | 'arthur'
  | 'vikram'
  | 'chloe'
  | 'tomas'
  | 'mei';

export interface ShiftBotProfile {
  id: ShiftBotId;
  name: string;
  chassisColor: string;
  visorGlyph: VisorGlyph;
  accessory: AccessoryKind;
}

export type GameModeOption = 'vanilla' | 'power';
export type VisionStyleOption = 'hybrid_flashlight' | 'classic_360';

export interface HostSettings {
  gameMode: GameModeOption;
  visionStyle: VisionStyleOption;
  mapId: MapId;
  autoFillBots: boolean;
  takedownCooldownSec: number;
  discussionSec: number;
  votingSec: number;
  tasksPerEmployee: number;
  visualTaskProof: boolean;
  confirmEjects: boolean;
  anonymousVoting: boolean;
}

export const DEFAULT_HOST_SETTINGS: HostSettings = {
  gameMode: 'power',
  visionStyle: 'hybrid_flashlight',
  mapId: 'basement_b2',
  autoFillBots: true,
  takedownCooldownSec: 25,
  discussionSec: 30,
  votingSec: 60,
  tasksPerEmployee: 6,
  visualTaskProof: true,
  confirmEjects: true,
  anonymousVoting: false
};

export type RoomPhase = 'lobby' | 'playing' | 'meeting' | 'ended';

export interface PlayerPublicState {
  id: string;
  name: string;
  botId: ShiftBotId;
  isBot: boolean;
  isHost: boolean;
  connected: boolean;
  alive: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  aimAngle: number;
  watchingCctv: boolean;
  disguisedAsBotId: ShiftBotId | null;
  disguisedName: string | null;
}

export interface RoomSnapshot {
  tick: number;
  serverTime: number;
  phase: RoomPhase;
  players: PlayerPublicState[];
}

export interface RoomSummaryState {
  code: string;
  phase: RoomPhase;
  hostId: string;
  settings: HostSettings;
  players: PlayerPublicState[];
  arena: ArenaBlueprint;
}

export interface PrivateRolePacket {
  role: RoleId;
  faction: Faction;
  /** Populated ONLY for true Antagonist players; empty for Employees and Third-Party roles. */
  fellowAntagonistIds: string[];
}

export interface PlayerInputPacket {
  seq: number;
  moveX: number;
  moveY: number;
  aimAngle: number;
}

export interface JoinSuccessPayload {
  roomCode: string;
  playerId: string;
  reconnectToken: string;
  room: RoomSummaryState;
}
