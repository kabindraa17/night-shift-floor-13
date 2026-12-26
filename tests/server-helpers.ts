import type {
  FxEvent,
  HostSettings,
  MapId,
  PlayerPrivateState,
  RoomSnapshot,
  RoomSummaryState
} from '@ns13/shared';
import { RoomManager, type RoomBroadcaster } from '../server/src/RoomManager';

export const DT = 0.05;

export function setup(settings: Partial<HostSettings> = {}, bots = 0) {
  const snapshots = new Map<string, RoomSnapshot>();
  const privates = new Map<string, PlayerPrivateState>();
  const fx: Array<{ socketId: string; fx: FxEvent }> = [];
  const kicked: Array<{ roomCode: string; socketId: string; message: string }> = [];
  const states: RoomSummaryState[] = [];
  const broadcaster: RoomBroadcaster = {
    emitRoomState: (_code, state) => void states.push(structuredClone(state)),
    emitSnapshot: (id, s) => void snapshots.set(id, s),
    emitNotice: () => {},
    emitCctvState: () => {},
    emitPrivateRole: () => {},
    emitPrivateState: (id, s) => void privates.set(id, s),
    emitFx: (socketId, e) => void fx.push({ socketId, fx: e }),
    emitMeetingState: () => {},
    emitChat: () => {},
    kickSocket: (roomCode, socketId, message) => void kicked.push({ roomCode, socketId, message })
  };
  const rm = new RoomManager(broadcaster);
  const host = rm.createRoom('host', 'Hana');
  // Older tests time things exactly, so the night features are opt-in here.
  rm.updateSettings('host', {
    nightManager: false,
    rearrange: false,
    evidence: false,
    altPunishments: false,
    secretGoals: false,
    pairJobs: false,
    radio: false,
    ...settings
  });
  for (let i = 0; i < bots; i++) rm.addBot('host');
  const code = host.roomCode;
  const join = (name: string) => {
    const res = rm.joinRoom(name, code, name);
    if (!res.ok) throw new Error(res.error);
    return res.data;
  };
  const tick = (sec: number) => {
    for (let t = 0; t < sec - 1e-9; t += DT) rm.tickAllRooms(DT);
  };
  const debug = () => {
    const d = rm.getDebugState(code);
    if (!d) throw new Error('room is gone');
    return d;
  };
  return { rm, host, code, join, tick, debug, snapshots, privates, fx, kicked, states };
}

export const MAPS: MapId[] = ['basement_b2', 'skybridge_13', 'floor13', 'penthouse14'];
