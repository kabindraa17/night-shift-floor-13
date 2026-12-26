import {
  buildFloorVariant,
  getFloorVariantSpecs,
  getPlayableArena,
  roomsBesideDoor,
  type ArenaBlueprint,
  type DoorLine,
  type DoorwayLine,
  type FloorChangeView,
  type FloorVariantSpec
} from '@ns13/shared';
import { logEvent } from './MatchLog.js';
import { cryptoRandomInt } from './rng.js';
import type { ManagedRoom } from './serverTypes.js';

const MAX_NAMED_ROOMS = 3;

export interface ArrangeState {
  /** Arrangements already used this match, so each meeting brings a new one until they run out. */
  usedIds: string[];
  change: FloorChangeView | null;
}

/**
 * Every arrangement is built once and shared by all rooms, so bot navigation is cached with it.
 * They are never validated here: tests run the full map check on each one.
 */
const builtArenas = new Map<FloorVariantSpec, ArenaBlueprint | null>();

export function createArrangeState(): ArrangeState {
  return { usedIds: [], change: null };
}

function arenaFor(base: ArenaBlueprint, spec: FloorVariantSpec): ArenaBlueprint | null {
  let arena = builtArenas.get(spec);
  if (arena === undefined) {
    arena = buildFloorVariant(base, spec);
    builtArenas.set(spec, arena);
  }
  return arena;
}

const without = (doors: readonly DoorLine[], others: readonly DoorLine[]): DoorLine[] =>
  doors.filter(d => !others.some(o => o.join() === d.join()));

const toLine = ([x1, y1, x2, y2]: DoorLine): DoorwayLine => ({ x1, y1, x2, y2 });

/** Names one room per changed doorway: enough to go and look, not enough to plan a route. */
function nameRooms(base: ArenaBlueprint, doors: readonly DoorLine[]): string[] {
  const names: string[] = [];
  for (const d of doors) {
    const beside = roomsBesideDoor(base, d);
    const name = (beside.find(r => r.kind !== 'corridor') ?? beside[0])?.name;
    if (name && !names.includes(name) && names.length < MAX_NAMED_ROOMS) names.push(name);
  }
  return names;
}

export function floorChangeText(change: FloorChangeView): string {
  const names = change.roomNames;
  const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0];
  return `The elevator arrived. Doors moved near ${list}.`;
}

export function rearrangeFloor(room: ManagedRoom): void {
  const state = room.night.arrange;
  const base = getPlayableArena(room.settings.mapId);
  const specs = getFloorVariantSpecs(room.settings.mapId);
  const current = specs.find(s => s.id === room.arena.variantId);

  const others = specs.filter(s => s !== current);
  const unused = others.filter(s => !state.usedIds.includes(s.id));
  if (unused.length === 0) state.usedIds = [];
  const pool = unused.length > 0 ? unused : others;
  if (pool.length === 0) return;
  const next = pool[cryptoRandomInt(pool.length)];
  const arena = arenaFor(base, next);
  if (!arena) return;

  const close = current?.close ?? [];
  const open = current?.open ?? [];
  const opened = [...without(next.open, open), ...without(close, next.close)];
  const closed = [...without(next.close, close), ...without(open, next.open)];

  room.arena = arena;
  state.usedIds.push(next.id);
  state.change = {
    count: (state.change?.count ?? 0) + 1,
    opened: opened.map(toLine),
    closed: closed.map(toLine),
    roomNames: nameRooms(base, [...without(next.open, open), ...without(next.close, close), ...opened, ...closed])
  };
  logEvent(room, 'rearranged', floorChangeText(state.change));
}
