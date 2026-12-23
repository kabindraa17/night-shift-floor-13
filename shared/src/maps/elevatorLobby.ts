import type { ArenaBlueprint, MapId, MapSummary, WallSegment } from '../types.js';

export const MAP_CATALOG: readonly MapSummary[] = [
  {
    id: 'basement_b2',
    name: 'Basement B2 — Archive Vault',
    subtitle: '8 Rooms · Tight solid corridors',
    sizeClass: 'small',
    recommendedMin: 6,
    recommendedMax: 8,
    roomCount: 8,
    width: 1800,
    height: 1200,
    hasGlassWalls: false,
    cctvCount: 3
  },
  {
    id: 'skybridge_13',
    name: 'Skybridge 13 — Observation Deck',
    subtitle: '8 Rooms · 3-lane loop + Glass walls',
    sizeClass: 'small',
    recommendedMin: 6,
    recommendedMax: 8,
    roomCount: 8,
    width: 1900,
    height: 1150,
    hasGlassWalls: true,
    cctvCount: 3
  },
  {
    id: 'floor13',
    name: 'Floor 13 — Corporate Wing',
    subtitle: '12 Rooms · Wide corporate hallways',
    sizeClass: 'large',
    recommendedMin: 9,
    recommendedMax: 12,
    roomCount: 12,
    width: 2800,
    height: 1800,
    hasGlassWalls: false,
    cctvCount: 4
  },
  {
    id: 'penthouse14',
    name: 'Penthouse 14 — Rooftop Lab',
    subtitle: '11 Rooms · Circular Glass Atrium',
    sizeClass: 'large',
    recommendedMin: 9,
    recommendedMax: 12,
    roomCount: 11,
    width: 2600,
    height: 1700,
    hasGlassWalls: true,
    cctvCount: 4
  }
] as const;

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

function rectWalls(prefix: string, x: number, y: number, w: number, h: number, kind: 'SOLID' | 'GLASS'): WallSegment[] {
  return [
    { id: `${prefix}_top`, x1: x, y1: y, x2: x + w, y2: y, kind },
    { id: `${prefix}_right`, x1: x + w, y1: y, x2: x + w, y2: y + h, kind },
    { id: `${prefix}_bottom`, x1: x + w, y1: y + h, x2: x, y2: y + h, kind },
    { id: `${prefix}_left`, x1: x, y1: y + h, x2: x, y2: y, kind }
  ];
}

/**
 * Interactive Floor 13 Elevator Lobby arena where up to 12 players and bots
 * walk around live at 20Hz while the host configures settings before Shift Start.
 */
export const ELEVATOR_LOBBY_ARENA: ArenaBlueprint = {
  id: 'elevator_lobby',
  name: 'Floor 13 — Elevator Lobby',
  width: 1100,
  height: 700,
  rooms: [
    { id: 'elevator_bay', name: 'Elevator Bank', x: 60, y: 50, width: 980, height: 150, floorColor: '#131C2E' },
    { id: 'main_foyer', name: 'Floor 13 Reception', x: 60, y: 200, width: 980, height: 320, floorColor: '#162033' },
    { id: 'lounge_alcove', name: 'Observation Alcove', x: 60, y: 520, width: 980, height: 130, floorColor: '#121B2B' }
  ],
  walls: [
    // Outer lobby perimeter
    ...rectWalls('outer', 60, 50, 980, 600, 'SOLID'),
    // Center reception desk island (solid cover for testing collisions & sliding)
    ...rectWalls('desk', 445, 310, 210, 86, 'SOLID'),
    // Left and right glass partitions (block movement, allow sight through)
    { id: 'glass_west', x1: 240, y1: 215, x2: 240, y2: 470, kind: 'GLASS' },
    { id: 'glass_east', x1: 860, y1: 215, x2: 860, y2: 470, kind: 'GLASS' },
    // Structural pillars near elevator bank
    ...rectWalls('pillar_w', 310, 140, 48, 48, 'SOLID'),
    ...rectWalls('pillar_e', 742, 140, 48, 48, 'SOLID')
  ],
  spawnPoints: [
    { x: 350, y: 250 },
    { x: 450, y: 250 },
    { x: 550, y: 250 },
    { x: 650, y: 250 },
    { x: 750, y: 250 },
    { x: 350, y: 455 },
    { x: 450, y: 455 },
    { x: 550, y: 455 },
    { x: 650, y: 455 },
    { x: 750, y: 455 },
    { x: 150, y: 350 },
    { x: 950, y: 350 }
  ],
  bellPos: { x: 550, y: 353 },
  cctvCameras: [],
  shafts: [],
  taskNodes: [],
  sabotageNodes: [],
  props: [
    { id: 'lobby_desk', kind: 'desk', x: 445, y: 310, width: 210, height: 86, tall: true },
    { id: 'lobby_plant_w', kind: 'plant', x: 96, y: 84, width: 32, height: 32, tall: true },
    { id: 'lobby_plant_e', kind: 'plant', x: 972, y: 84, width: 32, height: 32, tall: true }
  ],
  botWaypoints: [
    { id: 'w1', roomId: 'main_foyer', x: 350, y: 250, neighbors: ['w2', 'w4'] },
    { id: 'w2', roomId: 'main_foyer', x: 550, y: 250, neighbors: ['w1', 'w3'] },
    { id: 'w3', roomId: 'main_foyer', x: 750, y: 250, neighbors: ['w2', 'w6'] },
    { id: 'w4', roomId: 'main_foyer', x: 350, y: 455, neighbors: ['w1', 'w5'] },
    { id: 'w5', roomId: 'main_foyer', x: 550, y: 455, neighbors: ['w4', 'w6'] },
    { id: 'w6', roomId: 'main_foyer', x: 750, y: 455, neighbors: ['w3', 'w5'] }
  ]
};
