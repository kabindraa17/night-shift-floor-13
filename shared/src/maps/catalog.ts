import type { ArenaBlueprint, MapId, MapSummary } from '../types.js';
import { BASEMENT_B2_MAP, BASEMENT_B2_META } from './basementB2.js';
import { FLOOR_13_MAP, FLOOR_13_META } from './floor13.js';
import { PENTHOUSE_14_MAP, PENTHOUSE_14_META } from './penthouse14.js';
import { SKYBRIDGE_13_MAP, SKYBRIDGE_13_META } from './skybridge13.js';

/** The parts of a catalog entry that cannot be read off the blueprint. */
export type MapCatalogMeta = Pick<MapSummary, 'subtitle' | 'sizeClass' | 'recommendedMin' | 'recommendedMax'>;

function summarize(id: MapId, arena: ArenaBlueprint, meta: MapCatalogMeta): MapSummary {
  return {
    ...meta,
    id,
    name: arena.name,
    roomCount: arena.rooms.filter(r => r.kind !== 'corridor').length,
    width: arena.width,
    height: arena.height,
    hasGlassWalls: arena.walls.some(w => w.kind === 'GLASS'),
    cctvCount: arena.cctvCameras.length
  };
}

export const MAP_CATALOG: readonly MapSummary[] = [
  summarize('basement_b2', BASEMENT_B2_MAP, BASEMENT_B2_META),
  summarize('skybridge_13', SKYBRIDGE_13_MAP, SKYBRIDGE_13_META),
  summarize('floor13', FLOOR_13_MAP, FLOOR_13_META),
  summarize('penthouse14', PENTHOUSE_14_MAP, PENTHOUSE_14_META)
];

export function getMapRecommendation(mapId: MapId, playerCount: number): {
  recommended: boolean;
  crowdedWarning: boolean;
} {
  const map = MAP_CATALOG.find(m => m.id === mapId);
  if (!map) return { recommended: false, crowdedWarning: false };
  const recommended = playerCount >= map.recommendedMin && playerCount <= map.recommendedMax;
  const crowdedWarning = map.sizeClass === 'small' && playerCount >= 9;
  return { recommended, crowdedWarning };
}
