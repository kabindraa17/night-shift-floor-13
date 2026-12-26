import { hasLineOfSight, visionShape, type Vec2, type WallSegment } from '@ns13/shared';
import type { ManagedRoom, ServerPlayer } from './serverTypes.js';

/** Covers movement between the server's view of the world and what the client is drawing. */
const REACH_MARGIN = 70;
const LEAD_SEC = 0.2;
const BODY_HALF_WIDTH = 18;

/**
 * Whether `viewer` might be able to see something at `at`. The client draws the exact flashlight
 * shape, so this is deliberately a little generous and ignores which way the viewer is aiming:
 * turning is instant on the client and must not make people pop in late.
 */
export function couldSee(
  room: ManagedRoom,
  viewer: ServerPlayer,
  at: { x: number; y: number; vx?: number; vy?: number },
  walls: readonly WallSegment[]
): boolean {
  if (!viewer.alive) return true;

  const cam = viewer.watchingCctv
    ? room.arena.cctvCameras.find(c => c.id === viewer.cctvCameraId)
    : undefined;
  if (cam && room.powerOutage) return false;

  const { ring, cone } = visionShape({
    visionStyle: room.settings.visionStyle,
    powerOutage: room.powerOutage,
    nightVision: viewer.faction === 'antagonist' || viewer.role === 'rogue_agent',
    lightOff: viewer.lightOff,
    cctvRadius: cam?.viewRadius
  });
  const from: Vec2 = cam ?? viewer;
  const dx = at.x - from.x;
  const dy = at.y - from.y;
  const dist = Math.hypot(dx, dy);
  if (dist > Math.max(ring, cone) + REACH_MARGIN) return false;
  if (dist < 1) return true;

  const origins: Vec2[] = [from];
  if (!cam && (viewer.vx !== 0 || viewer.vy !== 0)) {
    const ahead = { x: viewer.x + viewer.vx * LEAD_SEC, y: viewer.y + viewer.vy * LEAD_SEC };
    if (hasLineOfSight(viewer.x, viewer.y, ahead.x, ahead.y, walls)) origins.push(ahead);
  }
  const sideX = (-dy / dist) * BODY_HALF_WIDTH;
  const sideY = (dx / dist) * BODY_HALF_WIDTH;
  const points: Vec2[] = [
    { x: at.x, y: at.y },
    { x: at.x + sideX, y: at.y + sideY },
    { x: at.x - sideX, y: at.y - sideY }
  ];
  if (at.vx || at.vy) {
    points.push({ x: at.x + (at.vx ?? 0) * LEAD_SEC, y: at.y + (at.vy ?? 0) * LEAD_SEC });
  }
  return origins.some(o => points.some(p => hasLineOfSight(o.x, o.y, p.x, p.y, walls)));
}

/** Who `p` passes for: a disguised Mimic looks like the player it copied. */
export function apparentPlayer(room: ManagedRoom, p: ServerPlayer): ServerPlayer {
  if (!p.disguisedAsBotId) return p;
  for (const other of room.players.values()) {
    if (other.botId === p.disguisedAsBotId) return other;
  }
  return p;
}

/**
 * Picks the id each visible player is sent under, so that ids never say more than looks do.
 * When a Mimic and the player it copied are both in view, whoever this viewer saw first keeps the
 * id and the other gets a stand-in. Remembers the mapping so actions can name a target by it.
 */
export function assignPublicIds(
  room: ManagedRoom,
  viewer: ServerPlayer,
  visible: readonly ServerPlayer[],
  seesThrough: (p: ServerPlayer) => boolean
): Map<ServerPlayer, string> {
  const groups = new Map<string, ServerPlayer[]>();
  for (const p of visible) {
    const id = seesThrough(p) ? p.id : apparentPlayer(room, p).id;
    const group = groups.get(id);
    if (group) group.push(p);
    else groups.set(id, [p]);
  }

  const out = new Map<ServerPlayer, string>();
  const holders = new Map<string, string>();
  viewer.seenIds.clear();
  for (const [id, group] of groups) {
    const holder =
      group.find(p => p.id === viewer.id) ??
      group.find(p => p.id === viewer.idHolders.get(id)) ??
      group[Math.floor(Math.random() * group.length)];
    holders.set(id, holder.id);
    let twin = 0;
    for (const p of group) {
      const publicId = p === holder ? id : `${id}~${++twin}`;
      out.set(p, publicId);
      viewer.seenIds.set(publicId, p.id);
    }
  }
  viewer.idHolders = holders;
  return out;
}
