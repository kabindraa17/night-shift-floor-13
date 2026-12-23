import type { ArenaBlueprint, WallKind, WallSegment } from '../types.js';

function hWall(id: string, x1: number, x2: number, y: number, kind: WallKind = 'SOLID'): WallSegment {
  return { id, x1, y1: y, x2, y2: y, kind };
}

function vWall(id: string, x: number, y1: number, y2: number, kind: WallKind = 'SOLID'): WallSegment {
  return { id, x1: x, y1, x2: x, y2, kind };
}

function makeSpawnRing(cx: number, cy: number, radius: number): { x: number; y: number }[] {
  return Array.from({ length: 12 }, (_, i) => {
    const a = (i / 12) * Math.PI * 2;
    return {
      x: Math.round(cx + Math.cos(a) * radius),
      y: Math.round(cy + Math.sin(a) * radius)
    };
  });
}

/**
 * Map 2: Skybridge 13 — Observation Deck (Small — 8 Rooms, 1900x1150, SOLID + GLASS Walls, 3 CCTV).
 * True 3-Lane Loop (Zero Dead Ends):
 *  - North Glass Catwalk (y=60..320) with transparent GLASS walls overlooking Observation Hub
 *  - Central Bridge Walkway (y=320..830) through the Center Glass Dome
 *  - South Maintenance Underpass (y=830..1090) connecting West Control <-> East Cargo independently
 */
export const SKYBRIDGE_13_MAP: ArenaBlueprint = {
  id: 'skybridge_13',
  name: 'Skybridge 13 — Observation Deck',
  width: 1900,
  height: 1150,
  rooms: [
    { id: 'west_control', name: 'West Control Booth', x: 60, y: 60, width: 360, height: 1030, floorColor: '#131D2F' },
    { id: 'east_cargo', name: 'East Cargo Lift & Lounge', x: 1480, y: 60, width: 360, height: 1030, floorColor: '#141E2D' },
    { id: 'espresso_bar', name: 'Mini Espresso Bar', x: 420, y: 60, width: 530, height: 260, floorColor: '#182235' },
    { id: 'exec_pod', name: 'Glass Executive Pod', x: 950, y: 60, width: 530, height: 260, floorColor: '#162438' },
    { id: 'observation_hub', name: 'Observation Hub', x: 420, y: 320, width: 1060, height: 510, floorColor: '#152136' },
    { id: 'comms_relay', name: 'Comms Relay', x: 420, y: 830, width: 360, height: 260, floorColor: '#121B2A' },
    { id: 'hvac_conduit', name: 'HVAC Conduit Room', x: 780, y: 830, width: 340, height: 260, floorColor: '#161D29' },
    { id: 'battery_closet', name: 'Backup Battery Closet', x: 1120, y: 830, width: 360, height: 260, floorColor: '#1A1C28' }
  ],
  walls: [
    // Solid outer perimeter
    hWall('s_top', 60, 1840, 60, 'SOLID'),
    hWall('s_bottom', 60, 1840, 1090, 'SOLID'),
    vWall('s_left', 60, 60, 1090, 'SOLID'),
    vWall('s_right', 1840, 60, 1090, 'SOLID'),

    // West Control divider x = 420 (3 independent eastbound lane doors: 110..230, 515..635, 920..1040)
    vWall('w420_1', 420, 60, 110, 'SOLID'),
    vWall('w420_2', 420, 230, 515, 'GLASS'),
    vWall('w420_3', 420, 635, 920, 'SOLID'),
    vWall('w420_4', 420, 1040, 1090, 'SOLID'),

    // East Cargo divider x = 1480 (3 independent westbound lane doors: 110..230, 515..635, 920..1040)
    vWall('e1480_1', 1480, 60, 110, 'SOLID'),
    vWall('e1480_2', 1480, 230, 515, 'GLASS'),
    vWall('e1480_3', 1480, 635, 920, 'SOLID'),
    vWall('e1480_4', 1480, 1040, 1090, 'SOLID'),

    // North Glass Catwalk divider y = 320 (GLASS partitions overlooking Observation Hub! Doors: 640..760, 1140..1260)
    hWall('ng320_1', 420, 640, 320, 'GLASS'),
    hWall('ng320_2', 760, 1140, 320, 'GLASS'),
    hWall('ng320_3', 1260, 1480, 320, 'GLASS'),

    // Espresso Bar <-> Glass Executive Pod divider x = 950 (y = 60..320; door: 110..230)
    vWall('n950_1', 950, 60, 110, 'GLASS'),
    vWall('n950_2', 950, 230, 320, 'GLASS'),

    // Interior Observation Hub glass dome baffles (block movement, transparent to flashlight rays!)
    vWall('dome_glass_w', 760, 430, 520, 'GLASS'),
    vWall('dome_glass_e', 1140, 630, 720, 'GLASS'),

    // South Maintenance Underpass divider y = 830 (SOLID; doors: 560..680, 890..1010, 1220..1340)
    hWall('su830_1', 420, 560, 830, 'SOLID'),
    hWall('su830_2', 680, 890, 830, 'SOLID'),
    hWall('su830_3', 1010, 1220, 830, 'SOLID'),
    hWall('su830_4', 1340, 1480, 830, 'SOLID'),

    // South Underpass room dividers (x = 780 & x = 1120; doors: 920..1040)
    vWall('su780_1', 780, 830, 920, 'SOLID'),
    vWall('su780_2', 780, 1040, 1090, 'SOLID'),
    vWall('su1120_1', 1120, 830, 920, 'SOLID'),
    vWall('su1120_2', 1120, 1040, 1090, 'SOLID')
  ],
  spawnPoints: makeSpawnRing(950, 575, 134),
  bellPos: { x: 950, y: 575 },
  cctvDeskPos: { x: 165, y: 575 },
  cctvCameras: [
    { id: 'cam_north_catwalk', name: 'North Glass Catwalk', roomId: 'espresso_bar', x: 950, y: 175, viewRadius: 360 },
    { id: 'cam_center_dome', name: 'Observation Dome', roomId: 'observation_hub', x: 950, y: 575, viewRadius: 370 },
    { id: 'cam_south_underpass', name: 'South Underpass', roomId: 'hvac_conduit', x: 950, y: 965, viewRadius: 350 }
  ],
  shafts: [
    { id: 'sb_west', roomId: 'west_control', x: 140, y: 160, linksTo: ['sb_comms', 'sb_exec'] },
    { id: 'sb_exec', roomId: 'exec_pod', x: 1380, y: 130, linksTo: ['sb_west', 'sb_battery'] },
    { id: 'sb_comms', roomId: 'comms_relay', x: 495, y: 1010, linksTo: ['sb_west', 'sb_battery'] },
    { id: 'sb_battery', roomId: 'battery_closet', x: 1390, y: 1010, linksTo: ['sb_exec', 'sb_comms'] }
  ],
  taskNodes: [
    { id: 't_sb_keycard', taskType: 'keycard_swipe', roomId: 'observation_hub', x: 640, y: 575, label: 'Dome Keycard Swipe' },
    { id: 't_sb_cable_1', taskType: 'patch_wall_cables', roomId: 'west_control', x: 270, y: 160, step: 0, label: 'Control Booth Cable Box' },
    { id: 't_sb_cable_2', taskType: 'patch_wall_cables', roomId: 'exec_pod', x: 1050, y: 270, step: 1, label: 'Executive Pod Cable Box' },
    { id: 't_sb_cable_3', taskType: 'patch_wall_cables', roomId: 'battery_closet', x: 1220, y: 1040, step: 2, label: 'Battery Closet Cable Box' },
    { id: 't_sb_shred', taskType: 'doc_shred', roomId: 'exec_pod', x: 1400, y: 260, label: 'Executive Shredder' },
    { id: 't_sb_espresso', taskType: 'espresso_cal', roomId: 'espresso_bar', x: 560, y: 135, label: 'Calibrate Espresso' },
    { id: 't_sb_printer', taskType: 'printer_jam', roomId: 'espresso_bar', x: 860, y: 250, label: 'Bar Receipt Printer' },
    { id: 't_sb_thermo', taskType: 'ac_thermostat', roomId: 'hvac_conduit', x: 1050, y: 900, label: 'HVAC Thermostat' },
    { id: 't_sb_mail', taskType: 'sort_mail', roomId: 'east_cargo', x: 1600, y: 1000, label: 'Cargo Mail Sorter' },
    { id: 't_sb_vent', taskType: 'clean_vent_filter', roomId: 'hvac_conduit', x: 950, y: 990, label: 'Clean HVAC Filter' },
    { id: 't_sb_radar', taskType: 'align_radar', roomId: 'comms_relay', x: 580, y: 965, label: 'Align Comms Radar' },
    { id: 't_sb_download', taskType: 'data_backup', roomId: 'observation_hub', x: 1260, y: 420, step: 0, label: 'Dome Data Download' },
    { id: 't_sb_upload', taskType: 'data_backup', roomId: 'east_cargo', x: 1600, y: 200, step: 1, label: 'Cargo Uplink Upload' },
    { id: 't_sb_exec', taskType: 'reboot_code', roomId: 'exec_pod', x: 1210, y: 135, step: 0, label: 'Read Executive Reboot PIN' },
    { id: 't_sb_pin_enter', taskType: 'reboot_code', roomId: 'west_control', x: 300, y: 900, step: 1, label: 'Terminal B: Enter PIN' },
    { id: 't_sb_cargo', taskType: 'supply_delivery', roomId: 'east_cargo', x: 1710, y: 575, step: 0, label: 'Pick Up Cargo Manifest' },
    { id: 't_sb_dropoff', taskType: 'supply_delivery', roomId: 'comms_relay', x: 680, y: 900, step: 1, label: 'Comms Dropoff' },
    { id: 't_sb_fuse', taskType: 'fuse_align', roomId: 'battery_closet', x: 1310, y: 910, label: 'Align Battery Cells' },
    { id: 't_sb_server', taskType: 'server_ping', roomId: 'west_control', x: 300, y: 420, label: 'Control Booth Servers' }
  ],
  sabotageNodes: [
    { id: 'sab_sb_power', kind: 'power', roomId: 'battery_closet', x: 1380, y: 890, label: 'Battery Breakers' },
    { id: 'sab_sb_ma', kind: 'meltdown_a', roomId: 'west_control', x: 165, y: 310, label: 'Meltdown Scanner A' },
    { id: 'sab_sb_mb', kind: 'meltdown_b', roomId: 'east_cargo', x: 1730, y: 310, label: 'Meltdown Scanner B' }
  ],
  props: [
    // Observation Hub
    { id: 'sb_hub_rug', kind: 'rug', x: 785, y: 470, width: 330, height: 210, tall: false },
    { id: 'sb_bell', kind: 'bell', x: 918, y: 543, width: 64, height: 64, tall: true },
    { id: 'sb_plant_w', kind: 'plant', x: 452, y: 350, width: 34, height: 34, tall: true, solid: true },
    { id: 'sb_plant_e', kind: 'plant', x: 1412, y: 350, width: 34, height: 34, tall: true, solid: true },
    { id: 'sb_plant_sw', kind: 'plant', x: 452, y: 768, width: 34, height: 34, tall: true, solid: true },
    { id: 'sb_plant_se', kind: 'plant', x: 1412, y: 768, width: 34, height: 34, tall: true, solid: true },
    // West Control Booth
    { id: 'sb_cctv_desk', kind: 'cctv_desk', x: 84, y: 535, width: 68, height: 80, tall: true, solid: true },
    { id: 'sb_ctrl_rack', kind: 'server_rack', x: 86, y: 380, width: 52, height: 92, tall: true, solid: true },
    { id: 'sb_ctrl_cables', kind: 'cables', x: 142, y: 420, width: 110, height: 24, tall: false },
    // Mini Espresso Bar
    { id: 'sb_espresso_bar', kind: 'desk', x: 495, y: 80, width: 150, height: 40, tall: true, solid: true },
    { id: 'sb_vending', kind: 'vending', x: 780, y: 80, width: 62, height: 44, tall: true, solid: true },
    // Glass Executive Pod
    { id: 'sb_exec_rug', kind: 'rug', x: 1090, y: 120, width: 220, height: 110, tall: false },
    { id: 'sb_exec_table', kind: 'table', x: 1125, y: 82, width: 145, height: 42, tall: false, solid: true },
    // East Cargo Lift & Lounge
    { id: 'sb_cargo_crate', kind: 'crate', x: 1730, y: 730, width: 68, height: 58, tall: true, solid: true },
    { id: 'sb_cargo_crate2', kind: 'crate', x: 1730, y: 800, width: 62, height: 54, tall: true, solid: true },
    { id: 'sb_lounge_vend', kind: 'vending', x: 1745, y: 420, width: 58, height: 48, tall: true, solid: true },
    // South Underpass
    { id: 'sb_comms_rack', kind: 'server_rack', x: 455, y: 858, width: 92, height: 40, tall: true, solid: true },
    { id: 'sb_hvac_cables', kind: 'cables', x: 820, y: 862, width: 240, height: 24, tall: false },
    { id: 'sb_batt_solar', kind: 'solar_panel', x: 1160, y: 856, width: 110, height: 42, tall: true, solid: true }
  ],
  botWaypoints: [
    { id: 'w_ctrl_n', roomId: 'west_control', x: 260, y: 170, neighbors: ['w_ctrl_c', 'w_esp'] },
    { id: 'w_ctrl_c', roomId: 'west_control', x: 260, y: 575, neighbors: ['w_ctrl_n', 'w_ctrl_s', 'w_hub_w'] },
    { id: 'w_ctrl_s', roomId: 'west_control', x: 260, y: 980, neighbors: ['w_ctrl_c', 'w_comms'] },
    { id: 'w_esp', roomId: 'espresso_bar', x: 700, y: 170, neighbors: ['w_ctrl_n', 'w_exec', 'w_hub_w'] },
    { id: 'w_exec', roomId: 'exec_pod', x: 1200, y: 170, neighbors: ['w_esp', 'w_cargo_n', 'w_hub_e'] },
    { id: 'w_hub_w', roomId: 'observation_hub', x: 640, y: 575, neighbors: ['w_ctrl_c', 'w_esp', 'w_hub_c', 'w_comms'] },
    { id: 'w_hub_c', roomId: 'observation_hub', x: 950, y: 560, neighbors: ['w_hub_w', 'w_hub_e', 'w_hvac'] },
    { id: 'w_hub_e', roomId: 'observation_hub', x: 1260, y: 575, neighbors: ['w_hub_c', 'w_exec', 'w_cargo_c', 'w_batt'] },
    { id: 'w_comms', roomId: 'comms_relay', x: 620, y: 980, neighbors: ['w_ctrl_s', 'w_hub_w', 'w_hvac'] },
    { id: 'w_hvac', roomId: 'hvac_conduit', x: 950, y: 980, neighbors: ['w_comms', 'w_hub_c', 'w_batt'] },
    { id: 'w_batt', roomId: 'battery_closet', x: 1280, y: 980, neighbors: ['w_hvac', 'w_hub_e', 'w_cargo_s'] },
    { id: 'w_cargo_n', roomId: 'east_cargo', x: 1650, y: 170, neighbors: ['w_exec', 'w_cargo_c'] },
    { id: 'w_cargo_c', roomId: 'east_cargo', x: 1650, y: 575, neighbors: ['w_cargo_n', 'w_cargo_s', 'w_hub_e'] },
    { id: 'w_cargo_s', roomId: 'east_cargo', x: 1650, y: 980, neighbors: ['w_cargo_c', 'w_batt'] }
  ]
};
