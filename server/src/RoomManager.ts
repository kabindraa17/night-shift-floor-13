import crypto from 'node:crypto';
import {
  DEFAULT_HOST_SETTINGS,
  ELEVATOR_LOBBY_ARENA,
  SHIFT_BOTS,
  stepCircleMovement,
  type ArenaBlueprint,
  type HostSettings,
  type JoinSuccessPayload,
  type PlayerInputPacket,
  type PlayerPublicState,
  type RoomPhase,
  type RoomSnapshot,
  type RoomSummaryState,
  type ShiftBotId
} from '@ns13/shared';

export const MIN_PLAYERS = 6;
export const MAX_PLAYERS = 12;
export const RECONNECT_GRACE_MS = 30_000;

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

interface BotWanderState {
  targetX: number;
  targetY: number;
  pauseSec: number;
}

interface ServerPlayer {
  id: string;
  socketId: string | null;
  reconnectToken: string;
  disconnectTimer: ReturnType<typeof setTimeout> | null;
  name: string;
  botId: ShiftBotId;
  isBot: boolean;
  connected: boolean;
  alive: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  aimAngle: number;
  moveX: number;
  moveY: number;
  lastSeq: number;
  watchingCctv: boolean;
  disguisedAsBotId: ShiftBotId | null;
  disguisedName: string | null;
  wander: BotWanderState | null;
}

interface ManagedRoom {
  code: string;
  phase: RoomPhase;
  hostId: string;
  settings: HostSettings;
  arena: ArenaBlueprint;
  tick: number;
  players: Map<string, ServerPlayer>;
}

export interface RoomBroadcaster {
  emitRoomState: (roomCode: string, state: RoomSummaryState) => void;
  emitSnapshot: (roomCode: string, snapshot: RoomSnapshot) => void;
  emitNotice: (roomCode: string, kind: 'info' | 'warn' | 'error', message: string) => void;
}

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

  private toPublicPlayer(room: ManagedRoom, p: ServerPlayer): PlayerPublicState {
    return {
      id: p.id,
      name: p.name,
      botId: p.botId,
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
      disguisedAsBotId: p.disguisedAsBotId,
      disguisedName: p.disguisedName
    };
  }

  private buildRoomSummary(room: ManagedRoom): RoomSummaryState {
    const players: PlayerPublicState[] = [];
    for (const p of room.players.values()) {
      players.push(this.toPublicPlayer(room, p));
    }
    return {
      code: room.code,
      phase: room.phase,
      hostId: room.hostId,
      settings: { ...room.settings },
      players,
      arena: room.arena
    };
  }

  private broadcastState(room: ManagedRoom): void {
    this.broadcaster.emitRoomState(room.code, this.buildRoomSummary(room));
  }

  private spawnBotInRoom(room: ManagedRoom): ServerPlayer | null {
    if (room.players.size >= MAX_PLAYERS) return null;
    const botId = this.pickAvailableBotId(room);
    const profile = SHIFT_BOTS.find(b => b.id === botId) ?? SHIFT_BOTS[0];
    const spawn = this.getSpawnPoint(room, room.players.size);
    const id = `bot_${crypto.randomBytes(6).toString('hex')}`;

    const bot: ServerPlayer = {
      id,
      socketId: null,
      reconnectToken: '',
      disconnectTimer: null,
      name: `${profile.name} [BOT]`,
      botId,
      isBot: true,
      connected: true,
      alive: true,
      x: spawn.x,
      y: spawn.y,
      vx: 0,
      vy: 0,
      aimAngle: 0,
      moveX: 0,
      moveY: 0,
      lastSeq: 0,
      watchingCctv: false,
      disguisedAsBotId: null,
      disguisedName: null,
      wander: {
        targetX: spawn.x,
        targetY: spawn.y,
        pauseSec: 0.6 + Math.random() * 1.6
      }
    };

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
      tick: 0,
      players: new Map()
    };

    const botId = this.pickAvailableBotId(room, preferredBotId);
    const spawn = this.getSpawnPoint(room, 0);

    const host: ServerPlayer = {
      id: playerId,
      socketId,
      reconnectToken,
      disconnectTimer: null,
      name: sanitizeName(playerName),
      botId,
      isBot: false,
      connected: true,
      alive: true,
      x: spawn.x,
      y: spawn.y,
      vx: 0,
      vy: 0,
      aimAngle: 0,
      moveX: 0,
      moveY: 0,
      lastSeq: 0,
      watchingCctv: false,
      disguisedAsBotId: null,
      disguisedName: null,
      wander: null
    };

    room.players.set(playerId, host);
    this.rooms.set(code, room);
    this.socketToSeat.set(socketId, { roomCode: code, playerId });

    const summary = this.buildRoomSummary(room);
    return { roomCode: code, playerId, reconnectToken, room: summary };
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

    const player: ServerPlayer = {
      id: playerId,
      socketId,
      reconnectToken,
      disconnectTimer: null,
      name: sanitizeName(playerName),
      botId,
      isBot: false,
      connected: true,
      alive: true,
      x: spawn.x,
      y: spawn.y,
      vx: 0,
      vy: 0,
      aimAngle: 0,
      moveX: 0,
      moveY: 0,
      lastSeq: 0,
      watchingCctv: false,
      disguisedAsBotId: null,
      disguisedName: null,
      wander: null
    };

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

    player.connected = false;
    player.socketId = null;
    player.moveX = 0;
    player.moveY = 0;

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

  selectBot(socketId: string, botId: ShiftBotId): { ok: boolean; error?: string } {
    const ctx = this.getSeatContext(socketId);
    if (!ctx) return { ok: false, error: 'Not in a room.' };
    const { room, player } = ctx;
    if (room.phase !== 'lobby') return { ok: false, error: 'Cannot change Shift-Bot during a shift.' };

    for (const other of room.players.values()) {
      if (other.id !== player.id && other.botId === botId) {
        return { ok: false, error: 'That Shift-Bot is already claimed.' };
      }
    }

    player.botId = botId;
    this.broadcastState(room);
    return { ok: true };
  }

  updateSettings(socketId: string, patch: Partial<HostSettings>): { ok: boolean; error?: string } {
    const ctx = this.getSeatContext(socketId);
    if (!ctx) return { ok: false, error: 'Not in a room.' };
    const { room, player } = ctx;
    if (room.hostId !== player.id) return { ok: false, error: 'Only the Host can update settings.' };
    if (room.phase !== 'lobby') return { ok: false, error: 'Settings can only be changed in the lobby.' };

    const s = room.settings;
    room.settings = {
      gameMode: patch.gameMode ?? s.gameMode,
      visionStyle: patch.visionStyle ?? s.visionStyle,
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

  addBot(socketId: string): { ok: boolean; error?: string } {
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

  removeBot(socketId: string): { ok: boolean; error?: string } {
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

  startMatch(socketId: string): { ok: boolean; error?: string } {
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

    room.phase = 'playing';
    let idx = 0;
    for (const p of room.players.values()) {
      const pt = this.getSpawnPoint(room, idx++);
      p.x = pt.x;
      p.y = pt.y;
      p.vx = 0;
      p.vy = 0;
      p.alive = true;
    }

    this.broadcastState(room);
    this.broadcaster.emitNotice(
      room.code,
      'info',
      `Shift started with ${room.players.size} Shift-Bots (Phase 1 live 20Hz sandbox).`
    );
    return { ok: true };
  }

  applyPlayerInput(socketId: string, packet: PlayerInputPacket): void {
    const ctx = this.getSeatContext(socketId);
    if (!ctx) return;
    const { player } = ctx;
    if (packet.seq < player.lastSeq) return;

    player.lastSeq = packet.seq;
    player.moveX = clamp(packet.moveX, -1, 1);
    player.moveY = clamp(packet.moveY, -1, 1);
    if (Number.isFinite(packet.aimAngle)) {
      player.aimAngle = packet.aimAngle;
    }
  }

  getRoomCodeForSocket(socketId: string): string | null {
    return this.socketToSeat.get(socketId)?.roomCode ?? null;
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
   * Authoritative 20Hz physics tick for all active rooms (humans + bots).
   */
  tickAllRooms(dtSec: number): void {
    const now = Date.now();
    for (const room of this.rooms.values()) {
      room.tick += 1;
      const snapshotPlayers: PlayerPublicState[] = [];

      for (const p of room.players.values()) {
        if (p.isBot && p.wander) {
          this.updateBotWander(room, p, dtSec);
        }

        const next = stepCircleMovement(
          p.x,
          p.y,
          p.moveX,
          p.moveY,
          dtSec,
          room.arena.walls,
          room.arena.width,
          room.arena.height
        );

        p.x = next.x;
        p.y = next.y;
        p.vx = next.vx;
        p.vy = next.vy;

        snapshotPlayers.push(this.toPublicPlayer(room, p));
      }

      this.broadcaster.emitSnapshot(room.code, {
        tick: room.tick,
        serverTime: now,
        phase: room.phase,
        players: snapshotPlayers
      });
    }
  }

  private updateBotWander(room: ManagedRoom, bot: ServerPlayer, dtSec: number): void {
    const w = bot.wander;
    if (!w) return;

    if (w.pauseSec > 0) {
      w.pauseSec -= dtSec;
      bot.moveX = 0;
      bot.moveY = 0;
      return;
    }

    const dx = w.targetX - bot.x;
    const dy = w.targetY - bot.y;
    const dist = Math.hypot(dx, dy);

    if (dist < 18) {
      // Pick a new open lobby waypoint and pause briefly
      const pts = room.arena.spawnPoints;
      const pick = pts[crypto.randomInt(pts.length)];
      w.targetX = pick.x + (Math.random() * 70 - 35);
      w.targetY = pick.y + (Math.random() * 70 - 35);
      w.pauseSec = 0.8 + Math.random() * 1.8;
      bot.moveX = 0;
      bot.moveY = 0;
      return;
    }

    const nx = dx / dist;
    const ny = dy / dist;
    bot.moveX = nx * 0.72;
    bot.moveY = ny * 0.72;
    bot.aimAngle = Math.atan2(ny, nx);
  }
}
