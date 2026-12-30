import type {
  ArenaBlueprint,
  AssignedTaskView,
  CctvPrivateState,
  CctvSource,
  ChatMessage,
  DownedBody,
  EmoteId,
  Faction,
  FxEvent,
  HostSettings,
  IntelEntry,
  MatchOutcome,
  MatchPlayerStats,
  MatchTimelineEntry,
  MeetingKind,
  MeetingResult,
  MeetingStage,
  MeetingView,
  PlayerPrivateState,
  PrivateRolePacket,
  RoleId,
  RoomPhase,
  RoomSnapshot,
  RoomSummaryState,
  SabotageState,
  ShiftBotId,
  TaskType,
  Vec2,
  WallSegment
} from '@ns13/shared';

import type { NightState } from './NightFeatures.js';
import type { OfferState } from './OfferEngine.js';
import type { PunishmentKind } from '@ns13/shared';

export interface AssignedTask {
  taskType: TaskType;
  nodeIds: string[];
  stepIndex: number;
  completed: boolean;
  pin: string | null;
  pinRevealed: boolean;
  fake: boolean;
  /** Seconds of work done on a two-person job. Null for an ordinary task. */
  pairWork: number | null;
}

export type BotGoal =
  | { kind: 'task'; nodeId: string }
  | { kind: 'fake_task'; nodeId: string }
  | { kind: 'wander'; x: number; y: number }
  | { kind: 'hunt'; targetId: string }
  | { kind: 'help'; ownerId: string }
  | { kind: 'repair'; nodeId: string }
  | { kind: 'report'; bodyId: string }
  /** Somewhere The Offer needs the bot to stand. */
  | { kind: 'spot'; x: number; y: number }
  | null;

export interface BotMemoryEntry {
  suspectId: string;
  kind: 'takedown' | 'stun' | 'shaft' | 'audit';
  atSec: number;
  roomName?: string;
}

export interface BotRoomVisit {
  roomId: string;
  roomName: string;
  enteredAtSec: number;
}

export interface BotSighting {
  playerId: string;
  playerName: string;
  roomId: string;
  roomName: string;
  atSec: number;
  workingTask: boolean;
}

export interface BotBrain {
  route: Vec2[];
  goal: BotGoal;
  pauseSec: number;
  waitSec: number;
  stuckSec: number;
  stuckCount: number;
  lastX: number;
  lastY: number;
  repathSec: number;
  thinkSec: number;
  memory: BotMemoryEntry[];
  visitedRooms: BotRoomVisit[];
  sightings: BotSighting[];
  vouchedClearIds: string[];
  /** Seconds spent walking toward the current goal. */
  travelSec: number;
  lastEventId: number;
  shaftPlan: number;
  scapegoatBeeped: boolean;
  reportDelaySec: number | null;
  meetingChatAtSec: number | null;
  meetingVoteAtSec: number | null;
  meetingChatDone: boolean;
  meetingDefenseDone: boolean;
}

export interface ServerPlayer {
  id: string;
  socketId: string | null;
  reconnectToken: string;
  disconnectTimer: ReturnType<typeof setTimeout> | null;
  name: string;
  botId: ShiftBotId;
  isBot: boolean;
  connected: boolean;
  alive: boolean;
  publiclyDead: boolean;
  /** Random per-browser id, used only to keep removed players out. */
  clientId: string | null;
  /** Ids in this player's latest snapshot, mapped to the real player ids. */
  seenIds: Map<string, string>;
  /** Real id of whoever last appeared to this player under each public id. */
  idHolders: Map<string, string>;
  role: RoleId;
  faction: Faction;
  x: number;
  y: number;
  vx: number;
  vy: number;
  aimAngle: number;
  moveX: number;
  moveY: number;
  lastSeq: number;
  watchingCctv: boolean;
  cctvSource: CctvSource | null;
  cctvCameraId: string | null;
  cctvRemainingSec: number;
  cctvDeskCooldownSec: number;
  cctvPortableCooldownSec: number;
  disguisedAsBotId: ShiftBotId | null;
  disguisedName: string | null;
  disguiseRemainingSec: number;
  tasks: AssignedTask[];
  activeTask: { nodeId: string; startedAtSec: number } | null;
  takedownCooldownSec: number;
  primaryCooldownSec: number;
  primaryCharges: number | null;
  secondaryCooldownSec: number;
  secondaryCharges: number | null;
  stunShotAvailable: boolean;
  shieldTargetId: string | null;
  leakTags: string[];
  inShaftId: string | null;
  repairActive: boolean;
  emergencyUsesLeft: number;
  lastChatAtSec: number;
  lastAudit: { targetId: string; flagged: boolean } | null;
  intel: IntelEntry[];
  privateDirty: boolean;
  lastFootprintAtSec: number;
  lastFootprintX: number;
  lastFootprintY: number;
  spawnProtectionSec: number;
  batteryPct: number;
  emote: EmoteId | null;
  emoteUntilSec: number;
  lastEmoteAtSec: number;
  hauntCooldownSec: number;
  sneaking: boolean;
  lightOff: boolean;
  preMeetingPos: { x: number; y: number; roomId: string | null } | null;
  brain: BotBrain | null;
}

export interface ServerBody extends Omit<DownedBody, 'fresh'> {
  atSec: number;
  killerId: string;
}

export interface ServerFootprint {
  x: number;
  y: number;
  angle: number;
  atSec: number;
}

export interface ShaftLogEntry {
  shaftId: string;
  x: number;
  y: number;
  atSec: number;
}

export interface ServerVisualProof {
  nodeId: string;
  roomId: string;
  kind: 'fuse' | 'server' | 'darkroom';
  untilSec: number;
}

export interface PendingFxEntry {
  atSec: number;
  playerId: string;
  fx: FxEvent;
}

export interface WorldEventEntry {
  id: number;
  kind: 'takedown' | 'stun' | 'shaft';
  actorId: string;
  x: number;
  y: number;
  atSec: number;
}

export interface MeetingClaim {
  speakerId: string;
  kind: 'accuse' | 'vouch' | 'alibi';
  targetId?: string;
  roomName?: string;
  hardProof?: boolean;
}

export interface ServerMeeting {
  id: number;
  kind: MeetingKind;
  /** Null when the elevator called it. */
  callerId: string | null;
  /** Who can talk and vote, or null for every living player. */
  attendees: Set<string> | null;
  reportedVictimId: string | null;
  reportedVictimName: string | null;
  reportedVictimBotId: ShiftBotId | null;
  reportedBodyRoomId: string | null;
  reportedBodyRoomName: string | null;
  claims: MeetingClaim[];
  stage: MeetingStage;
  stageRemainingSec: number;
  stageDurationSec: number;
  stageElapsedSec: number;
  votes: Map<string, string>;
  punishmentVotes: Map<string, PunishmentKind>;
  result: MeetingResult | null;
  dirty: boolean;
}

export interface ServerShiftClock {
  sec: number;
  hourSec: number;
  running: boolean;
  /** Room ids in the order their lights fail tonight. */
  failOrder: string[];
  thirteenthHourActive: boolean;
  thirteenthHourDone: boolean;
  /** Seconds left in The 13th Hour while it is active. */
  thirteenthHourSec: number;
  doorTimerSec: number;
  sealedRoomId: string | null;
}

export interface RoomStats {
  meetingsHeld: number;
  takedowns: number;
  ejectedNames: string[];
}

/** Secret until the match is over. */
export interface MatchLog {
  timeline: MatchTimelineEntry[];
  stats: Map<string, MatchPlayerStats>;
}

export interface RoomOutbox {
  notices: Array<{ kind: 'info' | 'warn' | 'error'; message: string }>;
  fx: Array<{ playerIds: string[] | 'all'; fx: FxEvent }>;
  chat: ChatMessage[];
}

export interface ManagedRoom {
  code: string;
  phase: RoomPhase;
  hostId: string;
  settings: HostSettings;
  /** The host's own choices, kept while a mode overrides some of them. */
  lobbySettings: HostSettings | null;
  /** Null unless the match is The Offer. */
  offer: OfferState | null;
  /** Browsers the host has removed from this room. */
  removedClientIds: Set<string>;
  arena: ArenaBlueprint;
  powerOutage: boolean;
  tick: number;
  realSec: number;
  elapsedSec: number;
  clock: ServerShiftClock | null;
  night: NightState;
  outcome: MatchOutcome | null;
  sabotage: SabotageState;
  sabotageCooldownSec: number;
  lockdownWalls: WallSegment[];
  bodies: ServerBody[];
  footprints: ServerFootprint[];
  shaftLog: ShaftLogEntry[];
  visualProofs: ServerVisualProof[];
  pendingFx: PendingFxEntry[];
  worldEvents: WorldEventEntry[];
  nextEventId: number;
  nextIntelId: number;
  nextMeetingId: number;
  nextChatId: number;
  meeting: ServerMeeting | null;
  emergencyCooldownSec: number;
  stats: RoomStats;
  log: MatchLog;
  leakTagTarget: number;
  lastEjectedPlayerId: string | null;
  sandboxBotsFrozen: boolean;
  sandboxWinChecks: boolean;
  outbox: RoomOutbox;
  players: Map<string, ServerPlayer>;
}

export interface RoomBroadcaster {
  emitRoomState: (roomCode: string, state: RoomSummaryState) => void;
  emitSnapshot: (socketId: string, snapshot: RoomSnapshot) => void;
  emitNotice: (roomCode: string, kind: 'info' | 'warn' | 'error', message: string) => void;
  emitCctvState: (socketId: string, state: CctvPrivateState) => void;
  emitPrivateRole: (socketId: string, packet: PrivateRolePacket) => void;
  emitPrivateState: (socketId: string, state: PlayerPrivateState) => void;
  emitFx: (socketId: string, fx: FxEvent) => void;
  emitMeetingState: (socketId: string, view: MeetingView | null) => void;
  emitChat: (socketId: string, msg: ChatMessage) => void;
  /** Tells a removed player why, then takes their socket out of the room. */
  kickSocket: (roomCode: string, socketId: string, message: string) => void;
}

export interface RoomDebugPlayer {
  id: string;
  name: string;
  isBot: boolean;
  role: RoleId;
  alive: boolean;
  publiclyDead: boolean;
  x: number;
  y: number;
  inShaftId: string | null;
  disguisedAsBotId: ShiftBotId | null;
  tasks: AssignedTaskView[];
  takedownCooldownSec: number;
  primaryCooldownSec: number;
  primaryCharges: number | null;
  secondaryCharges: number | null;
  shieldTargetId: string | null;
  leakTags: string[];
}

export interface RoomDebugState {
  phase: RoomPhase;
  outcome: MatchOutcome | null;
  elapsedSec: number;
  taskBarPct: number;
  sabotage: SabotageState;
  powerOutage: boolean;
  meetingStage: MeetingStage | null;
  meetingId: number | null;
  stats: RoomStats;
  bodies: Array<Omit<DownedBody, 'fresh'>>;
  players: RoomDebugPlayer[];
}
