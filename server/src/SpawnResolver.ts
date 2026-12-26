import {
  PLAYER_RADIUS,
  POWER_CONSTANTS,
  resolveCirclePropCollisions,
  resolveCircleWallCollisions,
  roleCanTakedown,
  type ArenaBlueprint,
  type RoomZone,
  type Vec2
} from '@ns13/shared';
import { isReachable } from './botNav.js';
import { cryptoRandomInt } from './rng.js';
import type { ManagedRoom, ServerPlayer } from './serverTypes.js';

function shuffleCopy<T>(items: readonly T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = cryptoRandomInt(i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

export function findRoomIdAt(arena: ArenaBlueprint, x: number, y: number): string | null {
  const found = arena.rooms.find(
    r => x >= r.x && x <= r.x + r.width && y >= r.y && y <= r.y + r.height
  );
  return found ? found.id : null;
}

function isSafeSpawnPoint(
  arena: ArenaBlueprint,
  room: RoomZone,
  x: number,
  y: number,
  consoleClearance: number
): boolean {
  const margin = PLAYER_RADIUS + 18;
  if (
    x < room.x + margin ||
    x > room.x + room.width - margin ||
    y < room.y + margin ||
    y > room.y + room.height - margin
  ) {
    return false;
  }

  // Must not overlap any SOLID/GLASS wall or solid furniture prop
  const afterWall = resolveCircleWallCollisions(
    x,
    y,
    PLAYER_RADIUS,
    arena.walls,
    arena.width,
    arena.height
  );
  if (Math.hypot(afterWall.x - x, afterWall.y - y) >= 1) return false;

  const afterProp = resolveCirclePropCollisions(
    afterWall.x,
    afterWall.y,
    PLAYER_RADIUS,
    arena.props
  );
  if (Math.hypot(afterProp.x - x, afterProp.y - y) >= 1) return false;

  // Cut-off corners and stairwells lie inside a room's rectangle but have no way out
  if (!isReachable(arena, { x, y })) return false;

  // Never spawn on top of a Service Shaft grille
  for (const shaft of arena.shafts) {
    if (Math.hypot(x - shaft.x, y - shaft.y) < 50) return false;
  }

  if (consoleClearance > 0) {
    for (const node of arena.taskNodes) {
      if (Math.hypot(x - node.x, y - node.y) < consoleClearance) return false;
    }
    for (const sab of arena.sabotageNodes) {
      if (Math.hypot(x - sab.x, y - sab.y) < consoleClearance) return false;
    }
    if (arena.cctvDeskPos && Math.hypot(x - arena.cctvDeskPos.x, y - arena.cctvDeskPos.y) < consoleClearance) {
      return false;
    }
  }

  return true;
}

function collectRawRoomPoints(arena: ArenaBlueprint, room: RoomZone): Vec2[] {
  const raw: Vec2[] = [];
  const waypoints = arena.botWaypoints.filter(wp => wp.roomId === room.id);

  for (const wp of waypoints) {
    raw.push({ x: wp.x, y: wp.y });
    const offsets = [
      [55, 0],
      [-55, 0],
      [0, 55],
      [0, -55],
      [55, 55],
      [-55, 55],
      [55, -55],
      [-55, -55],
      [85, 0],
      [-85, 0],
      [0, 85],
      [0, -85]
    ];
    for (const [ox, oy] of offsets) {
      raw.push({ x: wp.x + ox, y: wp.y + oy });
    }
  }

  // Room center & 4 inner quadrants
  const cx = room.x + room.width / 2;
  const cy = room.y + room.height / 2;
  const qx = room.width * 0.25;
  const qy = room.height * 0.25;
  raw.push(
    { x: cx, y: cy },
    { x: cx - qx, y: cy - qy },
    { x: cx + qx, y: cy - qy },
    { x: cx - qx, y: cy + qy },
    { x: cx + qx, y: cy + qy }
  );

  return raw;
}

function dedupeCandidates(points: readonly Vec2[], minGap = 24): Vec2[] {
  const out: Vec2[] = [];
  for (const pt of points) {
    if (!out.some(existing => Math.hypot(existing.x - pt.x, existing.y - pt.y) < minGap)) {
      out.push({ x: Math.round(pt.x * 10) / 10, y: Math.round(pt.y * 10) / 10 });
    }
  }
  return out;
}

export function getRoomSafeCandidates(arena: ArenaBlueprint, room: RoomZone): Vec2[] {
  const raw = collectRawRoomPoints(arena, room);
  const strict = dedupeCandidates(raw.filter(pt => isSafeSpawnPoint(arena, room, pt.x, pt.y, 42)));
  if (strict.length > 0) return strict;

  // Fallback pass: relax only console clearance if a very small room had no 42px-clear spots
  return dedupeCandidates(raw.filter(pt => isSafeSpawnPoint(arena, room, pt.x, pt.y, 0)));
}

function minDistToPlaced(pt: Vec2, placed: readonly Vec2[]): number {
  if (placed.length === 0) return Infinity;
  let best = Infinity;
  for (const p of placed) {
    const d = Math.hypot(pt.x - p.x, pt.y - p.y);
    if (d < best) best = d;
  }
  return best;
}

function pickFarthestCandidate(candidates: readonly Vec2[], placed: readonly Vec2[]): Vec2 | null {
  if (candidates.length === 0) return null;
  let bestPt = candidates[0];
  let bestMinDist = -1;
  for (const pt of candidates) {
    const d = minDistToPlaced(pt, placed);
    if (d > bestMinDist) {
      bestMinDist = d;
      bestPt = pt;
    }
  }
  return bestPt;
}

export function resolveClassicHubSpawns(
  arena: ArenaBlueprint,
  players: readonly ServerPlayer[]
): Map<string, Vec2> {
  const positions = new Map<string, Vec2>();
  const shuffled = shuffleCopy(players);
  const pts = arena.spawnPoints;
  for (let i = 0; i < shuffled.length; i++) {
    const pt = pts[i % pts.length];
    positions.set(shuffled[i].id, { x: pt.x, y: pt.y });
  }
  return positions;
}

export function resolveScatteredSpawns(
  arena: ArenaBlueprint,
  players: readonly ServerPlayer[]
): Map<string, Vec2> {
  const positions = new Map<string, Vec2>();
  if (players.length === 0) return positions;

  const candidatesByRoom = new Map<string, Vec2[]>();
  const validRooms: RoomZone[] = [];
  for (const room of shuffleCopy(arena.rooms.filter(r => r.kind !== 'corridor'))) {
    const cands = getRoomSafeCandidates(arena, room);
    if (cands.length > 0) {
      candidatesByRoom.set(room.id, cands);
      validRooms.push(room);
    }
  }

  if (validRooms.length === 0) {
    return resolveClassicHubSpawns(arena, players);
  }

  const occupants = new Map<string, { killers: number; nonKillers: number }>();
  for (const room of validRooms) {
    occupants.set(room.id, { killers: 0, nonKillers: 0 });
  }

  const placed: Vec2[] = [];
  const killers = shuffleCopy(players.filter(p => roleCanTakedown(p.role)));
  const others = shuffleCopy(players.filter(p => !roleCanTakedown(p.role)));

  const chooseRoomAndPoint = (eligibleRooms: readonly RoomZone[]): { roomId: string; pt: Vec2 } | null => {
    let bestChoice: { roomId: string; pt: Vec2; dist: number } | null = null;
    for (const room of eligibleRooms) {
      const cands = candidatesByRoom.get(room.id);
      if (!cands || cands.length === 0) continue;
      const pt = pickFarthestCandidate(cands, placed);
      if (!pt) continue;
      const dist = minDistToPlaced(pt, placed);
      if (
        !bestChoice ||
        (dist >= POWER_CONSTANTS.SCATTER_MIN_DIST && bestChoice.dist < POWER_CONSTANTS.SCATTER_MIN_DIST) ||
        dist > bestChoice.dist
      ) {
        bestChoice = { roomId: room.id, pt, dist };
      }
    }
    return bestChoice ? { roomId: bestChoice.roomId, pt: bestChoice.pt } : null;
  };

  // Pass 1: Place each killer in a distinct empty room maximizing spread
  for (const killer of killers) {
    const emptyRooms = validRooms.filter(r => {
      const occ = occupants.get(r.id)!;
      return occ.killers === 0 && occ.nonKillers === 0;
    });
    const fallbackRooms = validRooms.filter(r => occupants.get(r.id)!.nonKillers !== 1);
    const pool = emptyRooms.length > 0 ? emptyRooms : fallbackRooms.length > 0 ? fallbackRooms : validRooms;

    const chosen = chooseRoomAndPoint(pool);
    if (chosen) {
      positions.set(killer.id, chosen.pt);
      placed.push(chosen.pt);
      occupants.get(chosen.roomId)!.killers += 1;
    } else {
      const fb = pickFarthestCandidate(arena.spawnPoints, placed) ?? arena.spawnPoints[0];
      positions.set(killer.id, { x: fb.x, y: fb.y });
      placed.push({ x: fb.x, y: fb.y });
    }
  }

  // Pass 2: Place non-killers in empty rooms first, then safe non-killer rooms (never a 1v1 killer trap!)
  for (const player of others) {
    const emptyRooms = validRooms.filter(r => {
      const occ = occupants.get(r.id)!;
      return occ.killers === 0 && occ.nonKillers === 0;
    });

    let pool: RoomZone[];
    if (emptyRooms.length > 0) {
      pool = emptyRooms;
    } else {
      // Overflow when players.length > validRooms.length:
      // Prefer rooms with 0 killers (fewest occupants first), never a room with (killers >= 1 && nonKillers === 0)
      const zeroKillerRooms = validRooms.filter(r => occupants.get(r.id)!.killers === 0);
      if (zeroKillerRooms.length > 0) {
        const minOcc = Math.min(...zeroKillerRooms.map(r => occupants.get(r.id)!.nonKillers));
        pool = zeroKillerRooms.filter(r => occupants.get(r.id)!.nonKillers === minOcc);
      } else {
        // Fallback: rooms that already have >= 1 non-killer so it becomes 2+ crewmates, never 1v1
        const safeShared = validRooms.filter(r => occupants.get(r.id)!.nonKillers >= 1);
        pool = safeShared.length > 0 ? safeShared : validRooms;
      }
    }

    const chosen = chooseRoomAndPoint(pool);
    if (chosen) {
      positions.set(player.id, chosen.pt);
      placed.push(chosen.pt);
      occupants.get(chosen.roomId)!.nonKillers += 1;
    } else {
      const fb = pickFarthestCandidate(arena.spawnPoints, placed) ?? arena.spawnPoints[0];
      positions.set(player.id, { x: fb.x, y: fb.y });
      placed.push({ x: fb.x, y: fb.y });
    }
  }

  return positions;
}

export function resolveHybridPostMeetingSpawns(
  arena: ArenaBlueprint,
  players: readonly ServerPlayer[]
): Map<string, Vec2> {
  const positions = new Map<string, Vec2>();
  if (players.length === 0) return positions;

  const candidatesByRoom = new Map<string, Vec2[]>();
  const validRooms: RoomZone[] = [];
  for (const room of arena.rooms) {
    const cands = getRoomSafeCandidates(arena, room);
    if (cands.length > 0) {
      candidatesByRoom.set(room.id, cands);
      validRooms.push(room);
    }
  }

  if (validRooms.length === 0) {
    return resolveClassicHubSpawns(arena, players);
  }

  const validRoomIds = new Set(validRooms.map(r => r.id));
  const assignedRoom = new Map<string, string>();
  const roomMembers = new Map<string, ServerPlayer[]>();
  for (const r of validRooms) {
    roomMembers.set(r.id, []);
  }

  // Initial desired assignment: return to preMeetingPos.roomId if valid
  const unassigned: ServerPlayer[] = [];
  for (const p of players) {
    const wanted = p.preMeetingPos?.roomId ?? null;
    if (wanted && validRoomIds.has(wanted)) {
      assignedRoom.set(p.id, wanted);
      roomMembers.get(wanted)!.push(p);
    } else {
      unassigned.push(p);
    }
  }

  // Assign any player without a valid pre-meeting room to a safe room (empty first, else 0-killer room)
  for (const p of shuffleCopy(unassigned)) {
    const isKiller = roleCanTakedown(p.role);
    const empty = validRooms.filter(r => r.kind !== 'corridor' && roomMembers.get(r.id)!.length === 0);
    let chosenRoom: RoomZone | undefined;

    if (empty.length > 0) {
      chosenRoom = empty[cryptoRandomInt(empty.length)];
    } else if (isKiller) {
      const safeForKiller = validRooms.filter(r => {
        const mems = roomMembers.get(r.id)!;
        const nonKillers = mems.filter(m => !roleCanTakedown(m.role)).length;
        return nonKillers !== 1;
      });
      chosenRoom =
        safeForKiller.length > 0
          ? safeForKiller[cryptoRandomInt(safeForKiller.length)]
          : validRooms[cryptoRandomInt(validRooms.length)];
    } else {
      const zeroKiller = validRooms.filter(
        r => !roomMembers.get(r.id)!.some(m => roleCanTakedown(m.role))
      );
      if (zeroKiller.length > 0) {
        zeroKiller.sort((a, b) => roomMembers.get(a.id)!.length - roomMembers.get(b.id)!.length);
        chosenRoom = zeroKiller[0];
      } else {
        const nonTrap = validRooms.filter(
          r => roomMembers.get(r.id)!.filter(m => !roleCanTakedown(m.role)).length >= 1
        );
        chosenRoom = nonTrap[0] ?? validRooms[0];
      }
    }

    assignedRoom.set(p.id, chosenRoom.id);
    roomMembers.get(chosenRoom.id)!.push(p);
  }

  // Anti-1v1 Trap Check: no room may start post-meeting with (>= 1 killer AND === 1 non-killer)
  for (let pass = 0; pass < validRooms.length * 2; pass++) {
    let fixedAny = false;
    for (const room of validRooms) {
      const mems = roomMembers.get(room.id)!;
      const killersInRoom = mems.filter(m => roleCanTakedown(m.role));
      const nonKillersInRoom = mems.filter(m => !roleCanTakedown(m.role));

      if (killersInRoom.length >= 1 && nonKillersInRoom.length === 1) {
        // Relocate all killers in this room OR the lone non-killer to a safe destination room
        const killerToMove = killersInRoom[0];
        const destCandidates = validRooms.filter(r => {
          if (r.id === room.id || r.kind === 'corridor') return false;
          const dm = roomMembers.get(r.id)!;
          const dNonKillers = dm.filter(m => !roleCanTakedown(m.role)).length;
          return dNonKillers !== 1;
        });

        if (destCandidates.length > 0) {
          // Prefer empty room first, then fewest occupants
          destCandidates.sort((a, b) => {
            const la = roomMembers.get(a.id)!.length;
            const lb = roomMembers.get(b.id)!.length;
            return la - lb;
          });
          const dest = destCandidates[0];
          const idx = mems.indexOf(killerToMove);
          if (idx >= 0) mems.splice(idx, 1);
          roomMembers.get(dest.id)!.push(killerToMove);
          assignedRoom.set(killerToMove.id, dest.id);
          fixedAny = true;
        } else {
          // Every other room has exactly 1 non-killer -> move the lone non-killer to a 0-killer room
          const victimToMove = nonKillersInRoom[0];
          const safeCrewRooms = validRooms.filter(
            r => r.id !== room.id && !roomMembers.get(r.id)!.some(m => roleCanTakedown(m.role))
          );
          if (safeCrewRooms.length > 0) {
            const dest = safeCrewRooms[0];
            const idx = mems.indexOf(victimToMove);
            if (idx >= 0) mems.splice(idx, 1);
            roomMembers.get(dest.id)!.push(victimToMove);
            assignedRoom.set(victimToMove.id, dest.id);
            fixedAny = true;
          }
        }
      }
    }
    if (!fixedAny) break;
  }

  // Place each player on a safe candidate within their final assigned room
  const placed: Vec2[] = [];
  for (const p of players) {
    const rId = assignedRoom.get(p.id);
    const cands = rId ? candidatesByRoom.get(rId) ?? [] : [];
    const returningSameRoom = Boolean(rId && p.preMeetingPos?.roomId === rId);

    let chosenPt: Vec2 | null = null;
    if (cands.length > 0) {
      const wellSpaced = cands.filter(pt => minDistToPlaced(pt, placed) >= 75);
      const pool = wellSpaced.length > 0 ? wellSpaced : cands;

      if (returningSameRoom && p.preMeetingPos) {
        // Pick the safe spot closest to their pre-meeting position
        const pre = p.preMeetingPos;
        let bestDist = Infinity;
        for (const pt of pool) {
          const d = Math.hypot(pt.x - pre.x, pt.y - pre.y);
          if (d < bestDist) {
            bestDist = d;
            chosenPt = pt;
          }
        }
      } else {
        chosenPt = pickFarthestCandidate(pool, placed);
      }
    }

    if (!chosenPt) {
      chosenPt = pickFarthestCandidate(arena.spawnPoints, placed) ?? arena.spawnPoints[0];
    }

    positions.set(p.id, { x: chosenPt.x, y: chosenPt.y });
    placed.push({ x: chosenPt.x, y: chosenPt.y });
  }

  return positions;
}

export function applySpawnsToPlayers(
  room: ManagedRoom,
  positions: ReadonlyMap<string, Vec2>,
  grantProtection: boolean
): void {
  for (const p of room.players.values()) {
    const pos = positions.get(p.id);
    if (pos) {
      p.x = pos.x;
      p.y = pos.y;
      p.vx = 0;
      p.vy = 0;
      p.moveX = 0;
      p.moveY = 0;
      p.lastFootprintX = pos.x;
      p.lastFootprintY = pos.y;
      if (p.brain) {
        p.brain.lastX = pos.x;
        p.brain.lastY = pos.y;
        p.brain.route = [];
      }
    }
    p.spawnProtectionSec = grantProtection && p.alive ? POWER_CONSTANTS.SPAWN_PROTECTION_SEC : 0;
    p.privateDirty = true;
  }
}
