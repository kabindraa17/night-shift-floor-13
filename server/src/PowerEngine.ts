import {
  NIGHT_CONSTANTS,
  POWER_CONSTANTS,
  ROLE_SPECS,
  hasLineOfSight,
  roleCanTakedown,
  type ActionAck,
  type IntelEntry,
  type KillAnimationStyle
} from '@ns13/shared';
import { sweepEvidence } from './EvidenceEngine.js';
import { isSuspended, onPlayerDown } from './NightFeatures.js';
import { cuffPartner } from './PunishmentEngine.js';
import { logEvent, markDead, roomNameAt, statsFor } from './MatchLog.js';
import { cryptoRandomInt } from './rng.js';
import { clearEmote } from './SocialEngine.js';
import type { ManagedRoom, ServerBody, ServerPlayer } from './serverTypes.js';

const TAKEDOWN_KILL_STYLES: readonly KillAnimationStyle[] = [
  'blade_slash',
  'wire_snare',
  'shock_baton',
  'visor_beam'
];

export type OpenPortableCctvFn = (room: ManagedRoom, actor: ServerPlayer) => ActionAck;

export function pushIntel(
  room: ManagedRoom,
  player: ServerPlayer,
  kind: IntelEntry['kind'],
  text: string,
  tone: IntelEntry['tone']
): void {
  const entry: IntelEntry = {
    id: `intel_${++room.nextIntelId}`,
    atSec: Math.round(room.elapsedSec * 10) / 10,
    kind,
    text,
    tone
  };
  player.intel = [entry, ...player.intel].slice(0, 8);
  player.privateDirty = true;
}

export function recordWorldEvent(
  room: ManagedRoom,
  kind: 'takedown' | 'stun' | 'shaft',
  actorId: string,
  x: number,
  y: number
): void {
  room.worldEvents.push({
    id: ++room.nextEventId,
    kind,
    actorId,
    x,
    y,
    atSec: room.elapsedSec
  });
  if (room.worldEvents.length > 80) {
    room.worldEvents.splice(0, room.worldEvents.length - 80);
  }
}

export function initRoleStateForMatch(player: ServerPlayer): void {
  const role = player.role;
  const spec = ROLE_SPECS[role];
  player.faction = spec.faction;
  player.takedownCooldownSec = roleCanTakedown(role) ? POWER_CONSTANTS.INITIAL_COOLDOWN_SEC : 0;
  player.primaryCooldownSec =
    role === 'detective' ||
    role === 'medic' ||
    role === 'security_lead' ||
    role === 'mimic' ||
    role === 'cleaner' ||
    role === 'scapegoat' ||
    role === 'whistleblower'
      ? POWER_CONSTANTS.INITIAL_COOLDOWN_SEC
      : 0;
  player.primaryCharges =
    role === 'medic' || role === 'scapegoat'
      ? 1
      : role === 'cleaner'
        ? POWER_CONSTANTS.SWEEP_CHARGES
        : null;
  player.secondaryCooldownSec = role === 'detective' ? POWER_CONSTANTS.INITIAL_COOLDOWN_SEC : 0;
  player.secondaryCharges = role === 'detective' ? POWER_CONSTANTS.AUDIT_CHARGES : null;
  player.stunShotAvailable = role === 'night_guard';
  player.shieldTargetId = null;
  player.leakTags = [];
  player.disguisedAsBotId = null;
  player.disguisedName = null;
  player.disguiseRemainingSec = 0;
  player.inShaftId = null;
  player.repairActive = false;
  player.activeTask = null;
  player.intel = [];
  player.privateDirty = true;
}

function getRoomNameAt(room: ManagedRoom, x: number, y: number): string {
  const found = room.arena.rooms.find(
    r => x >= r.x && x <= r.x + r.width && y >= r.y && y <= r.y + r.height
  );
  return found ? found.name : room.arena.name;
}

export function downPlayer(
  room: ManagedRoom,
  target: ServerPlayer,
  killerId: string,
  leaveBody = true
): void {
  target.alive = false;
  clearEmote(target);
  markDead(room, target);
  target.activeTask = null;
  target.repairActive = false;
  target.inShaftId = null;
  target.disguisedAsBotId = null;
  target.disguisedName = null;
  target.disguiseRemainingSec = 0;
  if (target.watchingCctv) {
    target.watchingCctv = false;
    target.cctvSource = null;
    target.cctvCameraId = null;
    target.cctvRemainingSec = 0;
  }

  for (const p of room.players.values()) {
    if (p.shieldTargetId === target.id) {
      p.shieldTargetId = null;
      p.privateDirty = true;
    }
  }

  room.stats.takedowns += 1;

  if (leaveBody) {
    room.bodies.push({
      id: `body_${target.id}_${room.tick}`,
      victimId: target.id,
      victimBotId: target.botId,
      victimName: target.name,
      x: Math.round(target.x * 10) / 10,
      y: Math.round(target.y * 10) / 10,
      atSec: room.elapsedSec,
      killerId
    });
  }

  target.privateDirty = true;
  onPlayerDown(room, target, killerId);
}

function findNearestLivingOther(
  room: ManagedRoom,
  actor: ServerPlayer,
  maxRange: number,
  filter?: (candidate: ServerPlayer) => boolean
): ServerPlayer | null {
  let best: ServerPlayer | null = null;
  let bestDist = maxRange;
  for (const other of room.players.values()) {
    if (other.id === actor.id || !other.alive || other.inShaftId) continue;
    if (filter && !filter(other)) continue;
    const d = Math.hypot(other.x - actor.x, other.y - actor.y);
    if (d <= bestDist) {
      bestDist = d;
      best = other;
    }
  }
  return best;
}

function pickLivingTarget(
  room: ManagedRoom,
  actor: ServerPlayer,
  maxRange: number,
  preferredTargetId: string | undefined,
  filter?: (candidate: ServerPlayer) => boolean
): ServerPlayer | null {
  if (preferredTargetId) {
    const preferred = room.players.get(preferredTargetId);
    if (
      preferred &&
      preferred.id !== actor.id &&
      preferred.alive &&
      !preferred.inShaftId &&
      (!filter || filter(preferred)) &&
      Math.hypot(preferred.x - actor.x, preferred.y - actor.y) <= maxRange
    ) {
      return preferred;
    }
  }
  return findNearestLivingOther(room, actor, maxRange, filter);
}

function checkBaseActionGuard(room: ManagedRoom, actor: ServerPlayer): ActionAck | null {
  if (room.phase !== 'playing') return { ok: false, error: 'Shift is not active.' };
  if (!actor.alive) return { ok: false, error: 'Eliminated players cannot use abilities.' };
  if (isSuspended(room, actor)) return { ok: false, error: 'You are suspended until the next meeting.' };
  if (actor.watchingCctv) return { ok: false, error: 'Close CCTV first.' };
  if (actor.inShaftId) return { ok: false, error: 'Exit the service shaft first.' };
  if (actor.activeTask) {
    actor.activeTask = null;
    actor.privateDirty = true;
  }
  return null;
}

export function useQ(
  room: ManagedRoom,
  actor: ServerPlayer,
  preferredTargetId?: string
): ActionAck {
  const guard = checkBaseActionGuard(room, actor);
  if (guard) return guard;

  if (roleCanTakedown(actor.role)) {
    if (actor.takedownCooldownSec > 0) {
      return { ok: false, error: `Takedown cooling down (${Math.ceil(actor.takedownCooldownSec)}s).` };
    }

    const isAntag = actor.faction === 'antagonist';
    const target = pickLivingTarget(
      room,
      actor,
      POWER_CONSTANTS.TAKEDOWN_RANGE,
      preferredTargetId,
      c => (isAntag ? c.faction !== 'antagonist' : true)
    );

    if (!target) {
      return { ok: false, error: 'No valid target within takedown range.' };
    }

    if (target.spawnProtectionSec > 0) {
      return {
        ok: false,
        error: `Target has spawn protection (${Math.ceil(target.spawnProtectionSec)}s).`
      };
    }

    // Check Medic Badge Shield
    let shieldMedic: ServerPlayer | null = null;
    for (const p of room.players.values()) {
      if (p.role === 'medic' && p.shieldTargetId === target.id) {
        shieldMedic = p;
        break;
      }
    }

    if (shieldMedic) {
      shieldMedic.shieldTargetId = null;
      shieldMedic.privateDirty = true;
      actor.takedownCooldownSec = room.settings.takedownCooldownSec * POWER_CONSTANTS.SHIELD_CLANG_CD_FACTOR;
      actor.privateDirty = true;

      pushIntel(
        room,
        shieldMedic,
        'shield_alert',
        `Badge Shield deflected an attack on ${target.name}!`,
        'good'
      );

      room.outbox.fx.push({
        playerIds: [actor.id, target.id, shieldMedic.id],
        fx: { kind: 'clang', x: target.x, y: target.y }
      });
      return { ok: true };
    }

    const fromX = actor.x;
    const fromY = actor.y;
    const attackerDisplayBotId = actor.disguisedAsBotId ?? actor.botId;
    const attackerDisplayName = actor.disguisedName ?? actor.name;

    // Dramatic Among Us–style lunge: killer snaps onto the victim's position facing the strike
    actor.aimAngle = Math.atan2(target.y - fromY, target.x - fromX);
    actor.x = target.x;
    actor.y = target.y;
    actor.vx = 0;
    actor.vy = 0;

    const where = roomNameAt(room, target.x, target.y);
    statsFor(room, actor.id).takedowns += 1;
    logEvent(
      room,
      'takedown',
      `${actor.name}${actor.disguisedName ? ` (disguised as ${actor.disguisedName})` : ''} took down ${target.name}${where ? ` in ${where}` : ''}.`,
      { actorId: actor.id, targetId: target.id, roomName: where }
    );
    downPlayer(room, target, actor.id);
    actor.takedownCooldownSec = room.settings.takedownCooldownSec;
    actor.privateDirty = true;

    const killStyle = TAKEDOWN_KILL_STYLES[cryptoRandomInt(TAKEDOWN_KILL_STYLES.length)];

    room.outbox.fx.push({
      playerIds: [actor.id, target.id],
      fx: {
        kind: 'takedown',
        fromX,
        fromY,
        x: target.x,
        y: target.y,
        attackerId: actor.id,
        victimId: target.id,
        victimName: target.name,
        victimBotId: target.botId,
        attackerName: attackerDisplayName,
        attackerBotId: attackerDisplayBotId,
        cause: 'takedown',
        killStyle
      }
    });
    recordWorldEvent(room, 'takedown', actor.id, target.x, target.y);
    return { ok: true };
  }

  if (actor.role === 'night_guard') {
    if (!actor.stunShotAvailable) {
      return { ok: false, error: 'Stun Shot already expended.' };
    }
    const target = pickLivingTarget(room, actor, POWER_CONSTANTS.STUN_RANGE, preferredTargetId);
    if (!target) {
      return { ok: false, error: 'No living target within stun range.' };
    }

    if (target.spawnProtectionSec > 0) {
      return {
        ok: false,
        error: `Target has spawn protection (${Math.ceil(target.spawnProtectionSec)}s).`
      };
    }

    actor.stunShotAvailable = false;
    actor.privateDirty = true;

    const fromX = actor.x;
    const fromY = actor.y;
    const isThreat = target.faction === 'antagonist' || target.role === 'rogue_agent';
    const fxPos = isThreat ? { x: target.x, y: target.y } : { x: actor.x, y: actor.y };

    logEvent(
      room,
      isThreat ? 'stun' : 'misfire',
      isThreat
        ? `${actor.name} stunned ${target.name}, a real threat.`
        : `${actor.name} fired at innocent ${target.name} and shorted out.`,
      { actorId: actor.id, targetId: target.id, roomName: roomNameAt(room, fxPos.x, fxPos.y) }
    );

    if (isThreat) {
      downPlayer(room, target, actor.id);
      pushIntel(room, actor, 'stun', `Stun Shot neutralized threat: ${target.name}.`, 'good');
    } else {
      downPlayer(room, actor, actor.id);
      pushIntel(
        room,
        actor,
        'stun',
        `Stun Shot misfired on innocent ${target.name}—suit shorted out!`,
        'bad'
      );
    }

    const nearbyIds: string[] = [];
    for (const p of room.players.values()) {
      if (Math.hypot(p.x - fxPos.x, p.y - fxPos.y) <= 500) {
        nearbyIds.push(p.id);
      }
    }
    const victimPlayer = isThreat ? target : actor;
    room.outbox.fx.push({
      playerIds: nearbyIds,
      fx: {
        kind: 'stun',
        fromX,
        fromY,
        x: fxPos.x,
        y: fxPos.y,
        attackerId: actor.id,
        victimId: victimPlayer.id,
        victimName: victimPlayer.name,
        victimBotId: victimPlayer.botId,
        attackerName: actor.name,
        attackerBotId: actor.botId,
        cause: isThreat ? 'stun' : 'misfire',
        killStyle: 'shock_baton'
      }
    });
    recordWorldEvent(room, 'stun', actor.id, fxPos.x, fxPos.y);
    return { ok: true };
  }

  return { ok: false, error: 'No Q ability.' };
}

export function usePrimary(
  room: ManagedRoom,
  actor: ServerPlayer,
  openPortableCctv?: OpenPortableCctvFn,
  preferredTargetId?: string
): ActionAck {
  const guard = checkBaseActionGuard(room, actor);
  if (guard) return guard;

  switch (actor.role) {
    case 'detective': {
      if (actor.primaryCooldownSec > 0) {
        return { ok: false, error: `Forensics cooling down (${Math.ceil(actor.primaryCooldownSec)}s).` };
      }
      let bestBody: ServerBody | null = null;
      let bestDist: number = POWER_CONSTANTS.FORENSICS_RANGE;
      for (const b of room.bodies) {
        const d = Math.hypot(b.x - actor.x, b.y - actor.y);
        if (d <= bestDist) {
          bestDist = d;
          bestBody = b;
        }
      }
      if (!bestBody) {
        return { ok: false, error: 'Move closer to a downed Shift-Bot to run Forensics.' };
      }

      actor.primaryCooldownSec = POWER_CONSTANTS.FORENSICS_COOLDOWN_SEC;
      const agoSec = Math.max(0, Math.round(room.elapsedSec - bestBody.atSec));

      let closestShaftDelta: number | null = null;
      for (const entry of room.shaftLog) {
        const sd = Math.hypot(entry.x - bestBody.x, entry.y - bestBody.y);
        const dt = entry.atSec - bestBody.atSec;
        if (sd <= 450 && Math.abs(dt) <= 20) {
          if (closestShaftDelta === null || Math.abs(dt) < Math.abs(closestShaftDelta)) {
            closestShaftDelta = dt;
          }
        }
      }

      const shaftNote =
        closestShaftDelta !== null
          ? `shaft used nearby ~${Math.round(Math.abs(closestShaftDelta))}s ${closestShaftDelta < 0 ? 'before' : 'after'}`
          : 'no shaft activity nearby';
      const traceNote =
        bestBody.killerId === NIGHT_CONSTANTS.MANAGER_KILLER_ID ? ' · no Shift-Bot traces on the body' : '';

      pushIntel(
        room,
        actor,
        'forensics',
        `${bestBody.victimName}: Downed ${agoSec}s ago · ${shaftNote}${traceNote}.`,
        'info'
      );
      return { ok: true };
    }

    case 'medic': {
      if ((actor.primaryCharges ?? 0) <= 0) {
        return { ok: false, error: 'Badge Shield already deployed this shift.' };
      }
      const target = pickLivingTarget(room, actor, POWER_CONSTANTS.SHIELD_RANGE, preferredTargetId);
      if (!target) {
        return { ok: false, error: 'No living Shift-Bot within shield range.' };
      }
      actor.primaryCharges = 0;
      actor.shieldTargetId = target.id;
      actor.privateDirty = true;
      pushIntel(room, actor, 'shield_alert', `Badge Shield secretly placed on ${target.name}.`, 'good');
      return { ok: true };
    }

    case 'security_lead': {
      if (!openPortableCctv) {
        return { ok: false, error: 'Portable CCTV handler unavailable.' };
      }
      return openPortableCctv(room, actor);
    }

    case 'mimic': {
      if (cuffPartner(room, actor.id)) {
        return { ok: false, error: 'A disguise is pointless while handcuffed.' };
      }
      if (actor.disguiseRemainingSec > 0) {
        return { ok: false, error: 'Badge Mimic disguise is already active.' };
      }
      if (actor.primaryCooldownSec > 0) {
        return { ok: false, error: `Badge Mimic cooling down (${Math.ceil(actor.primaryCooldownSec)}s).` };
      }
      const target = pickLivingTarget(room, actor, POWER_CONSTANTS.MIMIC_RANGE, preferredTargetId);
      if (!target) {
        return { ok: false, error: 'No living Shift-Bot within mimic range.' };
      }
      // A bubble that carried over the change of face would give the mimic away.
      clearEmote(actor);
      actor.disguisedAsBotId = target.botId;
      actor.disguisedName = target.name;
      actor.disguiseRemainingSec = POWER_CONSTANTS.MIMIC_DURATION_SEC;
      actor.primaryCooldownSec = POWER_CONSTANTS.MIMIC_COOLDOWN_SEC;
      actor.privateDirty = true;
      return { ok: true };
    }

    case 'cleaner': {
      if ((actor.primaryCharges ?? 0) <= 0) {
        return { ok: false, error: 'No Sweep Scene charges remaining.' };
      }
      if (actor.primaryCooldownSec > 0) {
        return { ok: false, error: `Sweep Scene cooling down (${Math.ceil(actor.primaryCooldownSec)}s).` };
      }
      let bestIdx = -1;
      let bestDist: number = POWER_CONSTANTS.SWEEP_RANGE;
      for (let i = 0; i < room.bodies.length; i++) {
        const b = room.bodies[i];
        const d = Math.hypot(b.x - actor.x, b.y - actor.y);
        if (d <= bestDist) {
          bestDist = d;
          bestIdx = i;
        }
      }
      if (bestIdx < 0) {
        return { ok: false, error: 'No downed Shift-Bot within sweep range.' };
      }

      const [removed] = room.bodies.splice(bestIdx, 1);
      room.footprints = room.footprints.filter(
        fp => Math.hypot(fp.x - removed.x, fp.y - removed.y) > POWER_CONSTANTS.SWEEP_FOOTPRINT_RADIUS
      );
      sweepEvidence(room, removed, POWER_CONSTANTS.SWEEP_FOOTPRINT_RADIUS);
      actor.primaryCharges = Math.max(0, (actor.primaryCharges ?? 1) - 1);
      actor.primaryCooldownSec = POWER_CONSTANTS.SWEEP_COOLDOWN_SEC;
      actor.privateDirty = true;

      room.outbox.fx.push({
        playerIds: [actor.id],
        fx: { kind: 'sweep', x: removed.x, y: removed.y }
      });
      return { ok: true };
    }

    case 'scapegoat': {
      if ((actor.primaryCharges ?? 0) <= 0) {
        return { ok: false, error: 'Fake Alert Beep already used this shift.' };
      }
      actor.primaryCharges = 0;
      actor.privateDirty = true;
      const roomName = getRoomNameAt(room, actor.x, actor.y);
      room.outbox.notices.push({
        kind: 'warn',
        message: `⚠ Motion alarm triggered in ${roomName}!`
      });
      room.outbox.fx.push({
        playerIds: 'all',
        fx: { kind: 'alert_beep', x: actor.x, y: actor.y }
      });
      return { ok: true };
    }

    case 'whistleblower': {
      if (actor.primaryCooldownSec > 0) {
        return { ok: false, error: `Leak Tag cooling down (${Math.ceil(actor.primaryCooldownSec)}s).` };
      }
      const target = pickLivingTarget(
        room,
        actor,
        POWER_CONSTANTS.LEAK_RANGE,
        preferredTargetId,
        c => !actor.leakTags.includes(c.id)
      );
      if (!target) {
        return { ok: false, error: 'No untagged living Shift-Bot in range.' };
      }

      actor.leakTags.push(target.id);
      actor.primaryCooldownSec = POWER_CONSTANTS.LEAK_COOLDOWN_SEC;
      actor.privateDirty = true;

      pushIntel(
        room,
        actor,
        'leak',
        `Leak Tag planted on ${target.name} (${actor.leakTags.length}/${room.leakTagTarget}).`,
        'good'
      );

      room.pendingFx.push({
        atSec: room.elapsedSec + POWER_CONSTANTS.LEAK_GLITCH_DELAY_SEC,
        playerId: target.id,
        fx: { kind: 'glitch', x: target.x, y: target.y }
      });
      return { ok: true };
    }

    default:
      return { ok: false, error: 'No F ability.' };
  }
}

export function useSecondary(
  room: ManagedRoom,
  actor: ServerPlayer,
  preferredTargetId?: string
): ActionAck {
  const guard = checkBaseActionGuard(room, actor);
  if (guard) return guard;

  if (actor.role !== 'detective') {
    return { ok: false, error: 'No G ability.' };
  }
  if ((actor.secondaryCharges ?? 0) <= 0) {
    return { ok: false, error: 'No Audit charges remaining.' };
  }
  if (actor.secondaryCooldownSec > 0) {
    return { ok: false, error: `Audit cooling down (${Math.ceil(actor.secondaryCooldownSec)}s).` };
  }

  const target = pickLivingTarget(room, actor, POWER_CONSTANTS.AUDIT_RANGE, preferredTargetId);
  if (!target) {
    return { ok: false, error: 'No living Shift-Bot within Audit range.' };
  }

  actor.secondaryCharges = Math.max(0, (actor.secondaryCharges ?? 1) - 1);
  actor.secondaryCooldownSec = POWER_CONSTANTS.AUDIT_COOLDOWN_SEC;
  actor.privateDirty = true;

  const flagged = ROLE_SPECS[target.role].scansFlagged;
  actor.lastAudit = { targetId: target.id, flagged };
  const labelName = target.disguisedName ?? target.name;
  pushIntel(
    room,
    actor,
    'audit',
    `${labelName}: ${flagged ? 'FLAGGED' : 'CLEAN'}`,
    flagged ? 'bad' : 'good'
  );
  return { ok: true };
}

function collectShaftWitnessIds(room: ManagedRoom, actorId: string, sx: number, sy: number): string[] {
  const ids = new Set<string>([actorId]);
  const walls = room.arena.walls;
  for (const p of room.players.values()) {
    if (!p.alive) {
      ids.add(p.id);
      continue;
    }
    if (Math.hypot(p.x - sx, p.y - sy) <= 480 && hasLineOfSight(p.x, p.y, sx, sy, walls)) {
      ids.add(p.id);
      continue;
    }
    if (p.watchingCctv && p.cctvCameraId && !room.powerOutage) {
      const cam = room.arena.cctvCameras.find(c => c.id === p.cctvCameraId);
      if (cam && Math.hypot(cam.x - sx, cam.y - sy) <= cam.viewRadius + 80 && hasLineOfSight(cam.x, cam.y, sx, sy, walls)) {
        ids.add(p.id);
      }
    }
  }
  return [...ids];
}

export function toggleShaft(room: ManagedRoom, actor: ServerPlayer): ActionAck {
  if (room.phase !== 'playing') return { ok: false, error: 'Shift is not active.' };
  if (!actor.alive) return { ok: false, error: 'Eliminated players cannot use shafts.' };
  if (actor.watchingCctv) return { ok: false, error: 'Close CCTV first.' };

  const visibleBotId = actor.disguisedAsBotId ?? actor.botId;

  if (actor.inShaftId) {
    const shaft = room.arena.shafts.find(s => s.id === actor.inShaftId);
    if (shaft) {
      actor.x = shaft.x;
      actor.y = shaft.y;
      room.shaftLog.push({ shaftId: shaft.id, x: shaft.x, y: shaft.y, atSec: room.elapsedSec });
      room.outbox.fx.push({
        playerIds: collectShaftWitnessIds(room, actor.id, shaft.x, shaft.y),
        fx: {
          kind: 'vent_exit',
          shaftId: shaft.id,
          botId: visibleBotId,
          x: shaft.x,
          y: shaft.y
        }
      });
    }
    actor.inShaftId = null;
    actor.privateDirty = true;
    return { ok: true };
  }

  if (!ROLE_SPECS[actor.role].canUseShafts) {
    return { ok: false, error: 'Your role cannot access Service Shafts.' };
  }
  if (isSuspended(room, actor)) return { ok: false, error: 'You are suspended until the next meeting.' };
  if (cuffPartner(room, actor.id)) return { ok: false, error: 'You cannot enter a shaft while handcuffed.' };

  let nearest = null;
  let bestDist: number = POWER_CONSTANTS.SHAFT_RANGE;
  for (const s of room.arena.shafts) {
    const d = Math.hypot(s.x - actor.x, s.y - actor.y);
    if (d <= bestDist) {
      bestDist = d;
      nearest = s;
    }
  }
  if (!nearest) {
    return { ok: false, error: 'Move closer to a Service Shaft grille.' };
  }

  actor.activeTask = null;
  actor.repairActive = false;
  actor.moveX = 0;
  actor.moveY = 0;
  actor.x = nearest.x;
  actor.y = nearest.y;
  actor.inShaftId = nearest.id;
  clearEmote(actor);
  actor.privateDirty = true;

  room.shaftLog.push({ shaftId: nearest.id, x: nearest.x, y: nearest.y, atSec: room.elapsedSec });
  recordWorldEvent(room, 'shaft', actor.id, nearest.x, nearest.y);
  room.outbox.fx.push({
    playerIds: collectShaftWitnessIds(room, actor.id, nearest.x, nearest.y),
    fx: {
      kind: 'vent_enter',
      shaftId: nearest.id,
      botId: visibleBotId,
      x: nearest.x,
      y: nearest.y
    }
  });
  return { ok: true };
}

export function moveShaft(room: ManagedRoom, actor: ServerPlayer, toShaftId: string): ActionAck {
  if (room.phase !== 'playing') return { ok: false, error: 'Shift is not active.' };
  if (!actor.alive || !actor.inShaftId) {
    return { ok: false, error: 'You are not inside a Service Shaft.' };
  }

  const current = room.arena.shafts.find(s => s.id === actor.inShaftId);
  if (!current || !current.linksTo.includes(toShaftId)) {
    return { ok: false, error: 'Target shaft is not linked to your current grille.' };
  }

  const dest = room.arena.shafts.find(s => s.id === toShaftId);
  if (!dest) {
    return { ok: false, error: 'Unknown destination shaft.' };
  }

  actor.inShaftId = dest.id;
  actor.x = dest.x;
  actor.y = dest.y;
  actor.privateDirty = true;
  room.outbox.fx.push({
    playerIds: [actor.id],
    fx: {
      kind: 'vent_move',
      shaftId: dest.id,
      x: dest.x,
      y: dest.y
    }
  });
  return { ok: true };
}
