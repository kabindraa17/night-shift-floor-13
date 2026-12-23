import type {
  CctvPrivateState,
  CctvSource,
  HostSettings,
  JoinSuccessPayload,
  PlayerInputPacket,
  PrivateRolePacket,
  RoomSnapshot,
  RoomSummaryState,
  ShiftBotId
} from './types.js';

export interface ActionAck {
  ok: boolean;
  error?: string;
}

export interface JoinAck extends ActionAck {
  data?: JoinSuccessPayload;
}

export interface ClientToServerEvents {
  'room:create': (payload: { playerName: string; botId?: ShiftBotId }, ack: (res: JoinAck) => void) => void;
  'room:join': (payload: { roomCode: string; playerName: string; botId?: ShiftBotId }, ack: (res: JoinAck) => void) => void;
  'room:reconnect': (payload: { roomCode: string; reconnectToken: string }, ack: (res: JoinAck) => void) => void;
  'room:leave': (ack?: (res: ActionAck) => void) => void;
  'lobby:selectBot': (payload: { botId: ShiftBotId }, ack?: (res: ActionAck) => void) => void;
  'lobby:updateSettings': (payload: Partial<HostSettings>, ack?: (res: ActionAck) => void) => void;
  'lobby:addBot': (ack?: (res: ActionAck) => void) => void;
  'lobby:removeBot': (ack?: (res: ActionAck) => void) => void;
  'lobby:startMatch': (ack?: (res: ActionAck) => void) => void;
  'lobby:returnToLobby': (ack?: (res: ActionAck) => void) => void;
  'player:input': (packet: PlayerInputPacket) => void;
  'cctv:open': (payload: { source: CctvSource }, ack?: (res: ActionAck) => void) => void;
  'cctv:switchCamera': (payload: { cameraId: string }, ack?: (res: ActionAck) => void) => void;
  'cctv:close': (ack?: (res: ActionAck) => void) => void;
}

export interface ServerToClientEvents {
  'room:state': (room: RoomSummaryState) => void;
  'game:snapshot': (snapshot: RoomSnapshot) => void;
  'game:privateRole': (packet: PrivateRolePacket) => void;
  'cctv:privateState': (state: CctvPrivateState) => void;
  'room:notice': (payload: { kind: 'info' | 'warn' | 'error'; message: string }) => void;
}
