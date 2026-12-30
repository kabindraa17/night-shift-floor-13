import {
  CCTV_CONSTANTS,
  MEETING_CONSTANTS,
  NIGHT_CONSTANTS,
  OFFER_RULES,
  POWER_CONSTANTS,
  SABOTAGE_CONSTANTS,
  segmentClearance,
  type ArenaBlueprint,
  type CctvPrivateState,
  type EvidencePickupView,
  type PlayerPrivateState,
  type SabotageState,
  type Vec2
} from '@ns13/shared';
import { keyFor } from '../settings/settings';
import type { RenderedPlayer } from './Interpolator';

export type InteractionKind = 'cctv_close' | 'repair' | 'task' | 'emergency' | 'cctv_desk' | 'evidence' | 'help' | 'phone';

export interface InteractionTarget {
  kind: InteractionKind;
  nodeId?: string;
  x: number;
  y: number;
  label: string;
  cooling?: boolean;
}

/** Nearest evidence a player at `from` can grab, never through a wall or window. */
export function evidenceInReach(
  from: Vec2,
  arena: ArenaBlueprint,
  evidence: readonly EvidencePickupView[]
): EvidencePickupView | null {
  let best: EvidencePickupView | null = null;
  let bestDist: number = NIGHT_CONSTANTS.EVIDENCE_PICKUP_RADIUS;
  for (const item of evidence) {
    const d = Math.hypot(item.x - from.x, item.y - from.y);
    if (d <= bestDist && segmentClearance(from.x, from.y, item.x, item.y, arena.walls) > 0) {
      bestDist = d;
      best = item;
    }
  }
  return best;
}

/**
 * Priority order for the interact key & canvas prompt pill:
 * - Ghosts (!local.alive): ONLY next assigned Task step (<=70px)
 * - Living: Close CCTV > Ringing phone > Repair active Sabotage (<=75px) > Evidence > Help with a job > Next Task (<=70px)
 *           > Emergency Bell (<=90px, no active sabotage) > Security CCTV Desk (<=95px)
 */
export function computeInteraction(
  local: RenderedPlayer | undefined,
  arena: ArenaBlueprint,
  priv: PlayerPrivateState | null,
  sabotage: SabotageState,
  cctvState: CctvPrivateState,
  evidence: readonly EvidencePickupView[] = []
): InteractionTarget | null {
  if (!local) return null;
  const use = keyFor('interact');

  // Ghosts can ONLY finish remaining tasks
  if (!local.alive) {
    if (priv && !priv.activeTaskNodeId) {
      let bestTask: { nodeId: string; x: number; y: number; label: string; dist: number } | null = null;
      for (const t of priv.tasks) {
        if (t.completed || !t.nextNodeId) continue;
        const node = arena.taskNodes.find(n => n.id === t.nextNodeId);
        if (!node) continue;
        const d = Math.hypot(local.x - node.x, local.y - node.y);
        if (d <= POWER_CONSTANTS.TASK_INTERACT_RADIUS && (!bestTask || d < bestTask.dist)) {
          bestTask = {
            nodeId: node.id,
            x: node.x,
            y: node.y,
            label: `[${use}] ${node.label.toUpperCase()}`,
            dist: d
          };
        }
      }
      if (bestTask) {
        return {
          kind: 'task',
          nodeId: bestTask.nodeId,
          x: bestTask.x,
          y: bestTask.y,
          label: bestTask.label
        };
      }
    }
    return null;
  }

  if (cctvState.active) {
    return {
      kind: 'cctv_close',
      x: local.x,
      y: local.y,
      label: `[${use}] CLOSE CCTV`
    };
  }

  if (priv?.inShaftId) return null;

  const theOffer = priv?.night.offer;
  if (theOffer?.call) return null;
  const phone = theOffer?.phones.find(
    p => p.state === 'ringing' && Math.hypot(local.x - p.x, local.y - p.y) <= OFFER_RULES.PHONE_RADIUS
  );
  if (phone) return { kind: 'phone', x: phone.x, y: phone.y, label: `[${use}] ANSWER THE PHONE` };

  // 2. Active sabotage repair node
  if (sabotage.kind === 'power' || sabotage.kind === 'meltdown') {
    for (const node of arena.sabotageNodes) {
      const relevant =
        (sabotage.kind === 'power' && node.kind === 'power') ||
        (sabotage.kind === 'meltdown' && (node.kind === 'meltdown_a' || node.kind === 'meltdown_b'));
      if (!relevant) continue;
      const d = Math.hypot(local.x - node.x, local.y - node.y);
      if (d <= SABOTAGE_CONSTANTS.REPAIR_RADIUS) {
        return {
          kind: 'repair',
          nodeId: node.id,
          x: node.x,
          y: node.y,
          label: `HOLD [${use}] ${node.label.toUpperCase()}`
        };
      }
    }
  }

  if (priv && priv.night.carried.length < NIGHT_CONSTANTS.EVIDENCE_CARRY_MAX) {
    const item = evidenceInReach(local, arena, evidence);
    if (item) {
      return { kind: 'evidence', nodeId: item.id, x: item.x, y: item.y, label: `[${use}] TAKE EVIDENCE` };
    }
  }

  const offer = priv?.night.pairOffer;
  if (offer) {
    return { kind: 'help', x: offer.x, y: offer.y, label: `[${use}] HELP ${offer.ownerName.toUpperCase()}` };
  }
  // Pressing the key again would drop the job to start another
  if (priv?.night.pairJob) return null;

  // 3. Next task node
  if (priv && !priv.activeTaskNodeId) {
    let bestTask: { nodeId: string; x: number; y: number; label: string; dist: number } | null = null;
    for (const t of priv.tasks) {
      if (t.completed || !t.nextNodeId) continue;
      const node = arena.taskNodes.find(n => n.id === t.nextNodeId);
      if (!node) continue;
      const d = Math.hypot(local.x - node.x, local.y - node.y);
      if (d <= POWER_CONSTANTS.TASK_INTERACT_RADIUS && (!bestTask || d < bestTask.dist)) {
        bestTask = {
          nodeId: node.id,
          x: node.x,
          y: node.y,
          label: `[${use}] ${node.label.toUpperCase()}`,
          dist: d
        };
      }
    }
    if (bestTask) {
      return {
        kind: 'task',
        nodeId: bestTask.nodeId,
        x: bestTask.x,
        y: bestTask.y,
        label: bestTask.label
      };
    }
  }

  // 4. Emergency Meeting Bell (living, within 90px, no active sabotage)
  if (arena.bellPos && sabotage.kind === null && !theOffer) {
    const dist = Math.hypot(local.x - arena.bellPos.x, local.y - arena.bellPos.y);
    if (dist <= MEETING_CONSTANTS.EMERGENCY_RANGE) {
      return {
        kind: 'emergency',
        x: arena.bellPos.x,
        y: arena.bellPos.y,
        label: `[${use}] EMERGENCY MEETING`
      };
    }
  }

  // 5. Security CCTV Desk
  if (arena.cctvDeskPos) {
    const dist = Math.hypot(local.x - arena.cctvDeskPos.x, local.y - arena.cctvDeskPos.y);
    if (dist <= CCTV_CONSTANTS.DESK_INTERACT_RADIUS) {
      const cooling = cctvState.deskCooldownSec > 0;
      return {
        kind: 'cctv_desk',
        x: arena.cctvDeskPos.x,
        y: arena.cctvDeskPos.y,
        label: cooling
          ? `CCTV COOLDOWN (${Math.ceil(cctvState.deskCooldownSec)}s)`
          : `[${use}] SECURITY CCTV (10s)`,
        cooling
      };
    }
  }

  return null;
}
