import {
  CCTV_CONSTANTS,
  MEETING_CONSTANTS,
  POWER_CONSTANTS,
  SABOTAGE_CONSTANTS,
  type ArenaBlueprint,
  type CctvPrivateState,
  type PlayerPrivateState,
  type SabotageState
} from '@ns13/shared';
import { keyFor } from '../settings/settings';
import type { RenderedPlayer } from './Interpolator';

export type InteractionKind = 'cctv_close' | 'repair' | 'task' | 'emergency' | 'cctv_desk';

export interface InteractionTarget {
  kind: InteractionKind;
  nodeId?: string;
  x: number;
  y: number;
  label: string;
  cooling?: boolean;
}

/**
 * Priority order for the interact key & canvas prompt pill:
 * - Ghosts (!local.alive): ONLY next assigned Task step (<=70px)
 * - Living: Close CCTV > Repair active Sabotage (<=75px) > Next Task (<=70px)
 *           > Emergency Bell (<=90px, no active sabotage) > Security CCTV Desk (<=95px)
 */
export function computeInteraction(
  local: RenderedPlayer | undefined,
  arena: ArenaBlueprint,
  priv: PlayerPrivateState | null,
  sabotage: SabotageState,
  cctvState: CctvPrivateState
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
  if (arena.bellPos && sabotage.kind === null) {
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
