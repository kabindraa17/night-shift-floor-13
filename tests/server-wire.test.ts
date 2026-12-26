import { afterAll, beforeAll, expect, it } from 'vitest';
import { io, type Socket } from '../client/node_modules/socket.io-client';

const PORT = 34517;
const sockets: Socket[] = [];

function connect(): Promise<Socket> {
  const s = io(`http://127.0.0.1:${PORT}`, { transports: ['websocket'], forceNew: true });
  sockets.push(s);
  return new Promise((resolve, reject) => {
    s.on('connect', () => resolve(s));
    s.on('connect_error', reject);
  });
}

const once = <T>(s: Socket, event: string) => new Promise<T>(resolve => s.once(event, resolve));

beforeAll(async () => {
  process.env.PORT = String(PORT);
  process.env.HOST = '127.0.0.1';
  await import('../server/src/index');
});
afterAll(() => sockets.forEach(s => s.disconnect()));

const EVENTS = [
  'room:create', 'room:join', 'room:reconnect', 'lobby:selectBot', 'lobby:updateName', 'lobby:updateSettings',
  'lobby:addBot', 'lobby:removeBot', 'lobby:kick', 'lobby:transferHost', 'lobby:startMatch', 'rooms:listPublic',
  'player:input', 'player:emote', 'ghost:haunt', 'cctv:open', 'cctv:switchCamera', 'cctv:close', 'action:q',
  'action:primary', 'action:secondary', 'shaft:toggle', 'shaft:move', 'task:start', 'task:complete', 'task:cancel',
  'sabotage:trigger', 'sabotage:repair', 'meeting:report', 'meeting:emergency', 'meeting:vote', 'chat:send',
  'sandbox:cmd', 'lobby:returnToLobby', 'room:leave'
];
const JUNK = [
  undefined, null, 0, 'x', [], {}, { targetId: {} }, { kind: 'constructor' }, { cmd: null },
  { roomCode: 5, playerName: {}, botId: 'toString', name: [], source: 1, text: 9, playerId: null, seq: 'a', moveX: {} },
  { kind: 'set_role', role: 'toString' }, { kind: 'launch_task', taskType: 'nope' }, { kind: 'summon_dummy', asRole: 'x' }
];

it('stays up and usable whatever a client sends', async () => {
  const bad = await connect();
  for (const phase of ['none', 'lobby', 'sandbox']) {
    if (phase !== 'none') await bad.emitWithAck('room:create', { playerName: 'Bad' });
    if (phase === 'sandbox') {
      await bad.emitWithAck('lobby:updateSettings', { gameMode: 'sandbox' });
      expect(await bad.emitWithAck('lobby:startMatch')).toEqual({ ok: true });
    }
    for (const event of EVENTS) {
      if (phase === 'sandbox' && ['room:create', 'room:leave', 'lobby:returnToLobby'].includes(event)) continue;
      for (const junk of JUNK) {
        bad.emit(event, junk);
        bad.emit(event, junk, 'not a function');
      }
      bad.emit(event);
    }
  }
  const good = await connect();
  const res = await good.emitWithAck('room:create', { playerName: 'Good' });
  expect(res).toMatchObject({ ok: true, data: { room: { players: [{ name: 'Good' }] } } });
});

it('runs actions sent without an ack', async () => {
  const host = await connect();
  await host.emitWithAck('room:create', { playerName: 'Host' });
  const state = once<{ players: unknown[] }>(host, 'room:state');
  host.emit('lobby:addBot');
  expect((await state).players).toHaveLength(2);
});

it('kicks over the wire: the player is told and stops receiving the room', async () => {
  const host = await connect();
  const amy = await connect();
  const { data } = await host.emitWithAck('room:create', { playerName: 'Host' });
  const joined = await amy.emitWithAck('room:join', { roomCode: data.roomCode, playerName: 'Amy' });
  const told = once<{ message: string }>(amy, 'room:kicked');
  expect(await host.emitWithAck('lobby:kick', { playerId: joined.data.playerId })).toEqual({ ok: true });
  expect((await told).message).toMatch(/removed/);
  let heard = 0;
  amy.on('room:state', () => heard++);
  await host.emitWithAck('lobby:addBot');
  await amy.emitWithAck('rooms:listPublic');
  expect(heard).toBe(0);
});
