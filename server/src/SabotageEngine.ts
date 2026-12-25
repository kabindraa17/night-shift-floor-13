import {
  EMPTY_SABOTAGE,
  MAP_CATALOG,
  ROLE_SPECS,
  SABOTAGE_CONSTANTS,
  computeRoomDoorways,
  type ActionAck,
  type SabotageKind
} from '@ns13/shared';
import type { ManagedRoom, ServerPlayer } from './serverTypes.js';

export type CloseAllCctvFn = (room: ManagedRoom) => void;

export function clearSabotage(room: ManagedRoom): void {
  room.sabotage = { ...EMPTY_SABOTAGE };
  room.powerOutage = false;
  room.lockdownWalls = [];
  for (const p of room.players.values()) {
    p.repairActive = false;
  }
}

export function triggerSabotage(
  room: ManagedRoom,
  actor: ServerPlayer,
  kind: SabotageKind,
  roomId: string | undefined,
  closeAllCctv: CloseAllCctvFn,
  bypassChecks = false
): ActionAck {
  if (room.phase !== 'playing') return { ok: false, error: 'Shift is not active.' };
  if (room.clock?.thirteenthHourActive) {
    return { ok: false, error: 'The floor controls the building during The 13th Hour.' };
  }
  if (bypassChecks) {
    clearSabotage(room);
  } else {
    if (!actor.alive) return { ok: false, error: 'Eliminated players cannot trigger sabotages.' };
    if (!ROLE_SPECS[actor.role].canSabotage) {
      return { ok: false, error: 'Your role cannot trigger facility sabotages.' };
    }
    if (room.elapsedSec < SABOTAGE_CONSTANTS.START_DELAY_SEC) {
      const wait = Math.ceil(SABOTAGE_CONSTANTS.START_DELAY_SEC - room.elapsedSec);
      return { ok: false, error: `Sabotage systems locked for ${wait}s at shift start.` };
    }
    if (room.sabotage.kind !== null) {
      return { ok: false, error: 'Another sabotage is already active.' };
    }
    if (room.sabotageCooldownSec > 0) {
      return { ok: false, error: `Sabotage cooling down (${Math.ceil(room.sabotageCooldownSec)}s).` };
    }
  }

  if (kind === 'power') {
    room.powerOutage = true;
    room.sabotage = {
      kind: 'power',
      remainingSec: SABOTAGE_CONSTANTS.POWER_AUTO_RESTORE_SEC,
      lockedRoomId: null,
      meltdownA: false,
      meltdownB: false,
      repairProgress: 0
    };
    closeAllCctv(room);
    room.outbox.notices.push({
      kind: 'warn',
      message: '⚡ POWER OUTAGE! Restore the Power Breakers!'
    });
    return { ok: true };
  }

  if (kind === 'meltdown') {
    const summary = MAP_CATALOG.find(m => m.id === room.settings.mapId);
    const duration =
      summary?.sizeClass === 'large'
        ? SABOTAGE_CONSTANTS.MELTDOWN_LARGE_SEC
        : SABOTAGE_CONSTANTS.MELTDOWN_SMALL_SEC;

    room.sabotage = {
      kind: 'meltdown',
      remainingSec: duration,
      lockedRoomId: null,
      meltdownA: false,
      meltdownB: false,
      repairProgress: 0
    };
    room.outbox.notices.push({
      kind: 'error',
      message: `☢ SERVER MELTDOWN (${duration}s)! Hold BOTH Scanners A & B simultaneously!`
    });
    return { ok: true };
  }

  // kind === 'lockdown'
  if (!roomId) {
    return { ok: false, error: 'Select a room for Magnetic Door Lockdown.' };
  }
  const targetRoom = room.arena.rooms.find(r => r.id === roomId);
  if (!targetRoom) {
    return { ok: false, error: 'Invalid room selected for lockdown.' };
  }

  room.lockdownWalls = computeRoomDoorways(room.arena, roomId);
  room.sabotage = {
    kind: 'lockdown',
    remainingSec: SABOTAGE_CONSTANTS.LOCKDOWN_SEC,
    lockedRoomId: roomId,
    meltdownA: false,
    meltdownB: false,
    repairProgress: 0
  };
  room.outbox.notices.push({
    kind: 'warn',
    message: `🔒 MAGNETIC LOCKDOWN: ${targetRoom.name} sealed for ${SABOTAGE_CONSTANTS.LOCKDOWN_SEC}s!`
  });
  return { ok: true };
}

function resolveSabotage(room: ManagedRoom, message?: string): void {
  clearSabotage(room);
  room.sabotageCooldownSec = SABOTAGE_CONSTANTS.COOLDOWN_SEC;
  if (message) {
    room.outbox.notices.push({ kind: 'info', message });
  }
  for (const p of room.players.values()) {
    if (ROLE_SPECS[p.role].canSabotage) p.privateDirty = true;
  }
}

export function tickSabotage(room: ManagedRoom, dtSec: number): void {
  if (room.sabotageCooldownSec > 0 && room.sabotage.kind === null) {
    room.sabotageCooldownSec = Math.max(0, room.sabotageCooldownSec - dtSec);
  }

  const sab = room.sabotage;
  if (!sab.kind) return;

  sab.remainingSec = Math.max(0, sab.remainingSec - dtSec);

  if (sab.kind === 'power') {
    const powerNode = room.arena.sabotageNodes.find(n => n.kind === 'power');
    let repairing = false;
    if (powerNode) {
      for (const p of room.players.values()) {
        if (!p.alive || p.inShaftId || !p.repairActive) continue;
        if (Math.hypot(p.x - powerNode.x, p.y - powerNode.y) <= SABOTAGE_CONSTANTS.REPAIR_RADIUS) {
          repairing = true;
          break;
        }
      }
    }

    if (repairing) {
      sab.repairProgress = Math.min(1, sab.repairProgress + dtSec / SABOTAGE_CONSTANTS.POWER_REPAIR_SEC);
    } else {
      sab.repairProgress = 0;
    }

    if (sab.repairProgress >= 1 || sab.remainingSec <= 0) {
      resolveSabotage(room, '⚡ Facility power restored!');
    }
    return;
  }

  if (sab.kind === 'meltdown') {
    const nodeA = room.arena.sabotageNodes.find(n => n.kind === 'meltdown_a');
    const nodeB = room.arena.sabotageNodes.find(n => n.kind === 'meltdown_b');
    let hasA = false;
    let hasB = false;

    for (const p of room.players.values()) {
      if (!p.alive || p.inShaftId || !p.repairActive) continue;
      if (nodeA && Math.hypot(p.x - nodeA.x, p.y - nodeA.y) <= SABOTAGE_CONSTANTS.REPAIR_RADIUS) {
        hasA = true;
      }
      if (nodeB && Math.hypot(p.x - nodeB.x, p.y - nodeB.y) <= SABOTAGE_CONSTANTS.REPAIR_RADIUS) {
        hasB = true;
      }
    }

    sab.meltdownA = hasA;
    sab.meltdownB = hasB;

    if (hasA && hasB) {
      sab.repairProgress = Math.min(1, sab.repairProgress + dtSec / SABOTAGE_CONSTANTS.MELTDOWN_HOLD_SEC);
      if (sab.repairProgress >= 1) {
        resolveSabotage(room, '✅ Server Meltdown averted!');
      }
    } else {
      sab.repairProgress = 0;
    }
    // If remainingSec <= 0, leave active so WinChecker awards Antagonists victory
    return;
  }

  if (sab.kind === 'lockdown' && sab.remainingSec <= 0) {
    resolveSabotage(room, '🔓 Magnetic door seals released.');
  }
}
