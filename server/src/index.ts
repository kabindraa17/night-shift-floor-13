import cors from '@fastify/cors';
import Fastify from 'fastify';
import { Server, type Socket } from 'socket.io';
import {
  SERVER_TICK_HZ,
  SERVER_TICK_MS,
  type CctvSource,
  type ClientToServerEvents,
  type EmoteId,
  type HostSettings,
  type NightAction,
  type PunishmentKind,
  type PlayerInputPacket,
  type SabotageKind,
  type SandboxCommand,
  type ShiftBotId,
  type ServerToClientEvents
} from '@ns13/shared';
import { RoomManager } from './RoomManager.js';

const PORT = Number.parseInt(process.env.PORT ?? '3001', 10);
const HOST = process.env.HOST ?? '0.0.0.0';
const RAW_ORIGINS = (process.env.CLIENT_ORIGIN ?? '*').trim();

function parseCorsOrigin(raw: string): true | string[] {
  if (!raw || raw === '*') return true;
  const list = raw
    .split(',')
    .map(s => s.trim())
    .filter(s => s.length > 0);
  return list.length > 0 ? list : true;
}

const corsOrigin = parseCorsOrigin(RAW_ORIGINS);
const startedAtMs = Date.now();

const fastify = Fastify({ logger: false, trustProxy: true });
await fastify.register(cors, {
  origin: corsOrigin,
  methods: ['GET', 'POST', 'OPTIONS'],
  credentials: corsOrigin !== true
});

const io = new Server<ClientToServerEvents, ServerToClientEvents>(fastify.server, {
  transports: ['websocket', 'polling'],
  pingInterval: 15_000,
  pingTimeout: 20_000,
  // Every legitimate message is far below this.
  maxHttpBufferSize: 64 * 1024,
  cors: {
    origin: corsOrigin,
    methods: ['GET', 'POST'],
    credentials: corsOrigin !== true
  }
});

const rooms = new RoomManager({
  emitRoomState: (code, state) => io.to(code).emit('room:state', state),
  emitSnapshot: (socketId, snapshot) => io.to(socketId).emit('game:snapshot', snapshot),
  emitNotice: (code, kind, message) => io.to(code).emit('room:notice', { kind, message }),
  emitCctvState: (socketId, state) => io.to(socketId).emit('cctv:privateState', state),
  emitPrivateRole: (socketId, packet) => io.to(socketId).emit('game:privateRole', packet),
  emitPrivateState: (socketId, state) => io.to(socketId).emit('game:privateState', state),
  emitFx: (socketId, fx) => io.to(socketId).emit('game:fx', fx),
  emitMeetingState: (socketId, view) => io.to(socketId).emit('meeting:state', view),
  emitChat: (socketId, msg) => io.to(socketId).emit('chat:message', msg),
  kickSocket: (code, socketId, message) => {
    io.to(socketId).emit('room:kicked', { message });
    io.in(socketId).socketsLeave(code);
  }
});

fastify.get('/health', async () => ({
  ok: true,
  service: 'night-shift-floor-13',
  tickHz: SERVER_TICK_HZ,
  activeRooms: rooms.getRoomCount(),
  uptimeSec: Math.round((Date.now() - startedAtMs) / 1000),
  corsMode: corsOrigin === true ? 'wildcard' : 'allowlist'
}));

type Payload = Record<string, unknown>;

function str(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function optionalStr(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined;
}

io.on('connection', socket => {
  // The typed socket describes what our own client sends. Anyone can send anything, so read it as unknown.
  const raw = socket as unknown as Socket;

  /**
   * Registers one client event. The payload may be missing or malformed and the ack may be absent;
   * neither may stop the action from running or take the server down.
   */
  const on = (event: keyof ClientToServerEvents, run: (payload: Payload) => unknown): void => {
    raw.on(event, (...args: unknown[]) => {
      const last = args[args.length - 1];
      const ack = typeof last === 'function' ? (last as (res: unknown) => void) : null;
      const first = args[0];
      const payload = typeof first === 'object' && first !== null ? (first as Payload) : {};
      let res: unknown;
      try {
        res = run(payload) ?? { ok: true };
      } catch (err) {
        console.error(`[Night Shift Floor 13] ${event} failed:`, err);
        res = { ok: false, error: 'Something went wrong. Try again.' };
      }
      ack?.(res);
    });
  };

  /** Moves the socket between Socket.IO rooms so it stops hearing about a room it has left. */
  const enterRoom = (prevCode: string | null, nextCode: string): void => {
    if (prevCode && prevCode !== nextCode) void socket.leave(prevCode);
    void socket.join(nextCode);
  };

  on('room:create', p => {
    const prev = rooms.getRoomCodeFor(socket.id);
    const data = rooms.createRoom(socket.id, str(p.playerName), optionalStr(p.botId) as ShiftBotId | undefined);
    enterRoom(prev, data.roomCode);
    return { ok: true, data };
  });

  on('room:join', p => {
    const prev = rooms.getRoomCodeFor(socket.id);
    const res = rooms.joinRoom(
      socket.id,
      str(p.roomCode),
      str(p.playerName),
      optionalStr(p.botId) as ShiftBotId | undefined,
      optionalStr(p.clientId)?.slice(0, 64)
    );
    if (res.ok) enterRoom(prev, res.data.roomCode);
    return res;
  });

  on('room:reconnect', p => {
    const prev = rooms.getRoomCodeFor(socket.id);
    const res = rooms.reconnectPlayer(socket.id, str(p.roomCode), str(p.reconnectToken));
    if (res.ok) enterRoom(prev, res.data.roomCode);
    return res;
  });

  on('room:leave', () => {
    const prev = rooms.leaveRoom(socket.id);
    if (prev) void socket.leave(prev);
  });

  // Values cast below are checked against the known ids inside RoomManager.
  on('rooms:listPublic', () => rooms.listPublicRooms());
  on('lobby:selectBot', p => rooms.selectBot(socket.id, str(p.botId) as ShiftBotId));
  on('lobby:updateName', p => rooms.updateName(socket.id, str(p.name)));
  on('lobby:updateSettings', p => rooms.updateSettings(socket.id, p as Partial<HostSettings>));
  on('lobby:addBot', () => rooms.addBot(socket.id));
  on('lobby:removeBot', () => rooms.removeBot(socket.id));
  on('lobby:kick', p => rooms.kickPlayer(socket.id, str(p.playerId)));
  on('lobby:transferHost', p => rooms.transferHost(socket.id, str(p.playerId)));
  on('lobby:startMatch', () => rooms.startMatch(socket.id));
  on('lobby:returnToLobby', () => rooms.returnToLobby(socket.id));

  on('player:input', p => rooms.applyPlayerInput(socket.id, p as unknown as PlayerInputPacket));
  on('player:emote', p => rooms.playerEmote(socket.id, str(p.emote) as EmoteId));
  on('night:action', p => rooms.nightAction(socket.id, p as unknown as NightAction));
  on('ghost:haunt', () => rooms.ghostHaunt(socket.id));

  on('cctv:open', p => rooms.openCctv(socket.id, str(p.source) as CctvSource));
  on('cctv:switchCamera', p => rooms.switchCctvCamera(socket.id, str(p.cameraId)));
  on('cctv:close', () => rooms.closeCctv(socket.id));

  on('action:q', p => rooms.actionQ(socket.id, optionalStr(p.targetId)));
  on('action:primary', p => rooms.actionPrimary(socket.id, optionalStr(p.targetId)));
  on('action:secondary', p => rooms.actionSecondary(socket.id, optionalStr(p.targetId)));
  on('shaft:toggle', () => rooms.shaftToggle(socket.id));
  on('shaft:move', p => rooms.shaftMove(socket.id, str(p.toShaftId)));

  on('task:start', p => rooms.taskStart(socket.id, str(p.nodeId)));
  on('task:complete', p => rooms.taskComplete(socket.id, str(p.nodeId), optionalStr(p.pin)));
  on('task:cancel', () => rooms.taskCancel(socket.id));

  on('sabotage:trigger', p =>
    rooms.sabotageTrigger(socket.id, str(p.kind) as SabotageKind, optionalStr(p.roomId))
  );
  on('sabotage:repair', p => rooms.sabotageRepair(socket.id, p.active === true));

  on('meeting:report', () => rooms.meetingReport(socket.id));
  on('meeting:emergency', () => rooms.meetingEmergency(socket.id));
  on('meeting:vote', p => rooms.meetingVote(socket.id, str(p.targetId), optionalStr(p.punishment) as PunishmentKind | undefined));
  on('chat:send', p => rooms.chatSend(socket.id, str(p.text), p.quick === true));
  on('sandbox:cmd', p => rooms.handleSandboxCommand(socket.id, p as unknown as SandboxCommand));

  socket.on('disconnect', () => {
    rooms.handleDisconnect(socket.id);
  });
});

// Authoritative 20Hz simulation loop (50ms fixed dt)
const TICK_DT_SEC = SERVER_TICK_MS / 1000;
const simTimer = setInterval(() => {
  rooms.tickAllRooms(TICK_DT_SEC, (code, err) => {
    console.error(`[Night Shift Floor 13] Room ${code} failed to tick:`, err);
  });
}, SERVER_TICK_MS);

const shutdown = async (signal: string) => {
  console.log(`[Night Shift Floor 13] Received ${signal}, shutting down cleanly...`);
  clearInterval(simTimer);
  await io.close();
  await fastify.close();
  process.exit(0);
};

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));

await fastify.listen({ port: PORT, host: HOST });
console.log(
  `[Night Shift Floor 13] Authoritative server listening on http://${HOST}:${PORT} (${SERVER_TICK_HZ}Hz, CORS: ${
    corsOrigin === true ? '*' : corsOrigin.join(', ')
  })`
);
