import crypto from 'node:crypto';
import {
  CCTV_CONSTANTS,
  DEFAULT_HOST_SETTINGS,
  ELEVATOR_LOBBY_ARENA,
  EMPTY_SABOTAGE,
  MEETING_CONSTANTS,
  POWER_CONSTANTS,
  ROLE_SPECS,
  SHIFT_BOTS,
  SHIFT_BOT_MAP,
  getPlayableArena,
  leakTagTargetFor,
  roleCanTakedown,
  stepCircleMovement,
  type ActionAck,
  type CctvPrivateState,
  type CctvSource,
  type HostSettings,
  type JoinSuccessPayload,
  type MatchOutcome,
  type PlayerInputPacket,
  type PlayerPrivateState,
  type PlayerPublicState,
  type PrivateRolePacket,
  type RoleId,
  type RoomPhase,
  type RoomSnapshot,
  type RoomSummaryState,
  type SabotageKind,
  type ShiftBotId,
  type TaskType
} from '@ns13/shared';
import { createBotBrain, tickBots, tickMeetingBots } from './BotController.js';
import {
  buildMeetingView,
  callEmergency,
  castVote,
  reportBody,
  sendChat,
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
  applySpawnsToPlayers,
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

function sanitizeName(raw: string): string {
  const trimmed = raw.trim().replace(/\s+/g, ' ').slice(0, 16);
  return trimmed.length >= 1 ? trimmed : 'Shift Worker';
}

export class RoomManager {
  private readonly rooms = new Map<string, ManagedRoom>();
  private readonly socketToSeat = new Map<string, { roomCode: string; playerId: string }>();
  private readonly broadcaster: RoomBroadcaster;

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
    const suffix = crypto.randomBytes(2).toString('hex').toUpperCase().slice(0, 2);
    return `FL13-${suffix}`;
  }

  private pickAvailableBotId(room: ManagedRoom, preferred?: ShiftBotId): ShiftBotId {
    const taken = new Set<ShiftBotId>();
    for (const p of room.players.values()) taken.add(p.botId);

    if (preferred && !taken.has(preferred)) {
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
    return {
      id: p.id,
      name: p.name,
      botId: p.botId,
      isBot: p.isBot,
      isHost: p.id === room.hostId,
      connected: p.connected,
      alive: room.phase === 'ended' ? p.alive : !p.publiclyDead,
      x: Math.round(p.x * 10) / 10,
      y: Math.round(p.y * 10) / 10,
      vx: Math.round(p.vx * 10) / 10,
      vy: Math.round(p.vy * 10) / 10,
      aimAngle: Math.round(p.aimAngle * 1000) / 1000,
      watchingCctv: p.watchingCctv,
      workingTask: Boolean(p.activeTask) || p.repairActive,
      disguisedAsBotId: null,
      disguisedName: null,
      inShaft: false,
      shieldedForViewer: false,
      allyForViewer: false,
      spawnProtected: p.alive && p.spawnProtectionSec > 0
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
      outcome: room.outcome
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
      tasks: p.tasks.map(t => toAssignedTaskView(room, t)),
      intel: p.intel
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
            this.broadcaster.emitFx(p.socketId, item.fx);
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

    for (const p of room.players.values()) {
      if (isHiddenPhase) {
        const isSelf = p.id === viewer.id;
        if (!isSelf) {
          if (p.inShaftId) continue;
          if (!p.alive && viewer.alive) continue;
        }
      }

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

      players.push({
        id: p.id,
        name: outName,
        botId: outBotId,
        isBot: p.isBot,
        isHost: p.id === room.hostId,
        connected: p.connected,
        alive: p.alive,
        x: Math.round(p.x * 10) / 10,
        y: Math.round(p.y * 10) / 10,
        vx: Math.round(p.vx * 10) / 10,
        vy: Math.round(p.vy * 10) / 10,
        aimAngle: Math.round(p.aimAngle * 1000) / 1000,
        watchingCctv: p.watchingCctv,
        workingTask: Boolean(p.activeTask) || p.repairActive,
        disguisedAsBotId: outDisguiseBot,
        disguisedName: outDisguiseName,
        inShaft: isHiddenPhase && isSelf && Boolean(p.inShaftId),
        shieldedForViewer: isHiddenPhase && viewer.role === 'medic' && viewer.shieldTargetId === p.id,
        allyForViewer: viewerIsFellowAntag,
        spawnProtected: isHiddenPhase && p.alive && p.spawnProtectionSec > 0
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

    const bodies = room.bodies.map(b => ({
      id: b.id,
      victimId: b.victimId,
      victimBotId: b.victimBotId,
      victimName: b.victimName,
      x: b.x,
      y: b.y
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
      sabotage: {
        ...room.sabotage,
        remainingSec: Math.round(room.sabotage.remainingSec * 10) / 10,
        repairProgress: Math.round(room.sabotage.repairProgress * 100) / 100
      },
      bodies,
      footprints,
      lockdownWalls: room.lockdownWalls,
      visualProofs,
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
      arena: ELEVATOR_LOBBY_ARENA,
      powerOutage: false,
      tick: 0,
      realSec: 0,
      elapsedSec: 0,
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
      leakTagTarget: 3,
      lastEjectedPlayerId: null,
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
    preferredBotId?: ShiftBotId
  ): { ok: true; data: JoinSuccessPayload } | { ok: false; error: string } {
    const code = rawCode.trim().toUpperCase();
    const room = this.rooms.get(code);
    if (!room) {
      return { ok: false, error: `Room "${code}" not found.` };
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
    const code = rawCode.trim().toUpperCase();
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
    const validSpawnMode =
      patch.spawnMode === 'classic_hub' || patch.spawnMode === 'scattered' || patch.spawnMode === 'hybrid'
        ? patch.spawnMode
        : s.spawnMode;
    room.settings = {
      gameMode: patch.gameMode ?? s.gameMode,
      visionStyle: patch.visionStyle ?? s.visionStyle,
      spawnMode: validSpawnMode,
      mapId: patch.mapId ?? s.mapId,
      autoFillBots: patch.autoFillBots ?? s.autoFillBots,
      takedownCooldownSec: clamp(patch.takedownCooldownSec ?? s.takedownCooldownSec, 15, 45),
      discussionSec: clamp(patch.discussionSec ?? s.discussionSec, 15, 60),
      votingSec: clamp(patch.votingSec ?? s.votingSec, 30, 120),
      tasksPerEmployee: clamp(patch.tasksPerEmployee ?? s.tasksPerEmployee, 4, 9),
      visualTaskProof: patch.visualTaskProof ?? s.visualTaskProof,
      confirmEjects: patch.confirmEjects ?? s.confirmEjects,
      anonymousVoting: patch.anonymousVoting ?? s.anonymousVoting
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

    room.arena = getPlayableArena(room.settings.mapId);
    room.phase = 'playing';
    room.elapsedSec = 0;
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
    room.lastEjectedPlayerId = null;
    room.outbox = { notices: [], fx: [], chat: [] };
    room.leakTagTarget = leakTagTargetFor(room.players.size);

    const playerIds = [...room.players.keys()];
    const roleMap = assignRoles(playerIds, room.settings.gameMode);
    const taskMap = assignTasks(room.arena, room.settings.tasksPerEmployee, roleMap);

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

      p.role = roleMap.get(p.id) ?? 'employee';
      initRoleStateForMatch(p);
      p.tasks = taskMap.get(p.id) ?? [];
      if (p.isBot) {
        p.brain = createBotBrain(p.x, p.y);
      }
    }

    const initialSpawns =
      room.settings.spawnMode === 'scattered'
        ? resolveScatteredSpawns(room.arena, allPlayers)
        : resolveClassicHubSpawns(room.arena, allPlayers);
    applySpawnsToPlayers(room, initialSpawns, true);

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
      `Shift started on ${room.arena.name} with ${room.players.size} Shift-Bots.`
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
    room.elapsedSec = 0;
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
    room.lastEjectedPlayerId = null;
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

  actionQ(socketId: string): ActionAck {
    const ctx = this.getSeatContext(socketId);
    if (!ctx) return { ok: false, error: 'Not in a room.' };
    const res = useQ(ctx.room, ctx.player);
    this.flushOutbox(ctx.room);
    this.checkWin(ctx.room);
    return res;
  }

  actionPrimary(socketId: string): ActionAck {
    const ctx = this.getSeatContext(socketId);
    if (!ctx) return { ok: false, error: 'Not in a room.' };
    const res = usePrimary(ctx.room, ctx.player, (r, p) => this.openCctvForPlayer(r, p, 'portable'));
    this.flushOutbox(ctx.room);
    this.checkWin(ctx.room);
    return res;
  }

  actionSecondary(socketId: string): ActionAck {
    const ctx = this.getSeatContext(socketId);
    if (!ctx) return { ok: false, error: 'Not in a room.' };
    const res = useSecondary(ctx.room, ctx.player);
    this.flushOutbox(ctx.room);
    this.checkWin(ctx.room);
    return res;
  }

  shaftToggle(socketId: string): ActionAck {
    const ctx = this.getSeatContext(socketId);
    if (!ctx) return { ok: false, error: 'Not in a room.' };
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
    const res = completeTask(ctx.room, ctx.player, nodeId, pin);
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
    ctx.player.repairActive = active;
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

  meetingVote(socketId: string, targetId: string): ActionAck {
    const ctx = this.getSeatContext(socketId);
    if (!ctx) return { ok: false, error: 'Not in a room.' };
    const prevPhase = ctx.room.phase;
    const res = castVote(ctx.room, ctx.player, targetId);
    this.syncPhaseAndMeeting(ctx.room, prevPhase);
    return res;
  }

  chatSend(socketId: string, text: string, quick = false): ActionAck {
    const ctx = this.getSeatContext(socketId);
    if (!ctx) return { ok: false, error: 'Not in a room.' };
    const res = sendChat(ctx.room, ctx.player, text, quick);
    this.flushOutbox(ctx.room);
    return res;
  }

  applyPlayerInput(socketId: string, packet: PlayerInputPacket): void {
    const ctx = this.getSeatContext(socketId);
    if (!ctx) return;
    const { room, player } = ctx;
    if (packet.seq < player.lastSeq) return;

    player.lastSeq = packet.seq;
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
  tickAllRooms(dtSec: number): void {
    const now = Date.now();

    for (const room of this.rooms.values()) {
      room.tick += 1;
      room.realSec += dtSec;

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
              p.takedownCooldownSec = Math.max(0, p.takedownCooldownSec - dtSec);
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
        }

        // 3. Bot AI (lobby wander + playing AI, which may report a body and enter 'meeting')
        tickBots(room, dtSec, {
          openPortableCctv: (r, p) => this.openCctvForPlayer(r, p, 'portable'),
          closeAllCctv: r => this.closeAllCctvInRoom(r)
        });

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
              undefined,
              undefined,
              p.alive ? room.arena.props : undefined
            );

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
}
