import type {
  CctvPrivateState,
  CctvSource,
  ChatMessage,
  FxEvent,
  HostSettings,
  JoinSuccessPayload,
  MeetingView,
  PlayerInputPacket,
  PlayerPrivateState,
  PrivateRolePacket,
  RoomSnapshot,
  RoomSummaryState,
  SabotageKind,
  SandboxCommand,
  ShiftBotId
} from './types.js';
import type { NightAction, PunishmentKind } from './night.js';
import type { EmoteId, PublicRoomInfo } from './social.js';

export interface ActionAck {
  ok: boolean;
  error?: string;
}

export interface JoinAck extends ActionAck {
  data?: JoinSuccessPayload;
}

export interface ClientToServerEvents {
  'room:create': (payload: { playerName: string; botId?: ShiftBotId }, ack: (res: JoinAck) => void) => void;
  /** `clientId` is a random per-browser id. It lets a host's removal stick and is never sent to other players. */
  'room:join': (payload: { roomCode: string; playerName: string; botId?: ShiftBotId; clientId?: string }, ack: (res: JoinAck) => void) => void;
  'room:reconnect': (payload: { roomCode: string; reconnectToken: string }, ack: (res: JoinAck) => void) => void;
  'room:leave': (ack?: (res: ActionAck) => void) => void;
  'lobby:selectBot': (payload: { botId: ShiftBotId }, ack?: (res: ActionAck) => void) => void;
  'lobby:updateName': (payload: { name: string }, ack?: (res: ActionAck) => void) => void;
  'lobby:updateSettings': (payload: Partial<HostSettings>, ack?: (res: ActionAck) => void) => void;
  'lobby:addBot': (ack?: (res: ActionAck) => void) => void;
  'lobby:removeBot': (ack?: (res: ActionAck) => void) => void;
  'lobby:kick': (payload: { playerId: string }, ack?: (res: ActionAck) => void) => void;
  'lobby:transferHost': (payload: { playerId: string }, ack?: (res: ActionAck) => void) => void;
  'rooms:listPublic': (ack: (rooms: PublicRoomInfo[]) => void) => void;
  'player:emote': (payload: { emote: EmoteId }, ack?: (res: ActionAck) => void) => void;
  'night:action': (action: NightAction, ack?: (res: ActionAck) => void) => void;
  'ghost:haunt': (ack?: (res: ActionAck) => void) => void;
  'lobby:startMatch': (ack?: (res: ActionAck) => void) => void;
  'lobby:returnToLobby': (ack?: (res: ActionAck) => void) => void;
  'player:input': (packet: PlayerInputPacket) => void;
  'cctv:open': (payload: { source: CctvSource }, ack?: (res: ActionAck) => void) => void;
  'cctv:switchCamera': (payload: { cameraId: string }, ack?: (res: ActionAck) => void) => void;
  'cctv:close': (ack?: (res: ActionAck) => void) => void;
  'action:q': (payload?: { targetId?: string }, ack?: (res: ActionAck) => void) => void;
  'action:primary': (payload?: { targetId?: string }, ack?: (res: ActionAck) => void) => void;
  'action:secondary': (payload?: { targetId?: string }, ack?: (res: ActionAck) => void) => void;
  'shaft:toggle': (ack?: (res: ActionAck) => void) => void;
  'shaft:move': (payload: { toShaftId: string }, ack?: (res: ActionAck) => void) => void;
  'task:start': (payload: { nodeId: string }, ack?: (res: ActionAck) => void) => void;
  'task:complete': (payload: { nodeId: string; pin?: string }, ack?: (res: ActionAck) => void) => void;
  'task:cancel': (ack?: (res: ActionAck) => void) => void;
  'sabotage:trigger': (payload: { kind: SabotageKind; roomId?: string }, ack?: (res: ActionAck) => void) => void;
  'sabotage:repair': (payload: { active: boolean }) => void;
  'meeting:report': (ack?: (res: ActionAck) => void) => void;
  'meeting:emergency': (ack?: (res: ActionAck) => void) => void;
  'meeting:vote': (payload: { targetId: string; punishment?: PunishmentKind }, ack?: (res: ActionAck) => void) => void;
  'chat:send': (payload: { text: string; quick?: boolean }, ack?: (res: ActionAck) => void) => void;
  'sandbox:cmd': (cmd: SandboxCommand, ack?: (res: ActionAck) => void) => void;
}

export interface ServerToClientEvents {
  'room:state': (room: RoomSummaryState) => void;
  'game:snapshot': (snapshot: RoomSnapshot) => void;
  'game:privateRole': (packet: PrivateRolePacket) => void;
  'game:privateState': (state: PlayerPrivateState) => void;
  'game:fx': (fx: FxEvent) => void;
  'cctv:privateState': (state: CctvPrivateState) => void;
  'meeting:state': (view: MeetingView | null) => void;
  'chat:message': (msg: ChatMessage) => void;
  /** Sent to a player the host removed, just before their seat is dropped. */
  'room:kicked': (payload: { message: string }) => void;
  'room:notice': (payload: { kind: 'info' | 'warn' | 'error'; message: string }) => void;
}
