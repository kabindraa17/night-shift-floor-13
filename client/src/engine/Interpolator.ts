import {
  stepCircleMovement,
  type ArenaBlueprint,
  type PlayerPublicState,
  type RoomSnapshot,
  type WallSegment
} from '@ns13/shared';

export const INTERPOLATION_DELAY_MS = 100;

interface BufferedSnapshot {
  receivedAt: number;
  playersById: Map<string, PlayerPublicState>;
}

export interface RenderedPlayer extends PlayerPublicState {
  isLocal: boolean;
}

function lerpAngle(a: number, b: number, t: number): number {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

/**
 * Smooth 20Hz -> 60fps netcode bridge:
 * - Local player uses immediate client-side prediction against shared wall math,
 *   gently reconciling toward authoritative server coordinates.
 * - Remote players & bots linearly interpolate across a 100ms snapshot buffer.
 */
export class SnapshotInterpolator {
  private readonly buffer: BufferedSnapshot[] = [];
  private localPredicted: { x: number; y: number; vx: number; vy: number; aimAngle: number } | null = null;
  private latestSnapshot: RoomSnapshot | null = null;

  reset(): void {
    this.buffer.length = 0;
    this.localPredicted = null;
    this.latestSnapshot = null;
  }

  getLocalPosition(): { x: number; y: number } | null {
    if (!this.localPredicted) return null;
    return { x: this.localPredicted.x, y: this.localPredicted.y };
  }

  pushSnapshot(snapshot: RoomSnapshot, localPlayerId: string, nowMs: number): void {
    this.latestSnapshot = snapshot;
    const map = new Map<string, PlayerPublicState>();
    for (const p of snapshot.players) {
      map.set(p.id, p);
    }

    this.buffer.push({ receivedAt: nowMs, playersById: map });
    while (this.buffer.length > 24) {
      this.buffer.shift();
    }

    const authLocal = map.get(localPlayerId);
    if (authLocal) {
      if (!this.localPredicted) {
        this.localPredicted = {
          x: authLocal.x,
          y: authLocal.y,
          vx: authLocal.vx,
          vy: authLocal.vy,
          aimAngle: authLocal.aimAngle
        };
      } else {
        const err = Math.hypot(authLocal.x - this.localPredicted.x, authLocal.y - this.localPredicted.y);
        if (err > 110) {
          // Large correction (e.g. match start teleport): snap cleanly
          this.localPredicted.x = authLocal.x;
          this.localPredicted.y = authLocal.y;
        } else if (err > 1.5) {
          // Gentle reconciliation blend
          this.localPredicted.x += (authLocal.x - this.localPredicted.x) * 0.25;
          this.localPredicted.y += (authLocal.y - this.localPredicted.y) * 0.25;
        }
      }
    }
  }

  predictLocal(
    moveX: number,
    moveY: number,
    aimAngle: number,
    dtSec: number,
    arena: ArenaBlueprint,
    extraWalls?: readonly WallSegment[],
    noClip = false
  ): void {
    if (!this.localPredicted) return;
    const walls = noClip
      ? []
      : extraWalls && extraWalls.length > 0
        ? [...arena.walls, ...extraWalls]
        : arena.walls;
    const next = stepCircleMovement(
      this.localPredicted.x,
      this.localPredicted.y,
      moveX,
      moveY,
      dtSec,
      walls,
      arena.width,
      arena.height,
      undefined,
      undefined,
      noClip ? undefined : arena.props
    );
    this.localPredicted.x = next.x;
    this.localPredicted.y = next.y;
    this.localPredicted.vx = next.vx;
    this.localPredicted.vy = next.vy;
    this.localPredicted.aimAngle = aimAngle;
  }

  samplePlayers(localPlayerId: string, nowMs: number): RenderedPlayer[] {
    if (!this.latestSnapshot) return [];

    const renderTime = nowMs - INTERPOLATION_DELAY_MS;
    let older: BufferedSnapshot | null = null;
    let newer: BufferedSnapshot | null = null;

    for (let i = 0; i < this.buffer.length; i++) {
      if (this.buffer[i].receivedAt <= renderTime) {
        older = this.buffer[i];
      } else {
        newer = this.buffer[i];
        break;
      }
    }

    const out: RenderedPlayer[] = [];
    for (const latest of this.latestSnapshot.players) {
      if (latest.id === localPlayerId && this.localPredicted) {
        out.push({
          ...latest,
          x: this.localPredicted.x,
          y: this.localPredicted.y,
          vx: this.localPredicted.vx,
          vy: this.localPredicted.vy,
          aimAngle: this.localPredicted.aimAngle,
          isLocal: true
        });
        continue;
      }

      const pA = older?.playersById.get(latest.id);
      const pB = newer?.playersById.get(latest.id);

      if (pA && pB && older && newer && newer.receivedAt > older.receivedAt) {
        // Snap immediately on large server teleports (e.g. post-meeting scatter) so bots never slide across walls
        if (Math.hypot(pB.x - pA.x, pB.y - pA.y) > 160) {
          out.push({
            ...latest,
            x: pB.x,
            y: pB.y,
            aimAngle: pB.aimAngle,
            isLocal: false
          });
          continue;
        }
        const t = Math.max(0, Math.min(1, (renderTime - older.receivedAt) / (newer.receivedAt - older.receivedAt)));
        out.push({
          ...latest,
          x: pA.x + (pB.x - pA.x) * t,
          y: pA.y + (pB.y - pA.y) * t,
          aimAngle: lerpAngle(pA.aimAngle, pB.aimAngle, t),
          isLocal: false
        });
      } else if (older && newer) {
        // Players come and go as they enter and leave view. Hold a newcomer at the first known spot,
        // so the switch to delayed interpolation never pulls them backwards.
        if (pB) out.push({ ...latest, x: pB.x, y: pB.y, aimAngle: pB.aimAngle, isLocal: false });
      } else {
        out.push({ ...latest, isLocal: false });
      }
    }

    return out;
  }
}
