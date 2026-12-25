import type { ArenaBlueprint, FloorStyle, MapDecalKind, MapProp, MapPropKind, RoomZone } from '@ns13/shared';

/** A made-up arena holding every floor, prop and decal, for checking the art at a glance. */

const FLOORS: Record<FloorStyle, string> = {
  concrete: '#F59E0B',
  steel_grate: '#FB923C',
  lab_tile: '#22D3EE',
  wood_plank: '#FBBF24',
  carpet: '#A78BFA',
  marble: '#F472B6',
  terrazzo: '#38BDF8',
  checker: '#F43F5E',
  grass: '#4ADE80',
  roof_gravel: '#94A3B8'
};

const PROPS: Record<MapPropKind, [number, number]> = {
  desk: [130, 48],
  server_rack: [92, 42],
  crate: [56, 50],
  plant: [36, 36],
  table: [130, 50],
  console: [50, 74],
  bell: [64, 64],
  cctv_desk: [82, 80],
  conference_table: [120, 70],
  lockers: [110, 42],
  cryo_pod: [52, 84],
  greenhouse_bed: [130, 50],
  vending: [62, 54],
  filing_cabinet: [48, 84],
  solar_panel: [110, 60],
  helipad_pad: [150, 150],
  cables: [140, 28],
  rug: [140, 90],
  sofa: [130, 50],
  bed: [58, 104],
  bookshelf: [130, 52],
  pipe_run: [150, 40],
  boiler: [92, 110],
  forklift: [120, 62],
  pallet: [86, 66],
  printer: [72, 56],
  whiteboard: [120, 46],
  water_cooler: [36, 58],
  kitchen_counter: [160, 52],
  telescope: [80, 80],
  generator: [130, 76],
  barrel: [92, 52],
  planter: [130, 44],
  fountain: [150, 130],
  hologram_table: [130, 110],
  ac_unit: [120, 66]
};

const DECALS: Record<MapDecalKind, [number, number]> = {
  arrow: [90, 40],
  hazard_stripe: [150, 24],
  floor_text: [170, 36],
  light_pool: [170, 120],
  puddle: [120, 80],
  crack: [150, 80],
  paper_scatter: [130, 90],
  logo_13: [150, 150],
  parking_line: [150, 90]
};

const rooms: RoomZone[] = Object.entries(FLOORS).map(([floor, accent], i) => ({
  id: `fx_${floor}`,
  name: floor,
  x: 60 + (i % 5) * 400,
  y: 60 + Math.floor(i / 5) * 320,
  width: 400,
  height: 320,
  floorColor: '#182234',
  floor: floor as FloorStyle,
  accent
}));
rooms.push({
  id: 'fx_props',
  name: 'Props',
  x: 60,
  y: 700,
  width: 2000,
  height: 1080,
  floorColor: '#182234',
  floor: 'terrazzo'
});

const props: MapProp[] = [];
Object.entries(PROPS).forEach(([kind, [width, height]], i) => {
  props.push({
    id: `p_${kind}`,
    kind: kind as MapPropKind,
    x: 100 + (i % 9) * 215,
    y: 900 + Math.floor(i / 9) * 210,
    width,
    height,
    tall: true
  });
});

export const FIXTURE_ARENA: ArenaBlueprint = {
  id: 'fixture',
  name: 'Art fixture',
  theme: 'corporate',
  width: 2120,
  height: 1840,
  rooms,
  walls: [
    { id: 'top', x1: 60, y1: 60, x2: 2060, y2: 60, kind: 'SOLID' },
    { id: 'left', x1: 60, y1: 60, x2: 60, y2: 1780, kind: 'SOLID' },
    { id: 'right', x1: 2060, y1: 60, x2: 2060, y2: 1780, kind: 'SOLID' },
    { id: 'bottom', x1: 60, y1: 1780, x2: 2060, y2: 1780, kind: 'SOLID' },
    { id: 'chamfer', x1: 60, y1: 170, x2: 170, y2: 60, kind: 'SOLID' },
    { id: 'glass', x1: 460, y1: 700, x2: 1260, y2: 700, kind: 'GLASS' },
    { id: 'mid', x1: 460, y1: 380, x2: 860, y2: 380, kind: 'SOLID' }
  ],
  decals: Object.entries(DECALS).map(([kind, [width, height]], i) => ({
    id: `d_${kind}`,
    kind: kind as MapDecalKind,
    x: 170 + i * 215,
    y: 800,
    width,
    height,
    text: 'BAY 13'
  })),
  spawnPoints: [{ x: 1000, y: 200 }],
  cctvCameras: [],
  shafts: [],
  taskNodes: [],
  sabotageNodes: [],
  props,
  botWaypoints: []
};
