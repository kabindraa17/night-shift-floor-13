import crypto from 'node:crypto';
import {
  CCTV_CONSTANTS,
  DEFAULT_HOST_SETTINGS,
  ELEVATOR_LOBBY_ARENA,
  EMPTY_SABOTAGE,
  MAP_CATALOG,
  MEETING_CONSTANTS,
  PLAYER_RADIUS,
  POWER_CONSTANTS,
  ROLE_SPECS,
  SABOTAGE_CONSTANTS,
  SHIFT_CLOCK_CONSTANTS,
  SHIFT_BOTS,
  SHIFT_BOT_MAP,
  TASK_DEFS,
  getPlayableArena,
  leakTagTargetFor,
  offerSettings,
  resolveCirclePropCollisions,
  resolveCircleWallCollisions,
  roleCanTakedown,
  stepCircleMovement,
  type ActionAck,
  type CctvPrivateState,
  type CctvSource,
  type EmoteId,
  type HostSettings,
  type JoinSuccessPayload,
  type KillAnimationStyle,
  type MatchOutcome,
  type NightAction,
  type PunishmentKind,
  type PlayerInputPacket,
  type PlayerPrivateState,
  type PlayerPublicState,
  type PrivateRolePacket,
  type PublicRoomInfo,
  type RoleId,
  type RoomPhase,
  type RoomSnapshot,
  type RoomSummaryState,
  type SabotageKind,
  type SandboxCommand,
  type ShiftBotId,
  type TaskType
} from '@ns13/shared';
import { clearEmote, haunt, playEmote, tickSocial } from './SocialEngine.js';
import { createBotBrain, tickBots, tickMeetingBots } from './BotController.js';
import { toReachable } from './botNav.js';
import { createMatchLog, statsFor } from './MatchLog.js';
import {
  buildMeetingView,
  callEmergency,
  canSpeak,
  castVote,
  reportBody,
  sendChat,
  startMeeting,
  tickMeeting
} from './MeetingEngine.js';
import {
  downPlayer,
  initRoleStateForMatch,
  moveShaft,
  toggleShaft,
  usePrimary,
  useQ,
  useSecondary
} from './PowerEngine.js';
import { assignRoles, assignTasks, buildSingleAssignedTask } from './RoleAssigner.js';
import { clearSabotage, tickSabotage, triggerSabotage } from './SabotageEngine.js';
import {
  buildShiftClockView,
  createShiftClock,
  jumpToHour,
  takedownRechargeRate,
  tickShiftClock
} from './ShiftClock.js';
import {
  applySpawnsToPlayers,
  findRoomIdAt,
  resolveClassicHubSpawns,
  resolveScatteredSpawns
} from './SpawnResolver.js';
import type {
  ManagedRoom,
  RoomBroadcaster,
  RoomDebugState,
  ServerPlayer
} from './serverTypes.js';
import {
  cancelTask,
  completeTask,
  computeTaskBar,
  startTask,
  tickAutoCancelTasks,
  toAssignedTaskView
} from './TaskEngine.js';
import { createArrangeState } from './ArenaRearranger.js';
import { helpNearest, isHelping, openPairJob } from './PairEngine.js';
import {
  buildNightPrivate,
  buildNightSnapshot,
  createNightState,
  handleNightAction,
  isSuspended,
  speedFor,
  startNight,
  tickNight,
  afterMovement
} from './NightFeatures.js';
import { apparentPlayer, assignPublicIds, couldSee } from './Visibility.js';
import { evaluateWinCondition } from './WinChecker.js';

export type { RoomBroadcaster, RoomDebugState };

export const MIN_PLAYERS = 6;
export const MAX_PLAYERS = 12;
export const RECONNECT_GRACE_MS = 30_000;

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const MAX_FOOTPRINTS = 400;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function oneOf<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return allowed.find(a => a === value) ?? fallback;
}

function boolOr(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function numberIn(value: unknown, min: number, max: number, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? clamp(value, min, max) : fallback;
}

/** Payloads come straight from clients, so keys such as "constructor" must not count as known. */
function has(table: object, key: unknown): boolean {
  return typeof key === 'string' && Object.hasOwn(table, key);
}

const SABOTAGE_KINDS: readonly SabotageKind[] = ['power', 'meltdown', 'lockdown'];

function sanitizeName(raw: unknown): string {
  if (typeof raw !== 'string') return 'Shift Worker';
  const trimmed = raw.trim().replace(/\s+/g, ' ').slice(0, 16);
  return trimmed.length >= 1 ? trimmed : 'Shift Worker';
}

export class RoomManager {
  private readonly rooms = new Map<string, ManagedRoom>();
  private readonly socketToSeat = new Map<string, { roomCode: string; playerId: string }>();
  private readonly broadcaster: RoomBroadcaster;
  private sandboxKillStyleIdx = 0;

  constructor(broadcaster: RoomBroadcaster) {
    this.broadcaster = broadcaster;
  }

  getRoomCount(): number {
    return this.rooms.size;
  }

  private generateRoomCode(): string {
    for (let attempt = 0; attempt < 100; attempt++) {
      const a = CODE_CHARS[crypto.randomInt(CODE_CHARS.length)];
      const b = CODE_CHARS[crypto.randomInt(CODE_CHARS.length)];
      const code = `FL13-${a}${b}`;
      if (!this.rooms.has(code)) return code;
    }
    // The two-character codes are nearly used up, so fall back to a longer one that is free.
    for (;;) {
      const code = `FL13-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
      if (!this.rooms.has(code)) return code;
    }
  }

  private pickAvailableBotId(room: ManagedRoom, preferred?: ShiftBotId): ShiftBotId {
    const taken = new Set<ShiftBotId>();
    for (const p of room.players.values()) taken.add(p.botId);

    if (preferred && has(SHIFT_BOT_MAP, preferred) && !taken.has(preferred)) {
      return preferred;
    }
    for (const profile of SHIFT_BOTS) {
      if (!taken.has(profile.id)) return profile.id;
    }
    return SHIFT_BOTS[0].id;
  }

  private getSpawnPoint(room: ManagedRoom, seatIndex: number): { x: number; y: number } {
    const pts = room.arena.spawnPoints;
    const pt = pts[seatIndex % pts.length];
    return { x: pt.x, y: pt.y };
  }

  private toSummaryPlayer(room: ManagedRoom, p: ServerPlayer): PlayerPublicState {
    // The summary goes to the whole room, so mid-match it must not say where anyone is or what they do.
    const hidden = room.phase === 'playing' || room.phase === 'meeting';
    return {
      id: p.id,
      name: p.name,
      botId: p.botId,
      isBot: p.isBot,
      isHost: p.id === room.hostId,
      connected: p.connected,
      alive: room.phase === 'ended' ? p.alive : !p.publiclyDead,
      x: hidden ? 0 : Math.round(p.x * 10) / 10,
      y: hidden ? 0 : Math.round(p.y * 10) / 10,
      vx: hidden ? 0 : Math.round(p.vx * 10) / 10,
      vy: hidden ? 0 : Math.round(p.vy * 10) / 10,
      aimAngle: hidden ? 0 : Math.round(p.aimAngle * 1000) / 1000,
      watchingCctv: !hidden && p.watchingCctv,
      workingTask: !hidden && (Boolean(p.activeTask) || p.repairActive),
      disguisedAsBotId: null,
      disguisedName: null,
      inShaft: false,
      shieldedForViewer: false,
      allyForViewer: false,
      spawnProtected: !hidden && p.alive && p.spawnProtectionSec > 0,
      emote: hidden ? null : p.emote
    };
  }

  private buildRoomSummary(room: ManagedRoom): RoomSummaryState {
    const players: PlayerPublicState[] = [];
    for (const p of room.players.values()) {
      players.push(this.toSummaryPlayer(room, p));
    }
    return {
      code: room.code,
      phase: room.phase,
      hostId: room.hostId,
      settings: { ...room.settings },
      players,
      arena: room.arena,
      floorChange: room.night.arrange.change,
      outcome: room.outcome,
      sandbox:
        room.settings.gameMode === 'sandbox'
          ? {
              botsFrozen: room.sandboxBotsFrozen,
              winChecksEnabled: room.sandboxWinChecks
            }
          : null
    };
  }

  private buildPrivateRolePacket(room: ManagedRoom, p: ServerPlayer): PrivateRolePacket {
    const fellowAntagonistIds: string[] = [];
    if (p.faction === 'antagonist') {
      for (const other of room.players.values()) {
        if (other.id !== p.id && other.faction === 'antagonist') {
          fellowAntagonistIds.push(other.id);
        }
      }
    }
    return {
      role: p.role,
      faction: p.faction,
      fellowAntagonistIds
    };
  }

  private buildPrivateState(room: ManagedRoom, p: ServerPlayer): PlayerPrivateState {
    const rolePacket = this.buildPrivateRolePacket(room, p);
    const currentShaft = p.inShaftId
      ? room.arena.shafts.find(s => s.id === p.inShaftId)
      : undefined;

    return {
      role: p.role,
      faction: p.faction,
      alive: p.alive,
      fellowAntagonistIds: rolePacket.fellowAntagonistIds,
      takedownCooldownSec: roleCanTakedown(p.role) ? Math.round(p.takedownCooldownSec * 10) / 10 : null,
      primaryCooldownSec: Math.round(p.primaryCooldownSec * 10) / 10,
      primaryCharges: p.primaryCharges,
      primaryActiveSec: Math.round(p.disguiseRemainingSec * 10) / 10,
      secondaryCooldownSec: Math.round(p.secondaryCooldownSec * 10) / 10,
      secondaryCharges: p.secondaryCharges,
      stunShotAvailable: p.stunShotAvailable,
      shieldedPlayerId: p.role === 'medic' ? p.shieldTargetId : null,
      leakTaggedIds: p.role === 'whistleblower' ? [...p.leakTags] : [],
      leakTagTarget: room.leakTagTarget,
      inShaftId: p.inShaftId,
      shaftLinks: currentShaft ? [...currentShaft.linksTo] : [],
      sabotageCooldownSec: ROLE_SPECS[p.role].canSabotage
        ? Math.round(
            Math.max(
              room.sabotageCooldownSec,
              Math.max(0, 15 - room.elapsedSec)
            ) * 10
          ) / 10
        : null,
      activeTaskNodeId: p.activeTask?.nodeId ?? null,
      spawnProtectionSec: Math.round(p.spawnProtectionSec * 10) / 10,
      batteryPct: Math.round(p.batteryPct),
      hauntCooldownSec:
        !p.alive && room.settings.ghostHaunts ? Math.round(p.hauntCooldownSec * 10) / 10 : null,
      tasks: p.tasks.map(t => toAssignedTaskView(room, t)),
      intel: p.intel,
      night: buildNightPrivate(room, p)
    };
  }

  private emitPrivateRole(room: ManagedRoom, p: ServerPlayer): void {
    if (!p.socketId || p.isBot) return;
    this.broadcaster.emitPrivateRole(p.socketId, this.buildPrivateRolePacket(room, p));
  }

  private emitPrivateState(room: ManagedRoom, p: ServerPlayer): void {
    if (!p.socketId || p.isBot) return;
    this.broadcaster.emitPrivateState(p.socketId, this.buildPrivateState(room, p));
    p.privateDirty = false;
  }

  private emitMeetingToAll(room: ManagedRoom): void {
    for (const p of room.players.values()) {
      if (!p.socketId || p.isBot) continue;
      this.broadcaster.emitMeetingState(p.socketId, buildMeetingView(room, p));
    }
    if (room.meeting) {
      room.meeting.dirty = false;
    }
  }

  private buildCctvState(room: ManagedRoom, p: ServerPlayer): CctvPrivateState {
    const maxDurationSec =
      p.cctvSource === 'portable'
        ? CCTV_CONSTANTS.PORTABLE_MAX_SEC
        : CCTV_CONSTANTS.DESK_MAX_SEC;
    return {
      active: p.watchingCctv,
      source: p.cctvSource,
      activeCameraId: p.cctvCameraId,
      remainingSec: Math.round(p.cctvRemainingSec * 10) / 10,
      maxDurationSec,
      deskCooldownSec: Math.round(p.cctvDeskCooldownSec * 10) / 10,
      portableCooldownSec: Math.round(p.cctvPortableCooldownSec * 10) / 10,
      blackoutStatic: room.powerOutage
    };
  }

  private emitPlayerCctv(room: ManagedRoom, p: ServerPlayer): void {
    if (!p.socketId || p.isBot) return;
    this.broadcaster.emitCctvState(p.socketId, this.buildCctvState(room, p));
  }

  private broadcastState(room: ManagedRoom): void {
    this.broadcaster.emitRoomState(room.code, this.buildRoomSummary(room));
  }

  private flushOutbox(room: ManagedRoom): void {
    while (room.outbox.notices.length > 0) {
      const n = room.outbox.notices.shift();
      if (n) this.broadcaster.emitNotice(room.code, n.kind, n.message);
    }

    while (room.outbox.fx.length > 0) {
      const item = room.outbox.fx.shift();
      if (!item) continue;
      if (item.playerIds === 'all') {
        for (const p of room.players.values()) {
          if (p.socketId && !p.isBot) {
            this.broadcaster.emitFx(p.socketId, item.fx);
          }
        }
      } else {
        for (const pid of item.playerIds) {
          const p = room.players.get(pid);
          if (p?.socketId && !p.isBot) {
            // The victim sees who the attacker looked like, not who a disguised Mimic really is.
            const { attackerId, ...seen } = item.fx;
            this.broadcaster.emitFx(p.socketId, attackerId === p.id ? item.fx : seen);
          }
        }
      }
    }

    while (room.outbox.chat.length > 0) {
      const msg = room.outbox.chat.shift();
      if (!msg) continue;
      for (const p of room.players.values()) {
        if (!p.socketId || p.isBot) continue;
        if (msg.channel === 'ghost' && p.alive) continue;
        if (msg.channel === 'living' && p.alive && room.meeting && !canSpeak(room.meeting, p)) continue;
        this.broadcaster.emitChat(p.socketId, msg);
      }
    }

    for (const p of room.players.values()) {
      if (p.privateDirty && p.socketId && !p.isBot) {
        this.emitPrivateState(room, p);
      }
    }
  }

  private syncPhaseAndMeeting(room: ManagedRoom, prevPhase: RoomPhase): void {
    this.flushOutbox(room);

    if (prevPhase !== 'meeting' && room.phase === 'meeting') {
      this.broadcastState(room);
      for (const p of room.players.values()) {
        this.emitPlayerCctv(room, p);
      }
      this.emitMeetingToAll(room);
    } else if (room.meeting?.dirty) {
      this.emitMeetingToAll(room);
    }
  }

  private applyMatchEnd(room: ManagedRoom, outcome: MatchOutcome): void {
    room.phase = 'ended';
    room.outcome = outcome;
    room.meeting = null;
    clearSabotage(room);

    for (const p of room.players.values()) {
      p.activeTask = null;
      p.moveX = 0;
      p.moveY = 0;
      p.vx = 0;
      p.vy = 0;
      if (p.watchingCctv) {
        this.stopPlayerCctv(room, p, false);
      }
      p.privateDirty = true;
    }

    this.emitMeetingToAll(room);
    this.flushOutbox(room);
    this.broadcastState(room);
    this.broadcaster.emitNotice(room.code, 'info', outcome.reason);
  }

  private checkWin(room: ManagedRoom): boolean {
    if (room.phase !== 'playing') return false;
    if (room.settings.gameMode === 'sandbox' && !room.sandboxWinChecks) return false;
    const outcome = evaluateWinCondition(room);
    if (!outcome) return false;
    this.applyMatchEnd(room, outcome);
    return true;
  }

  private buildSnapshotFor(
    room: ManagedRoom,
    viewer: ServerPlayer,
    now: number,
    cctvCamerasActive: boolean,
    taskBarPct: number
  ): RoomSnapshot {
    const isHiddenPhase = room.phase === 'playing' || room.phase === 'meeting';
    const players: PlayerPublicState[] = [];
    const sightWalls =
      room.lockdownWalls.length > 0 ? [...room.arena.walls, ...room.lockdownWalls] : room.arena.walls;

    // Players the viewer cannot see are left out entirely, so a modified client has nothing to reveal.
    const visible = [...room.players.values()].filter(p => {
      if (!isHiddenPhase || p.id === viewer.id) return true;
      if (p.inShaftId || (!p.alive && viewer.alive)) return false;
      return couldSee(room, viewer, p, sightWalls);
    });
    const publicIds = assignPublicIds(
      room,
      viewer,
      visible,
      p =>
        !isHiddenPhase || p.id === viewer.id || (viewer.faction === 'antagonist' && p.faction === 'antagonist')
    );

    for (const p of visible) {

      const isSelf = p.id === viewer.id;
      const viewerIsFellowAntag =
        isHiddenPhase &&
        viewer.faction === 'antagonist' &&
        p.faction === 'antagonist' &&
        !isSelf;

      let outBotId: ShiftBotId = p.botId;
      let outName = p.name;
      let outDisguiseBot: ShiftBotId | null = null;
      let outDisguiseName: string | null = null;

      if (isHiddenPhase && p.disguisedAsBotId) {
        if (isSelf || viewerIsFellowAntag) {
          outDisguiseBot = p.disguisedAsBotId;
          outDisguiseName = p.disguisedName;
        } else {
          outBotId = p.disguisedAsBotId;
          outName = p.disguisedName ?? p.name;
        }
      }
      // Everything that could tell a copy from the original follows the disguise.
      const looksLike = outBotId === p.botId ? p : apparentPlayer(room, p);

      players.push({
        id: publicIds.get(p) ?? p.id,
        name: outName,
        botId: outBotId,
        isBot: looksLike.isBot,
        isHost: looksLike.id === room.hostId,
        connected: looksLike.connected,
        alive: p.alive,
        x: Math.round(p.x * 10) / 10,
        y: Math.round(p.y * 10) / 10,
        vx: Math.round(p.vx * 10) / 10,
        vy: Math.round(p.vy * 10) / 10,
        aimAngle: Math.round(p.aimAngle * 1000) / 1000,
        watchingCctv: p.watchingCctv,
        workingTask: Boolean(p.activeTask) || p.repairActive || isHelping(room, p),
        disguisedAsBotId: outDisguiseBot,
        disguisedName: outDisguiseName,
        inShaft: isHiddenPhase && isSelf && Boolean(p.inShaftId),
        shieldedForViewer: isHiddenPhase && viewer.role === 'medic' && viewer.shieldTargetId === looksLike.id,
        allyForViewer: viewerIsFellowAntag,
        spawnProtected: isHiddenPhase && p.alive && p.spawnProtectionSec > 0,
        emote: p.emote
      });
    }

    const footprints =
      isHiddenPhase && viewer.alive && viewer.role === 'detective'
        ? room.footprints.map(fp => ({
            x: fp.x,
            y: fp.y,
            angle: fp.angle,
            ageSec: Math.round((room.elapsedSec - fp.atSec) * 10) / 10
          }))
        : [];

    const bodies = room.bodies
      .filter(b => !isHiddenPhase || couldSee(room, viewer, b, sightWalls))
      .map(b => ({
        id: b.id,
        victimId: b.victimId,
        victimBotId: b.victimBotId,
        victimName: b.victimName,
        x: b.x,
        y: b.y,
        fresh: room.elapsedSec - b.atSec < 1
      }));

    const visualProofs = room.visualProofs.map(vp => ({
      nodeId: vp.nodeId,
      roomId: vp.roomId,
      kind: vp.kind,
      remainingSec: Math.max(0, Math.round((vp.untilSec - room.elapsedSec) * 10) / 10)
    }));

    return {
      tick: room.tick,
      serverTime: now,
      phase: room.phase,
      powerOutage: room.powerOutage,
      cctvCamerasActive,
      taskBarPct: Math.round(taskBarPct * 100) / 100,
      clock: room.phase === 'playing' || room.phase === 'meeting' ? buildShiftClockView(room) : null,
      sabotage: {
        ...room.sabotage,
        remainingSec: Math.round(room.sabotage.remainingSec * 10) / 10,
        repairProgress: Math.round(room.sabotage.repairProgress * 100) / 100
      },
      bodies,
      footprints,
      lockdownWalls: room.lockdownWalls,
      visualProofs,
      night: buildNightSnapshot(room, viewer),
      players
    };
  }

  private createPlayerRecord(params: {
    id: string;
    socketId: string | null;
    reconnectToken: string;
    name: string;
    botId: ShiftBotId;
    isBot: boolean;
    x: number;
    y: number;
  }): ServerPlayer {
    return {
      id: params.id,
      socketId: params.socketId,
      reconnectToken: params.reconnectToken,
      disconnectTimer: null,
      name: params.name,
      botId: params.botId,
      isBot: params.isBot,
      connected: true,
      alive: true,
      publiclyDead: false,
      clientId: null,
      seenIds: new Map(),
      idHolders: new Map(),
      role: 'employee',
      faction: 'protagonist',
      x: params.x,
      y: params.y,
      vx: 0,
      vy: 0,
      aimAngle: 0,
      moveX: 0,
      moveY: 0,
      lastSeq: 0,
      watchingCctv: false,
      cctvSource: null,
      cctvCameraId: null,
      cctvRemainingSec: 0,
      cctvDeskCooldownSec: 0,
      cctvPortableCooldownSec: 0,
      disguisedAsBotId: null,
      disguisedName: null,
      disguiseRemainingSec: 0,
      tasks: [],
      activeTask: null,
      takedownCooldownSec: 0,
      primaryCooldownSec: 0,
      primaryCharges: null,
      secondaryCooldownSec: 0,
      secondaryCharges: null,
      stunShotAvailable: false,
      shieldTargetId: null,
      leakTags: [],
      inShaftId: null,
      repairActive: false,
      emergencyUsesLeft: MEETING_CONSTANTS.EMERGENCY_USES,
      lastChatAtSec: -10,
      lastAudit: null,
      intel: [],
      privateDirty: false,
      lastFootprintAtSec: 0,
      lastFootprintX: params.x,
      lastFootprintY: params.y,
      spawnProtectionSec: 0,
      batteryPct: 100,
      emote: null,
      emoteUntilSec: 0,
      lastEmoteAtSec: -10,
      hauntCooldownSec: 0,
      sneaking: false,
      lightOff: false,
      preMeetingPos: null,
      brain: params.isBot ? createBotBrain(params.x, params.y) : null
    };
  }

  private spawnBotInRoom(room: ManagedRoom): ServerPlayer | null {
    if (room.players.size >= MAX_PLAYERS) return null;
    const botId = this.pickAvailableBotId(room);
    const profile = SHIFT_BOTS.find(b => b.id === botId) ?? SHIFT_BOTS[0];
    const spawn = this.getSpawnPoint(room, room.players.size);
    const id = `bot_${crypto.randomBytes(6).toString('hex')}`;

    const bot = this.createPlayerRecord({
      id,
      socketId: null,
      reconnectToken: '',
      name: `${profile.colorName} [BOT]`,
      botId,
      isBot: true,
      x: spawn.x,
      y: spawn.y
    });

    room.players.set(id, bot);
    return bot;
  }

  createRoom(socketId: string, playerName: string, preferredBotId?: ShiftBotId): JoinSuccessPayload {
    this.leaveRoom(socketId);

    const code = this.generateRoomCode();
    const playerId = `plr_${crypto.randomBytes(6).toString('hex')}`;
    const reconnectToken = crypto.randomBytes(16).toString('hex');

    const room: ManagedRoom = {
      code,
      phase: 'lobby',
      hostId: playerId,
      settings: { ...DEFAULT_HOST_SETTINGS },
      lobbySettings: null,
      offer: null,
      removedClientIds: new Set(),
      arena: ELEVATOR_LOBBY_ARENA,
      powerOutage: false,
      tick: 0,
      realSec: 0,
      elapsedSec: 0,
      clock: null,
      night: createNightState(),
      outcome: null,
      sabotage: { ...EMPTY_SABOTAGE },
      sabotageCooldownSec: 0,
      lockdownWalls: [],
      bodies: [],
      footprints: [],
      shaftLog: [],
      visualProofs: [],
      pendingFx: [],
      worldEvents: [],
      nextEventId: 0,
      nextIntelId: 0,
      nextMeetingId: 0,
      nextChatId: 0,
      meeting: null,
      emergencyCooldownSec: 0,
      stats: { meetingsHeld: 0, takedowns: 0, ejectedNames: [] },
      log: createMatchLog(),
      leakTagTarget: 3,
      lastEjectedPlayerId: null,
      sandboxBotsFrozen: true,
      sandboxWinChecks: false,
      outbox: { notices: [], fx: [], chat: [] },
      players: new Map()
    };

    const botId = this.pickAvailableBotId(room, preferredBotId);
    const spawn = this.getSpawnPoint(room, 0);

    const host = this.createPlayerRecord({
      id: playerId,
      socketId,
      reconnectToken,
      name: sanitizeName(playerName),
      botId,
      isBot: false,
      x: spawn.x,
      y: spawn.y
    });

    room.players.set(playerId, host);
    this.rooms.set(code, room);
    this.socketToSeat.set(socketId, { roomCode: code, playerId });

    return { roomCode: code, playerId, reconnectToken, room: this.buildRoomSummary(room) };
  }

  joinRoom(
    socketId: string,
    rawCode: string,
    playerName: string,
    preferredBotId?: ShiftBotId,
    clientId?: string
  ): { ok: true; data: JoinSuccessPayload } | { ok: false; error: string } {
    const code = String(rawCode).trim().toUpperCase();
    const room = this.rooms.get(code);
    if (!room) {
      return { ok: false, error: `Room "${code}" not found.` };
    }
    // Once someone has been removed, a join that will not say who it is cannot be told apart from them.
    if (room.removedClientIds.size > 0 && (!clientId || room.removedClientIds.has(clientId))) {
      return { ok: false, error: 'The host removed you from this room.' };
    }
    if (room.phase !== 'lobby') {
      return { ok: false, error: 'Shift already in progress. Wait for the next round.' };
    }
    if (room.players.size >= MAX_PLAYERS) {
      return { ok: false, error: `Room is full (${MAX_PLAYERS}/${MAX_PLAYERS} players).` };
    }

    this.leaveRoom(socketId);

    const playerId = `plr_${crypto.randomBytes(6).toString('hex')}`;
    const reconnectToken = crypto.randomBytes(16).toString('hex');
    const botId = this.pickAvailableBotId(room, preferredBotId);
    const spawn = this.getSpawnPoint(room, room.players.size);

    const player = this.createPlayerRecord({
      id: playerId,
      socketId,
      reconnectToken,
      name: sanitizeName(playerName),
      botId,
      isBot: false,
      x: spawn.x,
      y: spawn.y
    });

    player.clientId = clientId ?? null;
    room.players.set(playerId, player);
    this.socketToSeat.set(socketId, { roomCode: code, playerId });
    this.broadcastState(room);

    return {
      ok: true,
      data: {
        roomCode: code,
        playerId,
        reconnectToken,
        room: this.buildRoomSummary(room)
      }
    };
  }

  reconnectPlayer(
    socketId: string,
    rawCode: string,
    reconnectToken: string
  ): { ok: true; data: JoinSuccessPayload } | { ok: false; error: string } {
    const code = String(rawCode).trim().toUpperCase();
    const room = this.rooms.get(code);
    if (!room) {
      return { ok: false, error: 'Room no longer exists.' };
    }

    let match: ServerPlayer | null = null;
    for (const p of room.players.values()) {
      if (!p.isBot && p.reconnectToken === reconnectToken) {
        match = p;
        break;
      }
    }

    if (!match) {
      return { ok: false, error: 'Reconnect session expired.' };
    }

    const oldSeat = this.socketToSeat.get(socketId);
    if (oldSeat && oldSeat.playerId !== match.id) this.leaveRoom(socketId);

    if (match.disconnectTimer) {
      clearTimeout(match.disconnectTimer);
      match.disconnectTimer = null;
    }
    if (match.socketId && match.socketId !== socketId) {
      this.socketToSeat.delete(match.socketId);
    }

    match.socketId = socketId;
    match.connected = true;
    this.socketToSeat.set(socketId, { roomCode: code, playerId: match.id });
    this.broadcastState(room);
    this.emitPlayerCctv(room, match);
    if (room.phase !== 'lobby') {
      this.emitPrivateRole(room, match);
      this.emitPrivateState(room, match);
      if (room.meeting) {
        this.broadcaster.emitMeetingState(socketId, buildMeetingView(room, match));
      }
    }
    this.broadcaster.emitNotice(code, 'info', `${match.name} reconnected to Floor 13.`);

    return {
      ok: true,
      data: {
        roomCode: code,
        playerId: match.id,
        reconnectToken: match.reconnectToken,
        room: this.buildRoomSummary(room)
      }
    };
  }

  handleDisconnect(socketId: string): string | null {
    const seat = this.socketToSeat.get(socketId);
    if (!seat) return null;
    this.socketToSeat.delete(socketId);

    const room = this.rooms.get(seat.roomCode);
    if (!room) return null;

    const player = room.players.get(seat.playerId);
    if (!player) return null;

    if (player.watchingCctv) {
      this.stopPlayerCctv(room, player, true);
    }
    player.connected = false;
    player.socketId = null;
    player.moveX = 0;
    player.moveY = 0;
    player.repairActive = false;

    if (player.disconnectTimer) clearTimeout(player.disconnectTimer);
    player.disconnectTimer = setTimeout(() => {
      this.removePlayerPermanently(room.code, player.id);
    }, RECONNECT_GRACE_MS);

    this.broadcastState(room);
    this.broadcaster.emitNotice(
      room.code,
      'warn',
      `${player.name} disconnected (30s grace window to reconnect).`
    );
    return room.code;
  }

  leaveRoom(socketId: string): string | null {
    const seat = this.socketToSeat.get(socketId);
    if (!seat) return null;
    this.socketToSeat.delete(socketId);
    this.removePlayerPermanently(seat.roomCode, seat.playerId);
    return seat.roomCode;
  }

  private removePlayerPermanently(roomCode: string, playerId: string): void {
    const room = this.rooms.get(roomCode);
    if (!room) return;
    const player = room.players.get(playerId);
    if (!player) return;

    if (player.disconnectTimer) {
      clearTimeout(player.disconnectTimer);
      player.disconnectTimer = null;
    }

    room.players.delete(playerId);

    const humansLeft = [...room.players.values()].filter(p => !p.isBot);
    if (humansLeft.length === 0) {
      this.rooms.delete(roomCode);
      return;
    }

    if (room.hostId === playerId) {
      const nextHost = humansLeft.find(h => h.connected) ?? humansLeft[0];
      room.hostId = nextHost.id;
      this.broadcaster.emitNotice(room.code, 'info', `${nextHost.name} is now the Lobby Host.`);
    }

    this.broadcastState(room);
  }

  updateName(socketId: string, rawName: string): ActionAck {
    const ctx = this.getSeatContext(socketId);
    if (!ctx) return { ok: false, error: 'Not in a room.' };
    const { room, player } = ctx;
    if (typeof rawName !== 'string') return { ok: false, error: 'Name cannot be empty.' };
    if (room.phase !== 'lobby') return { ok: false, error: 'Name can only be changed in the lobby.' };

    const cleaned = rawName.trim().replace(/\s+/g, ' ').slice(0, 16);
    if (!cleaned) return { ok: false, error: 'Name cannot be empty.' };

    player.name = cleaned;
    this.broadcastState(room);
    return { ok: true };
  }

  selectBot(socketId: string, botId: ShiftBotId): ActionAck {
    const ctx = this.getSeatContext(socketId);
    if (!ctx) return { ok: false, error: 'Not in a room.' };
    const { room, player } = ctx;
    if (room.phase !== 'lobby') return { ok: false, error: 'Cannot change color during a shift.' };

    if (!has(SHIFT_BOT_MAP, botId)) return { ok: false, error: 'Unknown color.' };

    let swapBot: ServerPlayer | null = null;
    for (const other of room.players.values()) {
      if (other.id !== player.id && other.botId === botId) {
        if (!other.isBot) {
          return { ok: false, error: 'That color is already taken by another player.' };
        }
        swapBot = other;
      }
    }

    if (swapBot) {
      const prevBotId = player.botId;
      swapBot.botId = prevBotId;
      swapBot.name = `${SHIFT_BOT_MAP[prevBotId].colorName} [BOT]`;
    }

    player.botId = botId;
    this.broadcastState(room);
    return { ok: true };
  }

  updateSettings(socketId: string, patch: Partial<HostSettings>): ActionAck {
    const ctx = this.getSeatContext(socketId);
    if (!ctx) return { ok: false, error: 'Not in a room.' };
    const { room, player } = ctx;
    if (room.hostId !== player.id) return { ok: false, error: 'Only the Host can update settings.' };
    if (room.phase !== 'lobby') return { ok: false, error: 'Settings can only be changed in the lobby.' };

    const s = room.settings;
    room.settings = {
      gameMode: oneOf(patch.gameMode, ['vanilla', 'power', 'offer', 'sandbox'], s.gameMode),
      visionStyle: oneOf(patch.visionStyle, ['hybrid_flashlight', 'classic_360'], s.visionStyle),
      spawnMode: oneOf(patch.spawnMode, ['classic_hub', 'scattered', 'hybrid'], s.spawnMode),
      mapId: oneOf(patch.mapId, MAP_CATALOG.map(m => m.id), s.mapId),
      autoFillBots: boolOr(patch.autoFillBots, s.autoFillBots),
      takedownCooldownSec: numberIn(patch.takedownCooldownSec, 15, 45, s.takedownCooldownSec),
      discussionSec: numberIn(patch.discussionSec, 15, 60, s.discussionSec),
      votingSec: numberIn(patch.votingSec, 30, 120, s.votingSec),
      tasksPerEmployee: Math.round(numberIn(patch.tasksPerEmployee, 4, 9, s.tasksPerEmployee)),
      visualTaskProof: boolOr(patch.visualTaskProof, s.visualTaskProof),
      confirmEjects: boolOr(patch.confirmEjects, s.confirmEjects),
      anonymousVoting: boolOr(patch.anonymousVoting, s.anonymousVoting),
      shiftClock: boolOr(patch.shiftClock, s.shiftClock),
      shiftHourSec: numberIn(
        patch.shiftHourSec,
        SHIFT_CLOCK_CONSTANTS.MIN_HOUR_SEC,
        SHIFT_CLOCK_CONSTANTS.MAX_HOUR_SEC,
        s.shiftHourSec
      ),
      botDifficulty: oneOf(patch.botDifficulty, ['trainee', 'regular', 'veteran'], s.botDifficulty),
      ghostHaunts: boolOr(patch.ghostHaunts, s.ghostHaunts),
      nightManager: boolOr(patch.nightManager, s.nightManager),
      managerAggression: oneOf(patch.managerAggression, ['calm', 'normal', 'relentless'], s.managerAggression),
      rearrange: boolOr(patch.rearrange, s.rearrange),
      evidence: boolOr(patch.evidence, s.evidence),
      altPunishments: boolOr(patch.altPunishments, s.altPunishments),
      secretGoals: boolOr(patch.secretGoals, s.secretGoals),
      pairJobs: boolOr(patch.pairJobs, s.pairJobs),
      radio: boolOr(patch.radio, s.radio),
      isPublic: boolOr(patch.isPublic, s.isPublic)
    };

    this.broadcastState(room);
    return { ok: true };
  }

  addBot(socketId: string): ActionAck {
    const ctx = this.getSeatContext(socketId);
    if (!ctx) return { ok: false, error: 'Not in a room.' };
    const { room, player } = ctx;
    if (room.hostId !== player.id) return { ok: false, error: 'Only the Host can add bots.' };
    if (room.phase !== 'lobby') return { ok: false, error: 'Cannot add bots after match start.' };
    if (room.players.size >= MAX_PLAYERS) return { ok: false, error: `Maximum ${MAX_PLAYERS} participants reached.` };

    this.spawnBotInRoom(room);
    this.broadcastState(room);
    return { ok: true };
  }

  removeBot(socketId: string): ActionAck {
    const ctx = this.getSeatContext(socketId);
    if (!ctx) return { ok: false, error: 'Not in a room.' };
    const { room, player } = ctx;
    if (room.hostId !== player.id) return { ok: false, error: 'Only the Host can remove bots.' };
    if (room.phase !== 'lobby') return { ok: false, error: 'Cannot remove bots after match start.' };

    const bots = [...room.players.values()].filter(p => p.isBot);
    if (bots.length === 0) return { ok: false, error: 'No bots to remove.' };

    const lastBot = bots[bots.length - 1];
    room.players.delete(lastBot.id);
    this.broadcastState(room);
    return { ok: true };
  }

  kickPlayer(socketId: string, playerId: string): ActionAck {
    const ctx = this.getSeatContext(socketId);
    if (!ctx) return { ok: false, error: 'Not in a room.' };
    const { room, player } = ctx;
    if (room.hostId !== player.id) return { ok: false, error: 'Only the Host can remove players.' };
    if (room.phase !== 'lobby') return { ok: false, error: 'Players can only be removed in the lobby.' };
    if (playerId === player.id) return { ok: false, error: 'You cannot remove yourself.' };
    const target = room.players.get(playerId);
    if (!target) return { ok: false, error: 'That player is no longer here.' };

    if (!target.isBot) room.removedClientIds.add(target.clientId ?? '');
    if (target.socketId) {
      this.socketToSeat.delete(target.socketId);
      this.broadcaster.kickSocket(room.code, target.socketId, 'The host removed you from the room.');
    }
    // Dropping the record also drops its reconnect token.
    this.removePlayerPermanently(room.code, target.id);
    return { ok: true };
  }

  transferHost(socketId: string, playerId: string): ActionAck {
    const ctx = this.getSeatContext(socketId);
    if (!ctx) return { ok: false, error: 'Not in a room.' };
    const { room, player } = ctx;
    if (room.hostId !== player.id) return { ok: false, error: 'Only the Host can hand over the room.' };
    if (playerId === player.id) return { ok: false, error: 'You are already the Host.' };
    const target = room.players.get(playerId);
    if (!target || target.isBot) return { ok: false, error: 'Pick another player, not a bot.' };
    if (!target.connected) return { ok: false, error: 'That player is not connected right now.' };

    room.hostId = target.id;
    this.broadcastState(room);
    this.broadcaster.emitNotice(room.code, 'info', `${target.name} is now the Lobby Host.`);
    return { ok: true };
  }

  listPublicRooms(): PublicRoomInfo[] {
    const out: PublicRoomInfo[] = [];
    for (const room of this.rooms.values()) {
      if (!room.settings.isPublic || room.settings.gameMode === 'sandbox') continue;
      const humans = [...room.players.values()].filter(p => !p.isBot && p.connected).length;
      if (humans === 0) continue;
      out.push({
        code: room.code,
        hostName: room.players.get(room.hostId)?.name ?? 'Shift Worker',
        mapId: room.settings.mapId,
        phase: room.phase,
        humans,
        seated: room.players.size,
        capacity: MAX_PLAYERS,
        joinable: room.phase === 'lobby' && room.players.size < MAX_PLAYERS
      });
    }
    out.sort((a, b) => Number(b.joinable) - Number(a.joinable) || b.humans - a.humans);
    return out.slice(0, 50);
  }

  /** The room this socket is seated in, if any. */
  getRoomCodeFor(socketId: string): string | null {
    return this.socketToSeat.get(socketId)?.roomCode ?? null;
  }

  playerEmote(socketId: string, emote: EmoteId): ActionAck {
    const ctx = this.getSeatContext(socketId);
    if (!ctx) return { ok: false, error: 'Not in a room.' };
    return playEmote(ctx.room, ctx.player, emote);
  }

  ghostHaunt(socketId: string): ActionAck {
    const ctx = this.getSeatContext(socketId);
    if (!ctx) return { ok: false, error: 'Not in a room.' };
    const res = haunt(ctx.room, ctx.player);
    this.flushOutbox(ctx.room);
    return res;
  }

  startMatch(socketId: string): ActionAck {
    const ctx = this.getSeatContext(socketId);
    if (!ctx) return { ok: false, error: 'Not in a room.' };
    const { room, player } = ctx;
    if (room.hostId !== player.id) return { ok: false, error: 'Only the Host can start the shift.' };
    if (room.phase !== 'lobby') return { ok: false, error: 'Shift already started.' };

    if (room.players.size < MIN_PLAYERS) {
      if (room.settings.autoFillBots) {
        while (room.players.size < MIN_PLAYERS) {
          this.spawnBotInRoom(room);
        }
      } else {
        return {
          ok: false,
          error: `Need at least ${MIN_PLAYERS} participants (or enable Auto-Fill Bots).`
        };
      }
    }

    if (room.settings.gameMode === 'offer') {
      room.lobbySettings = room.settings;
      room.settings = offerSettings(room.settings);
    }
    const isSandbox = room.settings.gameMode === 'sandbox';
    room.arena = getPlayableArena(room.settings.mapId);
    room.phase = 'playing';
    room.elapsedSec = isSandbox ? SABOTAGE_CONSTANTS.START_DELAY_SEC : 0;
    room.clock = createShiftClock(room.arena, room.settings);
    room.night = createNightState();
    room.outcome = null;
    room.powerOutage = false;
    room.sabotage = { ...EMPTY_SABOTAGE };
    room.sabotageCooldownSec = 0;
    room.lockdownWalls = [];
    room.bodies = [];
    room.footprints = [];
    room.shaftLog = [];
    room.visualProofs = [];
    room.pendingFx = [];
    room.worldEvents = [];
    room.meeting = null;
    room.emergencyCooldownSec = 0;
    room.stats = { meetingsHeld: 0, takedowns: 0, ejectedNames: [] };
    room.log = createMatchLog();
    room.lastEjectedPlayerId = null;
    room.sandboxBotsFrozen = true;
    room.sandboxWinChecks = false;
    room.outbox = { notices: [], fx: [], chat: [] };
    room.leakTagTarget = leakTagTargetFor(room.players.size);

    const playerIds = [...room.players.keys()];
    let roleMap: Map<string, RoleId>;
    if (isSandbox) {
      roleMap = new Map<string, RoleId>();
      let assignedThreat = false;
      for (const p of room.players.values()) {
        if (p.id === room.hostId) {
          roleMap.set(p.id, 'employee');
        } else if (!assignedThreat && p.isBot) {
          roleMap.set(p.id, 'saboteur');
          assignedThreat = true;
        } else {
          roleMap.set(p.id, 'employee');
        }
      }
    } else if (room.settings.gameMode === 'offer') {
      roleMap = new Map(playerIds.map(id => [id, 'employee']));
    } else {
      roleMap = assignRoles(playerIds, room.settings.gameMode);
    }
    const taskMap = assignTasks(room.arena, room.settings.tasksPerEmployee, roleMap, room.settings.pairJobs);

    const allPlayers = [...room.players.values()];
    for (const p of allPlayers) {
      p.vx = 0;
      p.vy = 0;
      p.moveX = 0;
      p.moveY = 0;
      p.alive = true;
      p.publiclyDead = false;
      p.emergencyUsesLeft = MEETING_CONSTANTS.EMERGENCY_USES;
      p.lastChatAtSec = -10;
      p.lastAudit = null;
      p.watchingCctv = false;
      p.cctvSource = null;
      p.cctvCameraId = null;
      p.cctvRemainingSec = 0;
      p.cctvDeskCooldownSec = 0;
      p.cctvPortableCooldownSec = 0;
      p.lastFootprintAtSec = 0;
      p.preMeetingPos = null;
      p.batteryPct = 100;
      p.hauntCooldownSec = 0;
      p.sneaking = false;
      p.lightOff = false;
      clearEmote(p);

      p.role = roleMap.get(p.id) ?? 'employee';
      initRoleStateForMatch(p);
      if (isSandbox) {
        p.takedownCooldownSec = 0;
        p.primaryCooldownSec = 0;
        p.secondaryCooldownSec = 0;
      }
      p.tasks = taskMap.get(p.id) ?? [];
      if (p.isBot) {
        p.brain = createBotBrain(p.x, p.y);
      }
    }

    const initialSpawns =
      room.settings.spawnMode === 'scattered'
        ? resolveScatteredSpawns(room.arena, allPlayers)
        : resolveClassicHubSpawns(room.arena, allPlayers);
    applySpawnsToPlayers(room, initialSpawns, !isSandbox);
    startNight(room);

    this.broadcastState(room);
    this.emitMeetingToAll(room);
    for (const p of room.players.values()) {
      this.emitPlayerCctv(room, p);
      this.emitPrivateRole(room, p);
      this.emitPrivateState(room, p);
    }

    this.broadcaster.emitNotice(
      room.code,
      'info',
      isSandbox
        ? `Tester Sandbox active on ${room.arena.name} — bots frozen, win checks OFF.`
        : `Shift started on ${room.arena.name} with ${room.players.size} Shift-Bots.`
    );
    return { ok: true };
  }

  returnToLobby(socketId: string): ActionAck {
    const ctx = this.getSeatContext(socketId);
    if (!ctx) return { ok: false, error: 'Not in a room.' };
    const { room, player } = ctx;
    if (room.hostId !== player.id) return { ok: false, error: 'Only the Host can return to the lobby.' };

    room.arena = ELEVATOR_LOBBY_ARENA;
    room.phase = 'lobby';
    room.settings = room.lobbySettings ?? room.settings;
    room.lobbySettings = null;
    room.offer = null;
    room.elapsedSec = 0;
    room.clock = null;
    room.night = createNightState();
    room.outcome = null;
    clearSabotage(room);
    room.sabotageCooldownSec = 0;
    room.bodies = [];
    room.footprints = [];
    room.shaftLog = [];
    room.visualProofs = [];
    room.pendingFx = [];
    room.worldEvents = [];
    room.meeting = null;
    room.emergencyCooldownSec = 0;
    room.stats = { meetingsHeld: 0, takedowns: 0, ejectedNames: [] };
    room.log = createMatchLog();
    room.lastEjectedPlayerId = null;
    room.sandboxBotsFrozen = true;
    room.sandboxWinChecks = false;
    room.outbox = { notices: [], fx: [], chat: [] };

    let idx = 0;
    for (const p of room.players.values()) {
      const pt = this.getSpawnPoint(room, idx++);
      p.x = pt.x;
      p.y = pt.y;
      p.vx = 0;
      p.vy = 0;
      p.moveX = 0;
      p.moveY = 0;
      p.alive = true;
      p.publiclyDead = false;
      p.emergencyUsesLeft = MEETING_CONSTANTS.EMERGENCY_USES;
      p.lastChatAtSec = -10;
      p.lastAudit = null;
      p.role = 'employee';
      p.faction = 'protagonist';
      p.watchingCctv = false;
      p.cctvSource = null;
      p.cctvCameraId = null;
      p.cctvRemainingSec = 0;
      p.cctvDeskCooldownSec = 0;
      p.cctvPortableCooldownSec = 0;
      p.disguisedAsBotId = null;
      p.disguisedName = null;
      p.disguiseRemainingSec = 0;
      p.tasks = [];
      p.activeTask = null;
      p.takedownCooldownSec = 0;
      p.primaryCooldownSec = 0;
      p.primaryCharges = null;
      p.spawnProtectionSec = 0;
      p.preMeetingPos = null;
      p.secondaryCooldownSec = 0;
      p.secondaryCharges = null;
      p.stunShotAvailable = false;
      p.shieldTargetId = null;
      p.leakTags = [];
      p.inShaftId = null;
      p.repairActive = false;
      p.intel = [];
      p.hauntCooldownSec = 0;
      p.sneaking = false;
      p.lightOff = false;
      clearEmote(p);
      p.privateDirty = false;
      if (p.isBot) {
        p.brain = createBotBrain(pt.x, pt.y);
      }
      this.emitPlayerCctv(room, p);
    }

    this.emitMeetingToAll(room);
    this.broadcastState(room);
    return { ok: true };
  }

  private openCctvForPlayer(room: ManagedRoom, player: ServerPlayer, source: CctvSource): ActionAck {
    if (room.phase !== 'playing') {
      return { ok: false, error: 'CCTV is only available during an active shift.' };
    }
    if (!player.alive) {
      return { ok: false, error: 'Eliminated players cannot operate CCTV.' };
    }
    if (player.inShaftId) {
      return { ok: false, error: 'Exit the service shaft before opening CCTV.' };
    }
    if (room.arena.cctvCameras.length === 0) {
      return { ok: false, error: 'No CCTV cameras installed on this floor.' };
    }
    if (player.watchingCctv) {
      return { ok: true };
    }

    if (source === 'desk') {
      if (!room.arena.cctvDeskPos) {
        return { ok: false, error: 'No Security Desk terminal on this floor.' };
      }
      const dist = Math.hypot(player.x - room.arena.cctvDeskPos.x, player.y - room.arena.cctvDeskPos.y);
      if (dist > CCTV_CONSTANTS.DESK_INTERACT_RADIUS) {
        return { ok: false, error: 'Move closer to the Security CCTV Desk.' };
      }
      if (player.cctvDeskCooldownSec > 0) {
        return { ok: false, error: `Security CCTV cooling down (${Math.ceil(player.cctvDeskCooldownSec)}s).` };
      }
      player.cctvRemainingSec = CCTV_CONSTANTS.DESK_MAX_SEC;
    } else {
      if (player.role !== 'security_lead') {
        return { ok: false, error: 'Only the Security Lead can use Portable CCTV.' };
      }
      if (isSuspended(room, player)) return { ok: false, error: 'You are suspended until the next meeting.' };
      if (player.cctvPortableCooldownSec > 0) {
        return { ok: false, error: `Portable CCTV cooling down (${Math.ceil(player.cctvPortableCooldownSec)}s).` };
      }
      player.cctvRemainingSec = CCTV_CONSTANTS.PORTABLE_MAX_SEC;
    }

    player.activeTask = null;
    player.repairActive = false;
    player.watchingCctv = true;
    player.cctvSource = source;
    player.cctvCameraId = room.arena.cctvCameras[0].id;
    player.moveX = 0;
    player.moveY = 0;
    player.privateDirty = true;

    this.emitPlayerCctv(room, player);
    return { ok: true };
  }

  openCctv(socketId: string, source: CctvSource): ActionAck {
    const ctx = this.getSeatContext(socketId);
    if (!ctx) return { ok: false, error: 'Not in a room.' };
    if (source !== 'desk' && source !== 'portable') return { ok: false, error: 'Unknown CCTV source.' };
    return this.openCctvForPlayer(ctx.room, ctx.player, source);
  }

  switchCctvCamera(socketId: string, cameraId: string): ActionAck {
    const ctx = this.getSeatContext(socketId);
    if (!ctx) return { ok: false, error: 'Not in a room.' };
    const { room, player } = ctx;
    if (!player.watchingCctv) return { ok: false, error: 'CCTV is not open.' };
    const found = room.arena.cctvCameras.some(c => c.id === cameraId);
    if (!found) return { ok: false, error: 'Unknown camera ID.' };

    player.cctvCameraId = cameraId;
    this.emitPlayerCctv(room, player);
    return { ok: true };
  }

  closeCctv(socketId: string): ActionAck {
    const ctx = this.getSeatContext(socketId);
    if (!ctx) return { ok: false, error: 'Not in a room.' };
    const { room, player } = ctx;
    if (!player.watchingCctv) return { ok: true };

    this.stopPlayerCctv(room, player, true);
    return { ok: true };
  }

  private stopPlayerCctv(room: ManagedRoom, player: ServerPlayer, applyCooldown: boolean): void {
    const prevSource = player.cctvSource;
    player.watchingCctv = false;
    player.cctvSource = null;
    player.cctvCameraId = null;
    player.cctvRemainingSec = 0;

    if (applyCooldown) {
      if (prevSource === 'portable') {
        player.cctvPortableCooldownSec = CCTV_CONSTANTS.PORTABLE_COOLDOWN_SEC;
        player.primaryCooldownSec = CCTV_CONSTANTS.PORTABLE_COOLDOWN_SEC;
      } else if (prevSource === 'desk') {
        player.cctvDeskCooldownSec = CCTV_CONSTANTS.DESK_COOLDOWN_SEC;
      }
    }
    this.emitPlayerCctv(room, player);
    player.privateDirty = true;
  }

  private closeAllCctvInRoom(room: ManagedRoom): void {
    for (const p of room.players.values()) {
      if (p.watchingCctv) {
        this.stopPlayerCctv(room, p, true);
      }
    }
  }

  // =========================================================================
  // Phase 3 & Phase 4 Action Façades
  // =========================================================================

  /** Clients name targets by the ids in their own snapshot, which a disguise can change. */
  private resolveTarget(player: ServerPlayer, targetId?: string): string | undefined {
    return targetId === undefined ? undefined : player.seenIds.get(targetId) ?? targetId;
  }

  actionQ(socketId: string, targetId?: string): ActionAck {
    const ctx = this.getSeatContext(socketId);
    if (!ctx) return { ok: false, error: 'Not in a room.' };
    if (isSuspended(ctx.room, ctx.player)) return { ok: false, error: 'You are suspended this round.' };
    const res = useQ(ctx.room, ctx.player, this.resolveTarget(ctx.player, targetId));
    this.flushOutbox(ctx.room);
    this.checkWin(ctx.room);
    return res;
  }

  actionPrimary(socketId: string, targetId?: string): ActionAck {
    const ctx = this.getSeatContext(socketId);
    if (!ctx) return { ok: false, error: 'Not in a room.' };
    if (isSuspended(ctx.room, ctx.player)) return { ok: false, error: 'You are suspended this round.' };
    const res = usePrimary(
      ctx.room,
      ctx.player,
      (r, p) => this.openCctvForPlayer(r, p, 'portable'),
      this.resolveTarget(ctx.player, targetId)
    );
    this.flushOutbox(ctx.room);
    this.checkWin(ctx.room);
    return res;
  }

  actionSecondary(socketId: string, targetId?: string): ActionAck {
    const ctx = this.getSeatContext(socketId);
    if (!ctx) return { ok: false, error: 'Not in a room.' };
    if (isSuspended(ctx.room, ctx.player)) return { ok: false, error: 'You are suspended this round.' };
    const res = useSecondary(ctx.room, ctx.player, this.resolveTarget(ctx.player, targetId));
    this.flushOutbox(ctx.room);
    this.checkWin(ctx.room);
    return res;
  }

  shaftToggle(socketId: string): ActionAck {
    const ctx = this.getSeatContext(socketId);
    if (!ctx) return { ok: false, error: 'Not in a room.' };
    if (isSuspended(ctx.room, ctx.player)) return { ok: false, error: 'You are suspended this round.' };
    const res = toggleShaft(ctx.room, ctx.player);
    this.flushOutbox(ctx.room);
    return res;
  }

  shaftMove(socketId: string, toShaftId: string): ActionAck {
    const ctx = this.getSeatContext(socketId);
    if (!ctx) return { ok: false, error: 'Not in a room.' };
    const res = moveShaft(ctx.room, ctx.player, toShaftId);
    this.flushOutbox(ctx.room);
    return res;
  }

  taskStart(socketId: string, nodeId: string): ActionAck {
    const ctx = this.getSeatContext(socketId);
    if (!ctx) return { ok: false, error: 'Not in a room.' };
    const res = startTask(ctx.room, ctx.player, nodeId);
    this.flushOutbox(ctx.room);
    return res;
  }

  taskComplete(socketId: string, nodeId: string, pin?: string): ActionAck {
    const ctx = this.getSeatContext(socketId);
    if (!ctx) return { ok: false, error: 'Not in a room.' };
    const res = completeTask(ctx.room, ctx.player, nodeId, typeof pin === 'string' ? pin : undefined);
    this.flushOutbox(ctx.room);
    this.checkWin(ctx.room);
    return res;
  }

  taskCancel(socketId: string): ActionAck {
    const ctx = this.getSeatContext(socketId);
    if (!ctx) return { ok: false, error: 'Not in a room.' };
    const res = cancelTask(ctx.player);
    this.flushOutbox(ctx.room);
    return res;
  }

  sabotageTrigger(socketId: string, kind: SabotageKind, roomId?: string): ActionAck {
    const ctx = this.getSeatContext(socketId);
    if (!ctx) return { ok: false, error: 'Not in a room.' };
    if (isSuspended(ctx.room, ctx.player)) return { ok: false, error: 'You are suspended this round.' };
    if (!SABOTAGE_KINDS.includes(kind)) return { ok: false, error: 'Unknown sabotage.' };
    const res = triggerSabotage(ctx.room, ctx.player, kind, roomId, r => this.closeAllCctvInRoom(r));
    this.flushOutbox(ctx.room);
    this.checkWin(ctx.room);
    return res;
  }

  sabotageRepair(socketId: string, active: boolean): void {
    const ctx = this.getSeatContext(socketId);
    if (!ctx) return;
    if (ctx.room.phase !== 'playing' || !ctx.player.alive) {
      ctx.player.repairActive = false;
      return;
    }
    ctx.player.repairActive = active === true;
  }

  meetingReport(socketId: string): ActionAck {
    const ctx = this.getSeatContext(socketId);
    if (!ctx) return { ok: false, error: 'Not in a room.' };
    const prevPhase = ctx.room.phase;
    const res = reportBody(ctx.room, ctx.player);
    this.syncPhaseAndMeeting(ctx.room, prevPhase);
    return res;
  }

  meetingEmergency(socketId: string): ActionAck {
    const ctx = this.getSeatContext(socketId);
    if (!ctx) return { ok: false, error: 'Not in a room.' };
    const prevPhase = ctx.room.phase;
    const res = callEmergency(ctx.room, ctx.player);
    this.syncPhaseAndMeeting(ctx.room, prevPhase);
    return res;
  }

  nightAction(socketId: string, action: NightAction): ActionAck {
    const ctx = this.getSeatContext(socketId);
    if (!ctx) return { ok: false, error: 'Not in a room.' };
    const prevPhase = ctx.room.phase;
    const res = handleNightAction(ctx.room, ctx.player, action);
    this.syncPhaseAndMeeting(ctx.room, prevPhase);
    return res;
  }

  meetingVote(socketId: string, targetId: string, punishment?: PunishmentKind): ActionAck {
    const ctx = this.getSeatContext(socketId);
    if (!ctx) return { ok: false, error: 'Not in a room.' };
    const prevPhase = ctx.room.phase;
    const res = castVote(ctx.room, ctx.player, targetId, punishment);
    this.syncPhaseAndMeeting(ctx.room, prevPhase);
    return res;
  }

  chatSend(socketId: string, text: string, quick = false): ActionAck {
    const ctx = this.getSeatContext(socketId);
    if (!ctx) return { ok: false, error: 'Not in a room.' };
    if (typeof text !== 'string') return { ok: false, error: 'Message cannot be empty.' };
    const res = sendChat(ctx.room, ctx.player, text, quick === true);
    this.flushOutbox(ctx.room);
    return res;
  }

  private resolveSafePos(room: ManagedRoom, x: number, y: number): { x: number; y: number } {
    const walls =
      room.lockdownWalls.length > 0
        ? [...room.arena.walls, ...room.lockdownWalls]
        : room.arena.walls;
    let pos = resolveCircleWallCollisions(
      x,
      y,
      PLAYER_RADIUS,
      walls,
      room.arena.width,
      room.arena.height
    );
    if (room.arena.props.length > 0) {
      pos = resolveCirclePropCollisions(pos.x, pos.y, PLAYER_RADIUS, room.arena.props);
      pos = resolveCircleWallCollisions(
        pos.x,
        pos.y,
        PLAYER_RADIUS,
        walls,
        room.arena.width,
        room.arena.height
      );
    }
    // A revived ghost may be floating inside a sealed-off pocket or outside the building.
    return toReachable(room.arena, pos);
  }

  handleSandboxCommand(socketId: string, cmd: SandboxCommand): ActionAck {
    const ctx = this.getSeatContext(socketId);
    if (!ctx) return { ok: false, error: 'Not in a room.' };
    const { room, player } = ctx;

    if (room.settings.gameMode !== 'sandbox') {
      return { ok: false, error: 'Sandbox commands are only available in Tester Sandbox mode.' };
    }
    if (room.hostId !== player.id) {
      return { ok: false, error: 'Only the Host can execute Sandbox commands.' };
    }
    if (room.phase !== 'playing') {
      return { ok: false, error: 'Sandbox commands are only active during a shift.' };
    }

    switch (cmd.kind) {
      case 'set_role': {
        if (!has(ROLE_SPECS, cmd.role)) {
          return { ok: false, error: 'Unknown role.' };
        }
        if (player.watchingCctv) {
          this.stopPlayerCctv(room, player, false);
        }
        player.inShaftId = null;
        player.activeTask = null;
        player.repairActive = false;
        player.role = cmd.role;
        initRoleStateForMatch(player);
        player.takedownCooldownSec = 0;
        player.primaryCooldownSec = 0;
        player.secondaryCooldownSec = 0;
        player.cctvDeskCooldownSec = 0;
        player.cctvPortableCooldownSec = 0;
        player.spawnProtectionSec = 0;

        const fake = !ROLE_SPECS[cmd.role].countsTowardTaskBar;
        for (const t of player.tasks) {
          t.fake = fake;
        }
        for (const p of room.players.values()) {
          this.emitPrivateRole(room, p);
          this.emitPrivateState(room, p);
        }
        this.emitPlayerCctv(room, player);
        this.broadcaster.emitNotice(
          room.code,
          'info',
          `[Sandbox] Switched role to ${ROLE_SPECS[cmd.role].name}.`
        );
        return { ok: true };
      }

      case 'reset_cooldowns': {
        room.sabotageCooldownSec = 0;
        room.emergencyCooldownSec = 0;
        player.takedownCooldownSec = 0;
        player.primaryCooldownSec = 0;
        player.secondaryCooldownSec = 0;
        player.cctvDeskCooldownSec = 0;
        player.cctvPortableCooldownSec = 0;
        player.spawnProtectionSec = 0;
        player.emergencyUsesLeft = MEETING_CONSTANTS.EMERGENCY_USES;
        player.primaryCharges =
          player.role === 'medic' || player.role === 'scapegoat'
            ? 1
            : player.role === 'cleaner'
              ? POWER_CONSTANTS.SWEEP_CHARGES
              : null;
        player.secondaryCharges =
          player.role === 'detective' ? POWER_CONSTANTS.AUDIT_CHARGES : null;
        player.stunShotAvailable = player.role === 'night_guard';
        player.privateDirty = true;
        this.emitPrivateState(room, player);
        this.emitPlayerCctv(room, player);
        this.broadcaster.emitNotice(room.code, 'info', '[Sandbox] All cooldowns & charges reset.');
        return { ok: true };
      }

      case 'toggle_ghost': {
        if (player.alive) {
          if (player.watchingCctv) this.stopPlayerCctv(room, player, false);
          player.alive = false;
          player.publiclyDead = true;
          player.inShaftId = null;
          player.activeTask = null;
          player.repairActive = false;
        } else {
          player.alive = true;
          player.publiclyDead = false;
          const safe = this.resolveSafePos(room, player.x, player.y);
          player.x = safe.x;
          player.y = safe.y;
          player.lastFootprintX = safe.x;
          player.lastFootprintY = safe.y;
          room.bodies = room.bodies.filter(b => b.victimId !== player.id);
        }
        player.privateDirty = true;
        this.emitPrivateState(room, player);
        this.broadcastState(room);
        this.broadcaster.emitNotice(
          room.code,
          'info',
          player.alive ? '[Sandbox] Revived back to living Shift-Bot.' : '[Sandbox] Entered Ghost mode.'
        );
        return { ok: true };
      }

      case 'launch_task': {
        if (!has(TASK_DEFS, cmd.taskType)) return { ok: false, error: 'Unknown task.' };
        const fake = !ROLE_SPECS[player.role].countsTowardTaskBar;
        const existing = player.tasks.find(t => t.taskType === cmd.taskType && !t.completed);
        let targetTask = existing ?? null;
        if (!targetTask) {
          const built = buildSingleAssignedTask(room.arena, cmd.taskType, fake);
          if (!built) {
            return {
              ok: false,
              error: `${TASK_DEFS[cmd.taskType]?.name ?? cmd.taskType} is not available on ${room.arena.name}.`
            };
          }
          player.tasks = [built, ...player.tasks.filter(t => t.taskType !== cmd.taskType)];
          targetTask = built;
        }

        // Testers ask for the mini-game, which a two-person job does not have.
        targetTask.pairWork = null;
        const targetNodeId = targetTask.nodeIds[targetTask.stepIndex];
        const node = room.arena.taskNodes.find(n => n.id === targetNodeId);
        if (!node) {
          return { ok: false, error: 'Task console not found on this map.' };
        }

        if (player.watchingCctv) this.stopPlayerCctv(room, player, false);
        player.inShaftId = null;
        player.repairActive = false;
        player.activeTask = null;

        const safe = this.resolveSafePos(room, node.x, node.y);
        player.x = safe.x;
        player.y = safe.y;
        player.vx = 0;
        player.vy = 0;
        player.moveX = 0;
        player.moveY = 0;
        player.lastFootprintX = safe.x;
        player.lastFootprintY = safe.y;

        const res = startTask(room, player, targetNodeId);
        player.privateDirty = true;
        this.flushOutbox(room);
        this.emitPrivateState(room, player);
        return res;
      }

      case 'reset_tasks': {
        const roleMap = new Map<string, RoleId>();
        for (const p of room.players.values()) {
          roleMap.set(p.id, p.role);
        }
        const taskMap = assignTasks(room.arena, room.settings.tasksPerEmployee, roleMap, room.settings.pairJobs);
        for (const p of room.players.values()) {
          p.activeTask = null;
          p.tasks = taskMap.get(p.id) ?? [];
          p.privateDirty = true;
          this.emitPrivateState(room, p);
        }
        this.broadcaster.emitNotice(room.code, 'info', '[Sandbox] All tasks reset.');
        return { ok: true };
      }

      case 'toggle_bots_frozen': {
        room.sandboxBotsFrozen = !room.sandboxBotsFrozen;
        if (room.sandboxBotsFrozen) {
          for (const p of room.players.values()) {
            if (p.isBot) {
              p.moveX = 0;
              p.moveY = 0;
              p.vx = 0;
              p.vy = 0;
            }
          }
        }
        this.broadcastState(room);
        this.broadcaster.emitNotice(
          room.code,
          'info',
          room.sandboxBotsFrozen ? '[Sandbox] Bots FROZEN in place.' : '[Sandbox] Bots UNFROZEN (AI active).'
        );
        return { ok: true };
      }

      case 'toggle_win_checks': {
        room.sandboxWinChecks = !room.sandboxWinChecks;
        this.broadcastState(room);
        this.broadcaster.emitNotice(
          room.code,
          'info',
          room.sandboxWinChecks
            ? '[Sandbox] Win condition checks ENABLED.'
            : '[Sandbox] Win condition checks DISABLED.'
        );
        return { ok: true };
      }

      case 'summon_dummy': {
        if (cmd.asRole !== 'employee' && cmd.asRole !== 'saboteur') {
          return { ok: false, error: 'Unknown dummy role.' };
        }
        const bots = [...room.players.values()].filter(p => p.isBot);
        if (bots.length === 0) {
          return { ok: false, error: 'No dummy bots available in room.' };
        }
        const livingBots = bots.filter(b => b.alive);
        const candidates = livingBots.length > 0 ? livingBots : bots;
        candidates.sort(
          (a, b) =>
            Math.hypot(b.x - player.x, b.y - player.y) -
            Math.hypot(a.x - player.x, a.y - player.y)
        );
        const dummy = candidates[0];

        dummy.alive = true;
        dummy.publiclyDead = false;
        dummy.inShaftId = null;
        dummy.watchingCctv = false;
        dummy.activeTask = null;
        dummy.repairActive = false;
        dummy.moveX = 0;
        dummy.moveY = 0;
        dummy.vx = 0;
        dummy.vy = 0;
        dummy.role = cmd.asRole;
        initRoleStateForMatch(dummy);
        dummy.takedownCooldownSec = 0;
        dummy.primaryCooldownSec = 0;
        dummy.secondaryCooldownSec = 0;
        dummy.spawnProtectionSec = 0;
        room.bodies = room.bodies.filter(b => b.victimId !== dummy.id);

        const desiredX = player.x + Math.cos(player.aimAngle) * 56;
        const desiredY = player.y + Math.sin(player.aimAngle) * 56;
        let safe = this.resolveSafePos(room, desiredX, desiredY);
        if (Math.hypot(safe.x - player.x, safe.y - player.y) > 95) {
          safe = this.resolveSafePos(room, player.x + 36, player.y);
        }
        dummy.x = safe.x;
        dummy.y = safe.y;
        dummy.lastFootprintX = safe.x;
        dummy.lastFootprintY = safe.y;
        if (dummy.brain) {
          dummy.brain.route = [];
          dummy.brain.goal = null;
        }

        for (const p of room.players.values()) {
          this.emitPrivateRole(room, p);
          this.emitPrivateState(room, p);
        }
        this.broadcastState(room);
        this.broadcaster.emitNotice(
          room.code,
          'info',
          `[Sandbox] Summoned ${dummy.name} as ${cmd.asRole === 'saboteur' ? 'Threat (Saboteur)' : 'Innocent (Employee)'}.`
        );
        return { ok: true };
      }

      case 'down_nearest_dummy': {
        let nearest: ServerPlayer | null = null;
        let bestDist = Infinity;
        for (const p of room.players.values()) {
          if (!p.isBot || !p.alive) continue;
          const d = Math.hypot(p.x - player.x, p.y - player.y);
          if (d < bestDist) {
            bestDist = d;
            nearest = p;
          }
        }
        if (!nearest) {
          return { ok: false, error: 'No living dummy bots to down.' };
        }
        downPlayer(room, nearest, player.id, true);
        this.flushOutbox(room);
        this.broadcastState(room);
        this.broadcaster.emitNotice(
          room.code,
          'info',
          `[Sandbox] Downed ${nearest.name} (ready for Report / Forensics / Sweep).`
        );
        return { ok: true };
      }

      case 'revive_all_dummies': {
        room.bodies = [];
        for (const p of room.players.values()) {
          if (!p.isBot) continue;
          p.alive = true;
          p.publiclyDead = false;
          p.inShaftId = null;
          p.activeTask = null;
          p.repairActive = false;
          p.spawnProtectionSec = 0;
          p.moveX = 0;
          p.moveY = 0;
          p.vx = 0;
          p.vy = 0;
          const safe = this.resolveSafePos(room, p.x, p.y);
          p.x = safe.x;
          p.y = safe.y;
          p.lastFootprintX = safe.x;
          p.lastFootprintY = safe.y;
        }
        this.broadcastState(room);
        this.broadcaster.emitNotice(room.code, 'info', '[Sandbox] All dummies revived & bodies cleared.');
        return { ok: true };
      }

      case 'trigger_sabotage': {
        if (!SABOTAGE_KINDS.includes(cmd.sabotage)) return { ok: false, error: 'Unknown sabotage.' };
        const roomId =
          cmd.sabotage === 'lockdown'
            ? (cmd.roomId ?? findRoomIdAt(room.arena, player.x, player.y) ?? room.arena.rooms[0]?.id)
            : undefined;
        const res = triggerSabotage(
          room,
          player,
          cmd.sabotage,
          roomId,
          r => this.closeAllCctvInRoom(r),
          true
        );
        this.flushOutbox(room);
        return res;
      }

      case 'clear_sabotage': {
        clearSabotage(room);
        room.sabotageCooldownSec = 0;
        for (const p of room.players.values()) {
          p.privateDirty = true;
        }
        this.flushOutbox(room);
        this.broadcaster.emitNotice(room.code, 'info', '[Sandbox] Active sabotage cleared.');
        return { ok: true };
      }

      case 'force_meeting': {
        const prevPhase = room.phase;
        startMeeting(room, 'emergency', player, null);
        this.syncPhaseAndMeeting(room, prevPhase);
        return { ok: true };
      }

      case 'call_helper': {
        const job = openPairJob(room, player);
        const bots = [...room.players.values()].filter(p => p.isBot && p.alive);
        if (!job || bots.length === 0) return { ok: false, error: 'Start a two-person job first.' };
        const far = (p: ServerPlayer) => Math.hypot(p.x - player.x, p.y - player.y);
        const bot = bots.sort((a, b) => far(a) - far(b))[0];
        // Beside the player where there is room, otherwise on the same spot.
        for (const [dx, dy] of [[34, 0], [-34, 0], [0, 34], [0, -34], [0, 0]]) {
          const spot = this.resolveSafePos(room, player.x + dx, player.y + dy);
          Object.assign(bot, {
            x: spot.x, y: spot.y, vx: 0, vy: 0, activeTask: null, repairActive: false, inShaftId: null, watchingCctv: false
          });
          if (helpNearest(room, bot).ok) return { ok: true };
        }
        return { ok: false, error: 'No room for a helper here.' };
      }

      case 'set_shift_hour': {
        if (!jumpToHour(room, cmd.hour)) {
          return { ok: false, error: 'Shift Clock is off or that hour is invalid.' };
        }
        this.flushOutbox(room);
        return { ok: true };
      }

      case 'simulate_killed': {
        if (!player.socketId) return { ok: false, error: 'Host not connected.' };
        const bots = [...room.players.values()].filter(p => p.isBot);
        const attacker = bots.find(b => b.alive) ?? bots[0] ?? player;
        const isMisfire = cmd.cause === 'misfire';
        const styles: readonly KillAnimationStyle[] = [
          'blade_slash',
          'wire_snare',
          'shock_baton',
          'visor_beam'
        ];
        const killStyle: KillAnimationStyle =
          cmd.cause === 'takedown'
            ? styles[this.sandboxKillStyleIdx++ % styles.length]
            : 'shock_baton';
        this.broadcaster.emitFx(player.socketId, {
          kind: cmd.cause === 'takedown' ? 'takedown' : 'stun',
          x: player.x,
          y: player.y,
          fromX: player.x - 64,
          fromY: player.y,
          attackerId: isMisfire ? player.id : attacker.id,
          victimId: player.id,
          victimName: player.name,
          victimBotId: player.botId,
          attackerName: isMisfire ? player.name : attacker.name,
          attackerBotId: isMisfire ? player.botId : attacker.botId,
          cause: cmd.cause,
          killStyle
        });
        return { ok: true };
      }

      case 'switch_map': {
        if (!MAP_CATALOG.some(m => m.id === cmd.mapId)) return { ok: false, error: 'Unknown map.' };
        const nextArena = getPlayableArena(cmd.mapId);
        room.settings.mapId = cmd.mapId;
        room.arena = nextArena;
        room.night.arrange = createArrangeState();
        clearSabotage(room);
        room.clock = createShiftClock(room.arena, room.settings);
        room.sabotageCooldownSec = 0;
        room.bodies = [];
        room.footprints = [];
        room.shaftLog = [];
        room.visualProofs = [];
        room.pendingFx = [];
        room.worldEvents = [];

        const roleMap = new Map<string, RoleId>();
        const allPlayers = [...room.players.values()];
        for (const p of allPlayers) {
          if (p.watchingCctv) this.stopPlayerCctv(room, p, false);
          p.inShaftId = null;
          p.activeTask = null;
          p.repairActive = false;
          p.moveX = 0;
          p.moveY = 0;
          p.vx = 0;
          p.vy = 0;
          p.spawnProtectionSec = 0;
          roleMap.set(p.id, p.role);
        }

        const taskMap = assignTasks(room.arena, room.settings.tasksPerEmployee, roleMap, room.settings.pairJobs);
        for (const p of allPlayers) {
          p.tasks = taskMap.get(p.id) ?? [];
          if (p.isBot) {
            p.brain = createBotBrain(p.x, p.y);
          }
          p.privateDirty = true;
        }

        const spawns = resolveClassicHubSpawns(room.arena, allPlayers);
        applySpawnsToPlayers(room, spawns, false);

        this.broadcastState(room);
        for (const p of allPlayers) {
          this.emitPlayerCctv(room, p);
          this.emitPrivateState(room, p);
        }
        this.broadcaster.emitNotice(
          room.code,
          'info',
          `[Sandbox] Switched live map to ${room.arena.name}.`
        );
        return { ok: true };
      }

      default:
        return { ok: false, error: 'Unknown sandbox command.' };
    }
  }

  applyPlayerInput(socketId: string, packet: PlayerInputPacket): void {
    const ctx = this.getSeatContext(socketId);
    if (!ctx) return;
    const { room, player } = ctx;
    // One NaN here would spread into positions and freeze the player for good.
    if (![packet.seq, packet.moveX, packet.moveY].every(Number.isFinite)) return;
    if (packet.seq < player.lastSeq) return;

    player.lastSeq = packet.seq;
    player.sneaking = packet.sneak === true;
    player.lightOff = packet.lightOff === true;
    if (
      room.phase === 'meeting' ||
      room.phase === 'ended' ||
      player.watchingCctv ||
      player.inShaftId
    ) {
      player.moveX = 0;
      player.moveY = 0;
      return;
    }

    if (player.activeTask) {
      const moveMag = Math.hypot(packet.moveX, packet.moveY);
      if (moveMag > 0.25 && room.elapsedSec - player.activeTask.startedAtSec >= 0.25) {
        cancelTask(player);
        this.flushOutbox(room);
      } else {
        player.moveX = 0;
        player.moveY = 0;
        return;
      }
    }

    player.moveX = clamp(packet.moveX, -1, 1);
    player.moveY = clamp(packet.moveY, -1, 1);
    if (Number.isFinite(packet.aimAngle)) {
      player.aimAngle = packet.aimAngle;
    }
  }

  // =========================================================================
  // Debug / Test Utilities
  // =========================================================================

  setPowerOutage(roomCode: string, active: boolean): void {
    const room = this.rooms.get(roomCode);
    if (!room) return;
    room.powerOutage = active;
    if (active) {
      this.closeAllCctvInRoom(room);
    }
  }

  getPlayerPosition(socketId: string): { x: number; y: number } | null {
    const ctx = this.getSeatContext(socketId);
    return ctx ? { x: ctx.player.x, y: ctx.player.y } : null;
  }

  setPlayerPositionForTest(socketId: string, x: number, y: number): void {
    const ctx = this.getSeatContext(socketId);
    if (!ctx) return;
    ctx.player.x = x;
    ctx.player.y = y;
    ctx.player.lastFootprintX = x;
    ctx.player.lastFootprintY = y;
  }

  debugDownPlayer(roomCode: string, playerId: string, leaveBody = true): void {
    const room = this.rooms.get(roomCode);
    if (!room) return;
    const target = room.players.get(playerId);
    if (!target || !target.alive) return;
    downPlayer(room, target, 'debug', leaveBody);
    this.flushOutbox(room);
  }

  debugSetRoles(roomCode: string, roles: Record<string, RoleId>): void {
    const room = this.rooms.get(roomCode);
    if (!room) return;

    for (const [playerId, role] of Object.entries(roles)) {
      const p = room.players.get(playerId);
      if (!p) continue;
      p.role = role;
      initRoleStateForMatch(p);
      p.takedownCooldownSec = 0;
      p.primaryCooldownSec = 0;
      p.secondaryCooldownSec = 0;
      p.spawnProtectionSec = 0;
      const fake = !ROLE_SPECS[role].countsTowardTaskBar;
      for (const t of p.tasks) {
        t.fake = fake;
      }
    }

    for (const p of room.players.values()) {
      this.emitPrivateRole(room, p);
      this.emitPrivateState(room, p);
    }
  }

  debugResetCooldowns(roomCode: string, playerId: string): void {
    const room = this.rooms.get(roomCode);
    if (!room) return;
    room.sabotageCooldownSec = 0;
    room.emergencyCooldownSec = 0;
    const p = room.players.get(playerId);
    if (!p) return;
    p.takedownCooldownSec = 0;
    p.primaryCooldownSec = 0;
    p.secondaryCooldownSec = 0;
    p.spawnProtectionSec = 0;
    p.cctvDeskCooldownSec = 0;
    p.cctvPortableCooldownSec = 0;
    p.privateDirty = true;
    this.emitPrivateState(room, p);
    this.emitPlayerCctv(room, p);
  }

  debugGiveTask(roomCode: string, playerId: string, taskType: TaskType): void {
    const room = this.rooms.get(roomCode);
    if (!room) return;
    const p = room.players.get(playerId);
    if (!p) return;
    const fake = !ROLE_SPECS[p.role].countsTowardTaskBar;
    const built = buildSingleAssignedTask(room.arena, taskType, fake);
    if (!built) return;
    p.tasks = [built, ...p.tasks.filter(t => t.taskType !== taskType)];
    p.privateDirty = true;
    this.emitPrivateState(room, p);
  }

  debugAdvanceElapsed(roomCode: string, sec: number): void {
    const room = this.rooms.get(roomCode);
    if (!room) return;
    room.elapsedSec += sec;
  }

  getDebugState(roomCode: string): RoomDebugState | null {
    const room = this.rooms.get(roomCode);
    if (!room) return null;
    const taskBar = computeTaskBar(room);
    return {
      phase: room.phase,
      outcome: room.outcome,
      elapsedSec: room.elapsedSec,
      taskBarPct: taskBar.pct,
      sabotage: { ...room.sabotage },
      powerOutage: room.powerOutage,
      meetingStage: room.meeting?.stage ?? null,
      meetingId: room.meeting?.id ?? null,
      stats: {
        meetingsHeld: room.stats.meetingsHeld,
        takedowns: room.stats.takedowns,
        ejectedNames: [...room.stats.ejectedNames]
      },
      bodies: room.bodies.map(b => ({
        id: b.id,
        victimId: b.victimId,
        victimBotId: b.victimBotId,
        victimName: b.victimName,
        x: b.x,
        y: b.y
      })),
      players: [...room.players.values()].map(p => ({
        id: p.id,
        name: p.name,
        isBot: p.isBot,
        role: p.role,
        alive: p.alive,
        publiclyDead: p.publiclyDead,
        x: p.x,
        y: p.y,
        inShaftId: p.inShaftId,
        disguisedAsBotId: p.disguisedAsBotId,
        tasks: p.tasks.map(t => toAssignedTaskView(room, t)),
        takedownCooldownSec: p.takedownCooldownSec,
        primaryCooldownSec: p.primaryCooldownSec,
        primaryCharges: p.primaryCharges,
        secondaryCharges: p.secondaryCharges,
        shieldTargetId: p.shieldTargetId,
        leakTags: [...p.leakTags]
      }))
    };
  }

  private getSeatContext(socketId: string): { room: ManagedRoom; player: ServerPlayer } | null {
    const seat = this.socketToSeat.get(socketId);
    if (!seat) return null;
    const room = this.rooms.get(seat.roomCode);
    if (!room) return null;
    const player = room.players.get(seat.playerId);
    if (!player) return null;
    return { room, player };
  }

  /**
   * Authoritative 20Hz simulation loop for all active rooms.
   */
  tickAllRooms(dtSec: number, onError?: (roomCode: string, err: unknown) => void): void {
    const now = Date.now();
    for (const room of [...this.rooms.values()]) {
      try {
        this.tickRoom(room, dtSec, now);
      } catch (err) {
        // One broken room must not stop the night for every other room.
        if (!onError) throw err;
        onError(room.code, err);
      }
    }
  }

  private tickRoom(room: ManagedRoom, dtSec: number, now: number): void {
    room.tick += 1;
    room.realSec += dtSec;
    tickSocial(room, dtSec);

    const prevPhase = room.phase;
    let cctvCamerasActive = false;

    if (room.phase === 'meeting') {
      const meetingEnded = tickMeeting(room, dtSec);
      if (!meetingEnded) {
        tickMeetingBots(room, dtSec, { castVote, sendChat });
      }

      if (meetingEnded) {
        this.emitMeetingToAll(room);
        this.flushOutbox(room);
        if (!this.checkWin(room)) {
          this.broadcastState(room);
        }
      } else {
        this.flushOutbox(room);
        if (room.meeting && (room.meeting.dirty || room.tick % 5 === 0)) {
          this.emitMeetingToAll(room);
        }
      }
    } else {
      if (room.phase === 'playing') {
        room.elapsedSec += dtSec;
        tickShiftClock(room, dtSec);
        if (room.emergencyCooldownSec > 0) {
          room.emergencyCooldownSec = Math.max(0, room.emergencyCooldownSec - dtSec);
        }
      }

      // 1. Player timers (CCTV, role cooldowns, disguise expiry)
      for (const p of room.players.values()) {
        let shouldEmitCctv = false;

        if (p.cctvDeskCooldownSec > 0) {
          p.cctvDeskCooldownSec = Math.max(0, p.cctvDeskCooldownSec - dtSec);
          if (room.tick % 5 === 0 || p.cctvDeskCooldownSec === 0) shouldEmitCctv = true;
        }
        if (p.cctvPortableCooldownSec > 0) {
          p.cctvPortableCooldownSec = Math.max(0, p.cctvPortableCooldownSec - dtSec);
          if (room.tick % 5 === 0 || p.cctvPortableCooldownSec === 0) shouldEmitCctv = true;
        }

        if (room.phase === 'playing') {
          if (p.spawnProtectionSec > 0) {
            const prevCeil = Math.ceil(p.spawnProtectionSec);
            p.spawnProtectionSec = Math.max(0, p.spawnProtectionSec - dtSec);
            if (Math.ceil(p.spawnProtectionSec) !== prevCeil || p.spawnProtectionSec === 0) {
              p.privateDirty = true;
            }
          }
          if (p.takedownCooldownSec > 0) {
            p.takedownCooldownSec = Math.max(
              0,
              p.takedownCooldownSec - dtSec * takedownRechargeRate(room)
            );
          }
          if (p.primaryCooldownSec > 0) {
            p.primaryCooldownSec = Math.max(0, p.primaryCooldownSec - dtSec);
          }
          if (p.secondaryCooldownSec > 0) {
            p.secondaryCooldownSec = Math.max(0, p.secondaryCooldownSec - dtSec);
          }
          if (p.disguiseRemainingSec > 0) {
            p.disguiseRemainingSec = Math.max(0, p.disguiseRemainingSec - dtSec);
            if (p.disguiseRemainingSec === 0) {
              p.disguisedAsBotId = null;
              p.disguisedName = null;
              p.privateDirty = true;
            }
          }
        }

        if (p.watchingCctv) {
          p.moveX = 0;
          p.moveY = 0;
          p.cctvRemainingSec = Math.max(0, p.cctvRemainingSec - dtSec);

          const deskTooFar =
            p.cctvSource === 'desk' &&
            room.arena.cctvDeskPos !== undefined &&
            Math.hypot(p.x - room.arena.cctvDeskPos.x, p.y - room.arena.cctvDeskPos.y) >
              CCTV_CONSTANTS.DESK_CANCEL_RADIUS;

          if (p.cctvRemainingSec <= 0 || room.powerOutage || room.phase !== 'playing' || deskTooFar) {
            this.stopPlayerCctv(room, p, true);
            shouldEmitCctv = false;
          } else {
            if (p.alive) cctvCamerasActive = true;
            if (room.tick % 4 === 0) shouldEmitCctv = true;
          }
        }

        if (shouldEmitCctv) {
          this.emitPlayerCctv(room, p);
        }
      }

      // 2. Playing-phase subsystems
      if (room.phase === 'playing') {
        for (let i = room.pendingFx.length - 1; i >= 0; i--) {
          const pf = room.pendingFx[i];
          if (room.elapsedSec >= pf.atSec) {
            room.pendingFx.splice(i, 1);
            const target = room.players.get(pf.playerId);
            if (target?.socketId && !target.isBot) {
              this.broadcaster.emitFx(target.socketId, {
                ...pf.fx,
                x: target.x,
                y: target.y
              });
            }
          }
        }

        room.footprints = room.footprints.filter(
          fp => room.elapsedSec - fp.atSec <= POWER_CONSTANTS.FOOTPRINT_LIFETIME_SEC
        );
        room.visualProofs = room.visualProofs.filter(vp => vp.untilSec > room.elapsedSec);

        tickSabotage(room, dtSec);
        tickNight(room, dtSec);
      }

      // 3. Bot AI (lobby wander + playing AI; paused when frozen in Tester Sandbox)
      const botsFrozenInSandbox =
        room.phase === 'playing' &&
        room.settings.gameMode === 'sandbox' &&
        room.sandboxBotsFrozen;
      if (botsFrozenInSandbox) {
        for (const p of room.players.values()) {
          if (p.isBot) {
            p.moveX = 0;
            p.moveY = 0;
          }
        }
      } else {
        tickBots(room, dtSec, {
          openPortableCctv: (r, p) => this.openCctvForPlayer(r, p, 'portable'),
          closeAllCctv: r => this.closeAllCctvInRoom(r)
        });
      }

      // 4. Authoritative movement (ghosts float through walls; skip if a bot just started a meeting)
      if (room.phase === 'lobby' || room.phase === 'playing') {
        const collisionWalls =
          room.lockdownWalls.length > 0
            ? [...room.arena.walls, ...room.lockdownWalls]
            : room.arena.walls;

        for (const p of room.players.values()) {
          const frozen =
            p.watchingCctv || Boolean(p.inShaftId) || Boolean(p.activeTask);
          const mx = frozen ? 0 : p.moveX;
          const my = frozen ? 0 : p.moveY;
          const wallsForPlayer = p.alive ? collisionWalls : [];

          const next = stepCircleMovement(
            p.x,
            p.y,
            mx,
            my,
            dtSec,
            wallsForPlayer,
            room.arena.width,
            room.arena.height,
            speedFor(room, p),
            undefined,
            p.alive ? room.arena.props : undefined
          );

          if (room.phase === 'playing' && p.alive) {
            statsFor(room, p.id).distancePx += Math.hypot(next.x - p.x, next.y - p.y);
          }
          p.x = next.x;
          p.y = next.y;
          p.vx = next.vx;
          p.vy = next.vy;

          if (room.phase === 'playing' && p.alive && !p.inShaftId) {
            const moved = Math.hypot(p.x - p.lastFootprintX, p.y - p.lastFootprintY);
            if (
              moved >= POWER_CONSTANTS.FOOTPRINT_MIN_STEP &&
              room.elapsedSec - p.lastFootprintAtSec >= POWER_CONSTANTS.FOOTPRINT_INTERVAL_SEC
            ) {
              room.footprints.push({
                x: Math.round(p.x * 10) / 10,
                y: Math.round(p.y * 10) / 10,
                angle: Math.atan2(p.y - p.lastFootprintY, p.x - p.lastFootprintX),
                atSec: room.elapsedSec
              });
              if (room.footprints.length > MAX_FOOTPRINTS) {
                room.footprints.splice(0, room.footprints.length - MAX_FOOTPRINTS);
              }
              p.lastFootprintAtSec = room.elapsedSec;
              p.lastFootprintX = p.x;
              p.lastFootprintY = p.y;
            }
          }
        }
      }

      if (room.phase === 'playing') afterMovement(room, dtSec);

      // 5. Auto-cancel tasks, flush outbox / meeting transition, evaluate wins
      if (room.phase === 'playing') {
        tickAutoCancelTasks(room);
        this.syncPhaseAndMeeting(room, prevPhase);
        this.checkWin(room);
      } else {
        this.syncPhaseAndMeeting(room, prevPhase);
      }
    }

    // 6. Emit per-viewer fog-of-war snapshots & periodic private states to humans
    const taskBarPct = computeTaskBar(room).pct;
    for (const viewer of room.players.values()) {
      if (!viewer.socketId || viewer.isBot) continue;
      this.broadcaster.emitSnapshot(
        viewer.socketId,
        this.buildSnapshotFor(room, viewer, now, cctvCamerasActive, taskBarPct)
      );
      if (
        (room.phase === 'playing' || room.phase === 'meeting') &&
        (viewer.privateDirty || room.tick % 5 === 0)
      ) {
        this.emitPrivateState(room, viewer);
      }
    }
  }
}
