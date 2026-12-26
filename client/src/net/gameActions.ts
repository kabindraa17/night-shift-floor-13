import type { ActionAck, EmoteId, NightAction, PunishmentKind, SabotageKind, SandboxCommand } from '@ns13/shared';

export interface GameActions {
  q: (targetId?: string) => void;
  primary: (targetId?: string) => void;
  secondary: (targetId?: string) => void;
  shaftToggle: () => void;
  shaftMove: (toShaftId: string) => void;
  taskStart: (nodeId: string) => Promise<ActionAck>;
  taskComplete: (nodeId: string, pin?: string) => Promise<ActionAck>;
  taskCancel: () => void;
  sabotageTrigger: (kind: SabotageKind, roomId?: string) => void;
  sabotageRepair: (active: boolean) => void;
  report: () => void;
  emergency: () => void;
  vote: (targetId: string, punishment?: PunishmentKind) => void;
  night: (action: NightAction) => void;
  sendChat: (text: string, quick?: boolean) => void;
  emote: (emote: EmoteId) => void;
  haunt: () => void;
  sandboxCmd: (cmd: SandboxCommand) => void;
}
