import {
  NIGHT_CONSTANTS,
  PLAYER_SPEED,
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

/** The other end of the local player's handcuffs. */
interface CuffPartner {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Working at a console, so they hold still. */
  busy: boolean;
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
  private cuffPartner: CuffPartner | null = null;

  reset(): void {
    this.buffer.length = 0;
    this.localPredicted = null;
    this.latestSnapshot = null;
    this.cuffPartner = null;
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
    this.trackCuffPartner(snapshot, authLocal);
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

  /** When this player is cuffed, the server always sends their own end of the chain as `a`. */
  private trackCuffPartner(snapshot: RoomSnapshot, local: PlayerPublicState | undefined): void {
    const link = snapshot.night.punishment.cuffLink;
    if (!link || !local?.alive || Math.hypot(link.a.x - local.x, link.a.y - local.y) > 1) {
      this.cuffPartner = null;
      return;
    }
    const seen = snapshot.players.find(
      p => p.id !== local.id && Math.hypot(p.x - link.b.x, p.y - link.b.y) <= 1
    );
    const prev = this.cuffPartner;
    const jumped = !prev || Math.hypot(link.b.x - prev.x, link.b.y - prev.y) > 110;
    this.cuffPartner = {
      x: jumped ? link.b.x : prev.x + (link.b.x - prev.x) * 0.25,
      y: jumped ? link.b.y : prev.y + (link.b.y - prev.y) * 0.25,
      vx: seen?.vx ?? 0,
      vy: seen?.vy ?? 0,
      busy: Boolean(seen && (seen.workingTask || seen.watchingCctv))
    };
  }

  /** Mirrors the server's tether, so walking against the chain does not rubber-band. */
  private predictCuffs(dtSec: number, arena: ArenaBlueprint, walls: readonly WallSegment[]): void {
    const local = this.localPredicted;
    const partner = this.cuffPartner;
    if (!local || !partner) return;
    const step = (from: { x: number; y: number }, dx: number, dy: number, dt: number, speed: number) =>
      stepCircleMovement(from.x, from.y, dx, dy, dt, walls, arena.width, arena.height, speed, undefined, arena.props);

    if (!partner.busy) {
      const walked = step(partner, partner.vx / PLAYER_SPEED, partner.vy / PLAYER_SPEED, dtSec, PLAYER_SPEED);
      partner.x = walked.x;
      partner.y = walked.y;
    }
    const excess = () => Math.hypot(partner.x - local.x, partner.y - local.y) - NIGHT_CONSTANTS.CUFF_LENGTH;
    const pull = (who: { x: number; y: number }, to: { x: number; y: number }, dist: number) => {
      const d = Math.hypot(to.x - who.x, to.y - who.y);
      if (dist <= 0 || d < 1e-3) return;
      const next = step(who, (to.x - who.x) / d, (to.y - who.y) / d, 1, Math.min(dist, d));
      who.x = next.x;
      who.y = next.y;
    };
    const over = Math.min(excess(), 60);
    if (over <= 0) return;
    if (!partner.busy) pull(partner, local, over / 2);
    pull(local, partner, partner.busy ? over : over / 2);
    pull(local, partner, Math.min(excess(), 60));
  }

  predictLocal(
    moveX: number,
    moveY: number,
    aimAngle: number,
    dtSec: number,
    arena: ArenaBlueprint,
    extraWalls?: readonly WallSegment[],
    noClip = false,
    speed: number = PLAYER_SPEED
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
      speed,
      undefined,
      noClip ? undefined : arena.props
    );
    this.localPredicted.x = next.x;
    this.localPredicted.y = next.y;
    this.localPredicted.vx = next.vx;
    this.localPredicted.vy = next.vy;
    this.localPredicted.aimAngle = aimAngle;
    if (!noClip) this.predictCuffs(dtSec, arena, walls);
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
