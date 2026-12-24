import cors from '@fastify/cors';
import Fastify from 'fastify';
import { Server } from 'socket.io';
import {
  SERVER_TICK_HZ,
  SERVER_TICK_MS,
  type ActionAck,
  type ClientToServerEvents,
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
  emitChat: (socketId, msg) => io.to(socketId).emit('chat:message', msg)
});

fastify.get('/health', async () => ({
  ok: true,
  service: 'night-shift-floor-13',
  tickHz: SERVER_TICK_HZ,
  activeRooms: rooms.getRoomCount(),
  uptimeSec: Math.round((Date.now() - startedAtMs) / 1000),
  corsMode: corsOrigin === true ? 'wildcard' : 'allowlist'
}));

io.on('connection', socket => {
  socket.on('room:create', (payload, ack) => {
    const data = rooms.createRoom(socket.id, payload.playerName, payload.botId);
    void socket.join(data.roomCode);
    ack({ ok: true, data });
  });

  socket.on('room:join', (payload, ack) => {
    const res = rooms.joinRoom(socket.id, payload.roomCode, payload.playerName, payload.botId);
    if (!res.ok) {
      ack({ ok: false, error: res.error });
      return;
    }
    void socket.join(res.data.roomCode);
    ack({ ok: true, data: res.data });
  });

  socket.on('room:reconnect', (payload, ack) => {
    const res = rooms.reconnectPlayer(socket.id, payload.roomCode, payload.reconnectToken);
    if (!res.ok) {
      ack({ ok: false, error: res.error });
      return;
    }
    void socket.join(res.data.roomCode);
    ack({ ok: true, data: res.data });
  });

  socket.on('room:leave', ack => {
    const prevCode = rooms.leaveRoom(socket.id);
    if (prevCode) void socket.leave(prevCode);
    ack?.({ ok: true });
  });

  socket.on('lobby:selectBot', (payload, ack) => {
    ack?.(rooms.selectBot(socket.id, payload.botId));
  });

  socket.on('lobby:updateName', (payload, ack) => {
    ack?.(rooms.updateName(socket.id, payload.name));
  });

  socket.on('lobby:updateSettings', (payload, ack) => {
    ack?.(rooms.updateSettings(socket.id, payload));
  });

  socket.on('lobby:addBot', ack => {
    ack?.(rooms.addBot(socket.id));
  });

  socket.on('lobby:removeBot', ack => {
    ack?.(rooms.removeBot(socket.id));
  });

  socket.on('lobby:startMatch', ack => {
    ack?.(rooms.startMatch(socket.id));
  });

  socket.on('lobby:returnToLobby', ack => {
    ack?.(rooms.returnToLobby(socket.id));
  });

  socket.on('cctv:open', (payload, ack) => {
    ack?.(rooms.openCctv(socket.id, payload.source));
  });

  socket.on('cctv:switchCamera', (payload, ack) => {
    ack?.(rooms.switchCctvCamera(socket.id, payload.cameraId));
  });

  socket.on('cctv:close', ack => {
    ack?.(rooms.closeCctv(socket.id));
  });

  const unwrapTargetArgs = (
    payloadOrAck?: { targetId?: string } | ((res: ActionAck) => void),
    maybeAck?: (res: ActionAck) => void
  ): { targetId?: string; ack?: (res: ActionAck) => void } => {
    if (typeof payloadOrAck === 'function') {
      return { ack: payloadOrAck };
    }
    return { targetId: payloadOrAck?.targetId, ack: maybeAck };
  };

  socket.on('action:q', (payload, ack) => {
    const parsed = unwrapTargetArgs(payload, ack);
    parsed.ack?.(rooms.actionQ(socket.id, parsed.targetId));
  });

  socket.on('action:primary', (payload, ack) => {
    const parsed = unwrapTargetArgs(payload, ack);
    parsed.ack?.(rooms.actionPrimary(socket.id, parsed.targetId));
  });

  socket.on('action:secondary', (payload, ack) => {
    const parsed = unwrapTargetArgs(payload, ack);
    parsed.ack?.(rooms.actionSecondary(socket.id, parsed.targetId));
  });

  socket.on('shaft:toggle', ack => {
    ack?.(rooms.shaftToggle(socket.id));
  });

  socket.on('shaft:move', (payload, ack) => {
    ack?.(rooms.shaftMove(socket.id, payload.toShaftId));
  });

  socket.on('task:start', (payload, ack) => {
    ack?.(rooms.taskStart(socket.id, payload.nodeId));
  });

  socket.on('task:complete', (payload, ack) => {
    ack?.(rooms.taskComplete(socket.id, payload.nodeId, payload.pin));
  });

  socket.on('task:cancel', ack => {
    ack?.(rooms.taskCancel(socket.id));
  });

  socket.on('sabotage:trigger', (payload, ack) => {
    ack?.(rooms.sabotageTrigger(socket.id, payload.kind, payload.roomId));
  });

  socket.on('sabotage:repair', payload => {
    rooms.sabotageRepair(socket.id, payload.active);
  });

  socket.on('meeting:report', ack => {
    ack?.(rooms.meetingReport(socket.id));
  });

  socket.on('meeting:emergency', ack => {
    ack?.(rooms.meetingEmergency(socket.id));
  });

  socket.on('meeting:vote', (payload, ack) => {
    ack?.(rooms.meetingVote(socket.id, payload.targetId));
  });

  socket.on('chat:send', (payload, ack) => {
    ack?.(rooms.chatSend(socket.id, payload.text, payload.quick));
  });

  socket.on('sandbox:cmd', (cmd, ack) => {
    ack?.(rooms.handleSandboxCommand(socket.id, cmd));
  });

  socket.on('player:input', packet => {
    rooms.applyPlayerInput(socket.id, packet);
  });

  socket.on('disconnect', () => {
    rooms.handleDisconnect(socket.id);
  });
});

// Authoritative 20Hz simulation loop (50ms fixed dt)
const TICK_DT_SEC = SERVER_TICK_MS / 1000;
const simTimer = setInterval(() => {
  rooms.tickAllRooms(TICK_DT_SEC);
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
