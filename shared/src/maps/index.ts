import type { ArenaBlueprint, MapId } from '../types.js';
import { BASEMENT_B2_MAP } from './basementB2.js';
import { ELEVATOR_LOBBY_ARENA, MAP_CATALOG, getMapRecommendation } from './elevatorLobby.js';
import { SKYBRIDGE_13_MAP } from './skybridge13.js';

export { BASEMENT_B2_MAP, ELEVATOR_LOBBY_ARENA, MAP_CATALOG, SKYBRIDGE_13_MAP, getMapRecommendation };

export function getPlayableArena(mapId: MapId): ArenaBlueprint {
  switch (mapId) {
    case 'skybridge_13':
      return SKYBRIDGE_13_MAP;
    case 'penthouse14':
      return SKYBRIDGE_13_MAP;
    case 'floor13':
      return BASEMENT_B2_MAP;
    case 'basement_b2':
    default:
      return BASEMENT_B2_MAP;
  }
}
