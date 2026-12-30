import type { EmoteId } from './social.js';
import type { SecretGoalRecap } from './goals.js';
import type { OfferMeetingView, OfferRecap } from './offer.js';
import type { ShiftClockView } from './shiftClock.js';
import type { FloorChangeView, NightPrivateState, NightSnapshot, PresentedEvidenceView, PunishmentKind } from './night.js';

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
  /** Corridors are real zones (they can go dark or be sealed) but are not counted as rooms. */
  kind?: 'room' | 'corridor';
  /** Floor material. Falls back to a theme guessed from the room id. */
  floor?: FloorStyle;
  /** Signage, trim and light-strip color for this zone. */
  accent?: string;
}

export type FloorStyle =
  | 'concrete'
  | 'steel_grate'
  | 'lab_tile'
  | 'wood_plank'
  | 'carpet'
  | 'marble'
  | 'terrazzo'
  | 'checker'
  | 'grass'
  | 'roof_gravel';

export type ArenaTheme = 'lobby' | 'archive' | 'skybridge' | 'corporate' | 'rooftop';

export type MapDecalKind =
  | 'arrow'
  | 'hazard_stripe'
  | 'floor_text'
  | 'light_pool'
  | 'puddle'
  | 'crack'
  | 'paper_scatter'
  | 'logo_13'
  | 'parking_line';

/** Flat, non-colliding floor art, baked into the static map. x/y is the center. */
export interface MapDecal {
  id: string;
  kind: MapDecalKind;
  x: number;
  y: number;
  width: number;
  height: number;
  /** Radians, clockwise. */
  rotation?: number;
  color?: string;
  /** Used by floor_text. */
  text?: string;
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

export interface CctvCameraNode {
  id: string;
  name: string;
  roomId: string;
  x: number;
  y: number;
  viewRadius: number;
}

export interface ShaftNode {
  id: string;
  roomId: string;
  x: number;
  y: number;
  linksTo: string[];
}

export type TaskType =
  | 'keycard_swipe'
  | 'patch_wall_cables'
  | 'doc_shred'
  | 'espresso_cal'
  | 'printer_jam'
  | 'ac_thermostat'
  | 'sort_mail'
  | 'clean_vent_filter'
  | 'align_radar'
  | 'data_backup'
  | 'reboot_code'
  | 'supply_delivery'
  | 'fuse_align'
  | 'server_ping'
  | 'clinic_scan'
  | 'badge_pattern'
  | 'stock_vending'
  | 'tune_intercom';

export type TaskTier = 'common' | 'short' | 'long';

export interface TaskNode {
  id: string;
  taskType: TaskType;
  roomId: string;
  x: number;
  y: number;
  label: string;
  step?: number;
}

export interface SabotageNode {
  id: string;
  kind: 'power' | 'meltdown_a' | 'meltdown_b';
  roomId: string;
  x: number;
  y: number;
  label: string;
}

export type MapPropKind =
  | 'desk'
  | 'server_rack'
  | 'crate'
  | 'plant'
  | 'table'
  | 'console'
  | 'bell'
  | 'cctv_desk'
  | 'conference_table'
  | 'lockers'
  | 'cryo_pod'
  | 'greenhouse_bed'
  | 'vending'
  | 'filing_cabinet'
  | 'solar_panel'
  | 'helipad_pad'
  | 'cables'
  | 'rug'
  | 'sofa'
  | 'bed'
  | 'bookshelf'
  | 'pipe_run'
  | 'boiler'
  | 'forklift'
  | 'pallet'
  | 'printer'
  | 'whiteboard'
  | 'water_cooler'
  | 'kitchen_counter'
  | 'telescope'
  | 'generator'
  | 'barrel'
  | 'planter'
  | 'fountain'
  | 'hologram_table'
  | 'ac_unit';

export interface MapProp {
  id: string;
  kind: MapPropKind;
  x: number;
  y: number;
  width: number;
  height: number;
  tall: boolean;
  /** When true, living Shift-Bots physically collide with and walk around this furniture. */
  solid?: boolean;
}

export interface BotWaypoint {
  id: string;
  roomId: string;
  x: number;
  y: number;
  neighbors: string[];
}

export interface ArenaBlueprint {
  id: string;
  /** Set when the doorways differ from the original map. The id always stays the map's own. */
  variantId?: string;
  name: string;
  theme: ArenaTheme;
  width: number;
  height: number;
  walls: WallSegment[];
  decals?: MapDecal[];
  rooms: RoomZone[];
  spawnPoints: Vec2[];
  bellPos?: Vec2;
  cctvDeskPos?: Vec2;
  cctvCameras: CctvCameraNode[];
  shafts: ShaftNode[];
  taskNodes: TaskNode[];
  sabotageNodes: SabotageNode[];
  props: MapProp[];
  botWaypoints: BotWaypoint[];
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
  | 'mei'
  | 'red'
  | 'lime'
  | 'yellow'
  | 'charcoal'
  | 'brown'
  | 'sky';

export interface ShiftBotProfile {
  id: ShiftBotId;
  name: string;
  colorName: string;
  chassisColor: string;
  visorGlyph: VisorGlyph;
  accessory: AccessoryKind;
}

export type GameModeOption = 'vanilla' | 'power' | 'offer' | 'sandbox';
export type VisionStyleOption = 'hybrid_flashlight' | 'classic_360';
export type ManagerAggression = 'calm' | 'normal' | 'relentless';
export type BotDifficulty = 'trainee' | 'regular' | 'veteran';
export type SpawnModeOption = 'classic_hub' | 'scattered' | 'hybrid';

export interface SandboxState {
  botsFrozen: boolean;
  winChecksEnabled: boolean;
}

export type SandboxCommand =
  | { kind: 'set_role'; role: RoleId }
  | { kind: 'reset_cooldowns' }
  | { kind: 'toggle_ghost' }
  | { kind: 'launch_task'; taskType: TaskType }
  | { kind: 'reset_tasks' }
  | { kind: 'toggle_bots_frozen' }
  | { kind: 'toggle_win_checks' }
  | { kind: 'summon_dummy'; asRole: 'employee' | 'saboteur' }
  | { kind: 'down_nearest_dummy' }
  | { kind: 'revive_all_dummies' }
  | { kind: 'trigger_sabotage'; sabotage: SabotageKind; roomId?: string }
  | { kind: 'clear_sabotage' }
  | { kind: 'force_meeting' }
  /** The nearest bot comes over and helps with the open two-person job. */
  | { kind: 'call_helper' }
  | { kind: 'set_shift_hour'; hour: number }
  | { kind: 'simulate_killed'; cause: 'takedown' | 'stun' | 'misfire' }
  | { kind: 'switch_map'; mapId: MapId };

export interface HostSettings {
  gameMode: GameModeOption;
  visionStyle: VisionStyleOption;
  spawnMode: SpawnModeOption;
  mapId: MapId;
  autoFillBots: boolean;
  takedownCooldownSec: number;
  discussionSec: number;
  votingSec: number;
  tasksPerEmployee: number;
  visualTaskProof: boolean;
  confirmEjects: boolean;
  anonymousVoting: boolean;
  /** Runs the 12 AM → 6 AM night, including The 13th Hour. */
  shiftClock: boolean;
  /** Real seconds of play per in-game hour. */
  shiftHourSec: number;
  botDifficulty: BotDifficulty;
  /** Lets eliminated players flicker lights near the living. */
  ghostHaunts: boolean;
  /** The Night Manager roams the floor and hunts by noise and light. */
  nightManager: boolean;
  managerAggression: ManagerAggression;
  /** Doorways change after each meeting. */
  rearrange: boolean;
  /** Players collect, present, forge and destroy evidence. */
  evidence: boolean;
  /** Votes may suspend or handcuff instead of ejecting. */
  altPunishments: boolean;
  /** Everyone gets a private side objective. */
  secretGoals: boolean;
  /** One task on each list is a two-person job. */
  pairJobs: boolean;
  /** Set messages during the shift, which killers can jam or overhear. */
  radio: boolean;
  /** Lists the room in the public room browser. */
  isPublic: boolean;
}

export const DEFAULT_HOST_SETTINGS: HostSettings = {
  gameMode: 'power',
  visionStyle: 'hybrid_flashlight',
  spawnMode: 'hybrid',
  mapId: 'basement_b2',
  autoFillBots: true,
  takedownCooldownSec: 25,
  discussionSec: 30,
  votingSec: 60,
  tasksPerEmployee: 6,
  visualTaskProof: true,
  confirmEjects: true,
  anonymousVoting: false,
  shiftClock: true,
  shiftHourSec: 30,
  botDifficulty: 'regular',
  ghostHaunts: true,
  nightManager: true,
  managerAggression: 'normal',
  rearrange: true,
  evidence: true,
  altPunishments: true,
  secretGoals: true,
  pairJobs: true,
  radio: true,
  isPublic: false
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
  /** True while actively interacting with a task console or sabotage repair panel. */
  workingTask: boolean;
  disguisedAsBotId: ShiftBotId | null;
  disguisedName: string | null;
  inShaft: boolean;
  shieldedForViewer: boolean;
  allyForViewer: boolean;
  /** True during the brief post-spawn protection window (visible to all players equally). */
  spawnProtected: boolean;
  /** Emote bubble currently shown above this player. */
  emote: EmoteId | null;
}

export type SabotageKind = 'power' | 'meltdown' | 'lockdown';

export interface SabotageState {
  kind: SabotageKind | null;
  remainingSec: number;
  lockedRoomId: string | null;
  meltdownA: boolean;
  meltdownB: boolean;
  repairProgress: number;
}

export const EMPTY_SABOTAGE: SabotageState = {
  kind: null,
  remainingSec: 0,
  lockedRoomId: null,
  meltdownA: false,
  meltdownB: false,
  repairProgress: 0
};

export interface DownedBody {
  id: string;
  victimId: string;
  victimBotId: ShiftBotId;
  victimName: string;
  x: number;
  y: number;
  /** True for about a second after the takedown, so only a fresh fall is animated. */
  fresh: boolean;
}

export interface Footprint {
  x: number;
  y: number;
  angle: number;
  ageSec: number;
}

export interface VisualProofFx {
  nodeId: string;
  roomId: string;
  kind: 'fuse' | 'server' | 'scan';
  remainingSec: number;
}

export type FxKind =
  | 'clang'
  | 'stun'
  | 'takedown'
  | 'glitch'
  | 'alert_beep'
  | 'sweep'
  | 'vent_enter'
  | 'vent_exit'
  | 'vent_move'
  | 'haunt'
  | 'knock'
  | 'lure'
  | 'manager_alert'
  | 'manager_attack';

export type KillAnimationStyle = 'blade_slash' | 'wire_snare' | 'shock_baton' | 'visor_beam';

export interface FxEvent {
  kind: FxKind;
  x: number;
  y: number;
  /** Optional starting point for dramatic lunge dash trails (takedown / stun). */
  fromX?: number;
  fromY?: number;
  /** Optional shaft ID & disguised-safe Shift-Bot ID for animated vent lid & hop-in/out FX. */
  shaftId?: string;
  botId?: ShiftBotId;
  /** Private elimination cutscene metadata (sent only to attacker & victim; respects Mimic disguise). */
  attackerId?: string;
  victimId?: string;
  victimName?: string;
  victimBotId?: ShiftBotId;
  attackerName?: string;
  attackerBotId?: ShiftBotId;
  cause?: 'takedown' | 'stun' | 'misfire';
  killStyle?: KillAnimationStyle;
}

export interface IntelEntry {
  id: string;
  atSec: number;
  kind: 'forensics' | 'audit' | 'shield_alert' | 'stun' | 'leak' | 'system';
  text: string;
  tone: 'info' | 'good' | 'bad';
}

export interface AssignedTaskView {
  taskType: TaskType;
  name: string;
  tier: TaskTier;
  steps: number;
  stepIndex: number;
  completed: boolean;
  nextNodeId: string | null;
  nextNodeLabel: string | null;
  nextRoomId: string | null;
  pin: string | null;
  fake: boolean;
  /** A two-person job: slow alone, quick with a helper. */
  pair: boolean;
}

export interface PlayerPrivateState {
  role: RoleId;
  faction: Faction;
  alive: boolean;
  fellowAntagonistIds: string[];
  takedownCooldownSec: number | null;
  primaryCooldownSec: number;
  primaryCharges: number | null;
  primaryActiveSec: number;
  secondaryCooldownSec: number;
  secondaryCharges: number | null;
  stunShotAvailable: boolean;
  shieldedPlayerId: string | null;
  leakTaggedIds: string[];
  leakTagTarget: number;
  inShaftId: string | null;
  shaftLinks: string[];
  sabotageCooldownSec: number | null;
  activeTaskNodeId: string | null;
  spawnProtectionSec: number;
  batteryPct: number;
  /** Seconds until this ghost can haunt again, or null when haunting is unavailable. */
  hauntCooldownSec: number | null;
  tasks: AssignedTaskView[];
  intel: IntelEntry[];
  night: NightPrivateState;
}

export type MatchWinner =
  | 'protagonists'
  | 'antagonists'
  | 'scapegoat'
  | 'whistleblower'
  | 'rogue_agent'
  /** The Offer: at least one player escaped. */
  | 'survivors'
  /** The Offer: nobody did. */
  | 'night_manager';

export interface MatchStats {
  durationSec: number;
  taskBarPct: number;
  meetingsHeld: number;
  takedowns: number;
  ejectedNames: string[];
  /** In-game time when the match ended, or null when the Shift Clock was off. */
  endedAtLabel: string | null;
}

export type MatchTimelineKind =
  | 'takedown'
  | 'stun'
  | 'misfire'
  | 'body_found'
  | 'emergency'
  | 'ejected'
  | 'no_eject'
  | 'sabotage'
  | 'sabotage_fixed'
  | 'thirteenth_hour'
  | 'manager_kill'
  | 'rearranged'
  | 'evidence'
  | 'suspended'
  | 'handcuffed'
  | 'phone'
  | 'deal'
  | 'elevator'
  | 'match_end';

/** One line of the post-match replay log. Only sent once the match is over. */
export interface MatchTimelineEntry {
  atSec: number;
  /** In-game time, or null when the Shift Clock was off. */
  clockLabel: string | null;
  kind: MatchTimelineKind;
  actorId: string | null;
  targetId: string | null;
  roomName: string | null;
  text: string;
}

export interface MatchPlayerStats {
  playerId: string;
  tasksCompleted: number;
  tasksAssigned: number;
  takedowns: number;
  bodiesReported: number;
  votesCast: number;
  /** Votes cast for a player who really was a threat. */
  correctVotes: number;
  sabotagesFixed: number;
  haunts: number;
  distancePx: number;
  /** Match second at which the player was eliminated or ejected, or null if they survived. */
  diedAtSec: number | null;
}

export type AwardId =
  | 'employee_of_the_month'
  | 'serial_offender'
  | 'sharp_eye'
  | 'first_out'
  | 'handyman'
  | 'marathon'
  | 'wallflower'
  | 'poltergeist';

export interface MatchAward {
  id: AwardId;
  playerId: string;
  title: string;
  detail: string;
}

export interface MatchOutcome {
  winner: MatchWinner;
  reason: string;
  winnerIds: string[];
  stats: MatchStats;
  roleReveal: Array<{
    playerId: string;
    name: string;
    botId: ShiftBotId;
    role: RoleId;
    alive: boolean;
  }>;
  timeline: MatchTimelineEntry[];
  playerStats: MatchPlayerStats[];
  awards: MatchAward[];
  goals: SecretGoalRecap[];
  /** Null outside The Offer. */
  offer: OfferRecap | null;
}

/** The last two only happen in The Offer: a stop during the night, and the vote at 6 AM. */
export type MeetingKind = 'report' | 'emergency' | 'elevator' | 'last_elevator';
export type MeetingStage = 'discussion' | 'voting' | 'reveal';
export type VoteTarget = string;

export interface MeetingSeat {
  playerId: string;
  name: string;
  botId: ShiftBotId;
  alive: boolean;
  isCaller: boolean;
  hasVoted: boolean;
  connected: boolean;
}

export interface MeetingVoteTally {
  targetId: string;
  count: number;
  voterIds: string[];
}

export interface MeetingResult {
  ejectedId: string | null;
  ejectedName: string | null;
  ejectedBotId: ShiftBotId | null;
  reason: 'ejected' | 'suspended' | 'handcuffed' | 'marked' | 'left_behind' | 'tie' | 'skipped' | 'no_votes';
  /** Names for a suspension or a mark (one), handcuffs (two) or those left behind. Empty otherwise. */
  punishedNames: string[];
  /** How the voters for the punished player wanted them punished. Null when nobody was, or it was not a choice. */
  punishmentVotes: Record<PunishmentKind, number> | null;
  revealText: string;
  tallies: MeetingVoteTally[];
}

export interface MeetingView {
  id: number;
  kind: MeetingKind;
  callerId: string;
  callerName: string;
  reportedVictimName: string | null;
  reportedVictimBotId: ShiftBotId | null;
  stage: MeetingStage;
  stageRemainingSec: number;
  stageDurationSec: number;
  seats: MeetingSeat[];
  myVote: string | null;
  canVote: boolean;
  anonymousVoting: boolean;
  altPunishments: boolean;
  myPunishment: PunishmentKind | null;
  evidence: PresentedEvidenceView[];
  result: MeetingResult | null;
  /** Null outside The Offer. */
  offer: OfferMeetingView | null;
}

export type ChatChannel = 'living' | 'ghost';

export interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderBotId: ShiftBotId;
  channel: ChatChannel;
  text: string;
  quick: boolean;
  atMs: number;
}

export type CctvSource = 'desk' | 'portable';

export const CCTV_CONSTANTS = {
  DESK_MAX_SEC: 10,
  DESK_COOLDOWN_SEC: 25,
  PORTABLE_MAX_SEC: 6,
  PORTABLE_COOLDOWN_SEC: 35,
  DESK_INTERACT_RADIUS: 95,
  DESK_CANCEL_RADIUS: 110
} as const;

export interface CctvPrivateState {
  active: boolean;
  source: CctvSource | null;
  activeCameraId: string | null;
  remainingSec: number;
  maxDurationSec: number;
  deskCooldownSec: number;
  portableCooldownSec: number;
  blackoutStatic: boolean;
}

export interface RoomSnapshot {
  tick: number;
  serverTime: number;
  phase: RoomPhase;
  powerOutage: boolean;
  cctvCamerasActive: boolean;
  taskBarPct: number;
  clock: ShiftClockView | null;
  sabotage: SabotageState;
  bodies: DownedBody[];
  footprints: Footprint[];
  lockdownWalls: WallSegment[];
  visualProofs: VisualProofFx[];
  night: NightSnapshot;
  players: PlayerPublicState[];
}

export interface RoomSummaryState {
  code: string;
  phase: RoomPhase;
  hostId: string;
  settings: HostSettings;
  players: PlayerPublicState[];
  arena: ArenaBlueprint;
  /** The latest rearrangement this match, or null while the floor is as it started. */
  floorChange: FloorChangeView | null;
  outcome: MatchOutcome | null;
  sandbox: SandboxState | null;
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
  /** Half speed, no noise. */
  sneak?: boolean;
  /** Flashlight switched off by the player. */
  lightOff?: boolean;
}

export interface JoinSuccessPayload {
  roomCode: string;
  playerId: string;
  reconnectToken: string;
  room: RoomSummaryState;
}
