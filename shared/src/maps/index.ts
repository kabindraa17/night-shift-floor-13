import type { ArenaBlueprint, MapId } from '../types.js';
import { BASEMENT_B2_MAP } from './basementB2.js';
import { MAP_CATALOG, getMapRecommendation } from './catalog.js';
import { ELEVATOR_LOBBY_ARENA } from './elevatorLobby.js';
import { FLOOR_13_MAP } from './floor13.js';
import { PENTHOUSE_14_MAP } from './penthouse14.js';
import { SKYBRIDGE_13_MAP } from './skybridge13.js';

export {
  BASEMENT_B2_MAP,
  ELEVATOR_LOBBY_ARENA,
  FLOOR_13_MAP,
  MAP_CATALOG,
  PENTHOUSE_14_MAP,
  SKYBRIDGE_13_MAP,
  getMapRecommendation
};
export { validateArena } from './validate.js';
export {
  arenaLayoutKey,
  buildFloorVariant,
  getFloorVariantSpecs,
  roomsBesideDoor,
  type DoorLine,
  type FloorVariantSpec
} from './rearrange.js';

export function getPlayableArena(mapId: MapId): ArenaBlueprint {
  switch (mapId) {
    case 'skybridge_13':
      return SKYBRIDGE_13_MAP;
    case 'floor13':
      return FLOOR_13_MAP;
    case 'penthouse14':
      return PENTHOUSE_14_MAP;
    case 'basement_b2':
    default:
      return BASEMENT_B2_MAP;
  }
}
