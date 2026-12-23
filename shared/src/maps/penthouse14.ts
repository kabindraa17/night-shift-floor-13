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
 * Map 4: Penthouse 14 — Rooftop Lab (Large — 11 Rooms, 2600x1700, >=160px Doorways, SOLID + GLASS Walls, 4 CCTV).
 * Grand central Circular Glass Atrium Hub surrounded by outer loop connectors so no side room is a dead-end trap.
 */
export const PENTHOUSE_14_MAP: ArenaBlueprint = {
  id: 'penthouse14',
  name: 'Penthouse 14 — Rooftop Lab',
  width: 2600,
  height: 1700,
  rooms: [
    // Row 0 (y = 80..560)
    { id: 'drone_bay', name: 'Drone Bay', x: 80, y: 80, width: 610, height: 480, floorColor: '#131E2E' },
    { id: 'biomed_lab', name: 'Bio-Med Lab', x: 690, y: 80, width: 610, height: 480, floorColor: '#132634' },
    { id: 'greenhouse', name: 'Botanical Greenhouse', x: 1300, y: 80, width: 610, height: 480, floorColor: '#122625' },
    { id: 'telemetry_station', name: 'Telemetry & Weather Station', x: 1910, y: 80, width: 610, height: 480, floorColor: '#152033' },
    // Row 1 (y = 560..1140)
    { id: 'robotics_bay', name: 'Robotics Maintenance Bay', x: 80, y: 560, width: 610, height: 580, floorColor: '#171C2B' },
    { id: 'atrium_hub', name: 'Circular Glass Atrium Hub', x: 690, y: 560, width: 1220, height: 580, floorColor: '#16243A' },
    { id: 'radio_tower', name: 'Radio Tower Deck', x: 1910, y: 560, width: 610, height: 580, floorColor: '#141E30' },
    // Row 2 (y = 1140..1620)
    { id: 'solar_battery', name: 'Solar Battery Room', x: 80, y: 1140, width: 610, height: 480, floorColor: '#1C1B28' },
    { id: 'cryo_vault', name: 'Cryo Sample Vault', x: 690, y: 1140, width: 610, height: 480, floorColor: '#112233' },
    { id: 'storage_vault', name: 'Storage Vault', x: 1300, y: 1140, width: 610, height: 480, floorColor: '#171E2C' },
    { id: 'helipad_airlock', name: 'Helipad Airlock', x: 1910, y: 1140, width: 610, height: 480, floorColor: '#151D2B' }
  ],
  walls: [
    // Solid outer perimeter
    hWall('p14_top', 80, 2520, 80, 'SOLID'),
    hWall('p14_bot', 80, 2520, 1620, 'SOLID'),
    vWall('p14_left', 80, 80, 1620, 'SOLID'),
    vWall('p14_right', 2520, 80, 1620, 'SOLID'),

    // Horizontal divider y = 560 (160px doors at 305..465, 915..1075, 1525..1685, 2135..2295)
    // GLASS panels separate Bio-Med Lab & Greenhouse from Atrium Hub!
    hWall('p14_h560_1', 80, 305, 560, 'SOLID'),
    hWall('p14_h560_2', 465, 690, 560, 'SOLID'),
    hWall('p14_h560_3', 690, 915, 560, 'GLASS'),
    hWall('p14_h560_4', 1075, 1525, 560, 'GLASS'),
    hWall('p14_h560_5', 1685, 1910, 560, 'GLASS'),
    hWall('p14_h560_6', 1910, 2135, 560, 'SOLID'),
    hWall('p14_h560_7', 2295, 2520, 560, 'SOLID'),

    // Horizontal divider y = 1140 (160px doors at 305..465, 915..1075, 1525..1685, 2135..2295)
    // GLASS panels separate Cryo Sample Vault from Atrium Hub!
    hWall('p14_h1140_1', 80, 305, 1140, 'SOLID'),
    hWall('p14_h1140_2', 465, 690, 1140, 'SOLID'),
    hWall('p14_h1140_3', 690, 915, 1140, 'GLASS'),
    hWall('p14_h1140_4', 1075, 1300, 1140, 'GLASS'),
    hWall('p14_h1140_5', 1300, 1525, 1140, 'SOLID'),
    hWall('p14_h1140_6', 1685, 2135, 1140, 'SOLID'),
    hWall('p14_h1140_7', 2295, 2520, 1140, 'SOLID'),

    // Vertical divider x = 690 (160px doors at 240..400, 770..930, 1300..1460)
    vWall('p14_v690_1', 690, 80, 240, 'SOLID'),
    vWall('p14_v690_2', 690, 400, 560, 'SOLID'),
    vWall('p14_v690_3', 690, 560, 770, 'GLASS'),
    vWall('p14_v690_4', 690, 930, 1140, 'GLASS'),
    vWall('p14_v690_5', 690, 1140, 1300, 'SOLID'),
    vWall('p14_v690_6', 690, 1460, 1620, 'SOLID'),

    // Vertical divider x = 1300 (Row 0 Bio-Med <-> Greenhouse GLASS + Row 2 Cryo <-> Storage SOLID; open in Row 1 Atrium)
    vWall('p14_v1300_1', 1300, 80, 240, 'GLASS'),
    vWall('p14_v1300_2', 1300, 400, 560, 'GLASS'),
    vWall('p14_v1300_3', 1300, 1140, 1300, 'SOLID'),
    vWall('p14_v1300_4', 1300, 1460, 1620, 'SOLID'),

    // Vertical divider x = 1910 (160px doors at 240..400, 770..930, 1300..1460)
    vWall('p14_v1910_1', 1910, 80, 240, 'SOLID'),
    vWall('p14_v1910_2', 1910, 400, 560, 'SOLID'),
    vWall('p14_v1910_3', 1910, 560, 770, 'GLASS'),
    vWall('p14_v1910_4', 1910, 930, 1140, 'GLASS'),
    vWall('p14_v1910_5', 1910, 1140, 1300, 'SOLID'),
    vWall('p14_v1910_6', 1910, 1460, 1620, 'SOLID')
  ],
  spawnPoints: makeSpawnRing(1300, 850, 145),
  bellPos: { x: 1300, y: 850 },
  cctvDeskPos: { x: 2380, y: 850 },
  cctvCameras: [
    { id: 'cam_p14_atrium_n', name: 'North Glass Atrium', roomId: 'atrium_hub', x: 1300, y: 560, viewRadius: 400 },
    { id: 'cam_p14_atrium_s', name: 'South Glass Atrium', roomId: 'atrium_hub', x: 1300, y: 1140, viewRadius: 400 },
    { id: 'cam_p14_west', name: 'West Robotics Wing', roomId: 'robotics_bay', x: 690, y: 850, viewRadius: 380 },
    { id: 'cam_p14_east', name: 'East Radio Deck', roomId: 'radio_tower', x: 1910, y: 850, viewRadius: 380 }
  ],
  shafts: [
    { id: 'p14_sh_drone', roomId: 'drone_bay', x: 180, y: 180, linksTo: ['p14_sh_telem', 'p14_sh_solar'] },
    { id: 'p14_sh_telem', roomId: 'telemetry_station', x: 2410, y: 180, linksTo: ['p14_sh_drone', 'p14_sh_heli'] },
    { id: 'p14_sh_solar', roomId: 'solar_battery', x: 180, y: 1510, linksTo: ['p14_sh_drone', 'p14_sh_heli'] },
    { id: 'p14_sh_heli', roomId: 'helipad_airlock', x: 2410, y: 1510, linksTo: ['p14_sh_telem', 'p14_sh_solar'] },
    { id: 'p14_sh_green', roomId: 'greenhouse', x: 1800, y: 180, linksTo: ['p14_sh_cryo', 'p14_sh_robo'] },
    { id: 'p14_sh_robo', roomId: 'robotics_bay', x: 180, y: 1020, linksTo: ['p14_sh_green', 'p14_sh_cryo'] },
    { id: 'p14_sh_cryo', roomId: 'cryo_vault', x: 800, y: 1510, linksTo: ['p14_sh_green', 'p14_sh_robo'] }
  ],
  taskNodes: [
    { id: 't_p14_keycard', taskType: 'keycard_swipe', roomId: 'atrium_hub', x: 1120, y: 690, label: 'Atrium Access Swipe' },
    { id: 't_p14_cable_1', taskType: 'patch_wall_cables', roomId: 'drone_bay', x: 560, y: 180, step: 0, label: 'Drone Bay Cable Box' },
    { id: 't_p14_cable_2', taskType: 'patch_wall_cables', roomId: 'atrium_hub', x: 1740, y: 1020, step: 1, label: 'Atrium Cable Box' },
    { id: 't_p14_cable_3', taskType: 'patch_wall_cables', roomId: 'helipad_airlock', x: 2060, y: 1500, step: 2, label: 'Airlock Cable Box' },
    { id: 't_p14_shred', taskType: 'doc_shred', roomId: 'storage_vault', x: 1760, y: 1480, label: 'Shred Lab Logs' },
    { id: 't_p14_espresso', taskType: 'espresso_cal', roomId: 'greenhouse', x: 1460, y: 200, label: 'Botanical Brew Station' },
    { id: 't_p14_printer', taskType: 'printer_jam', roomId: 'telemetry_station', x: 2060, y: 190, label: 'Weather Plotter Jam' },
    { id: 't_p14_thermo', taskType: 'ac_thermostat', roomId: 'cryo_vault', x: 1160, y: 1500, label: 'Cryo Thermal Balance' },
    { id: 't_p14_mail', taskType: 'sort_mail', roomId: 'storage_vault', x: 1440, y: 1500, label: 'Sort Specimen Crates' },
    { id: 't_p14_vent', taskType: 'clean_vent_filter', roomId: 'greenhouse', x: 1760, y: 440, label: 'Clean Greenhouse Filter' },
    { id: 't_p14_radar', taskType: 'align_radar', roomId: 'radio_tower', x: 2340, y: 680, label: 'Align Rooftop Radar' },
    { id: 't_p14_backup_0', taskType: 'data_backup', roomId: 'telemetry_station', x: 2360, y: 420, step: 0, label: 'Download Weather Array' },
    { id: 't_p14_backup_1', taskType: 'data_backup', roomId: 'radio_tower', x: 2340, y: 1020, step: 1, label: 'Upload to Radio Tower' },
    { id: 't_p14_pin_0', taskType: 'reboot_code', roomId: 'biomed_lab', x: 1160, y: 190, step: 0, label: 'Read Lab Reboot PIN' },
    { id: 't_p14_pin_1', taskType: 'reboot_code', roomId: 'robotics_bay', x: 220, y: 700, step: 1, label: 'Robotics Terminal B PIN' },
    { id: 't_p14_supply_0', taskType: 'supply_delivery', roomId: 'helipad_airlock', x: 2360, y: 1260, step: 0, label: 'Pick Up Helipad Cargo' },
    { id: 't_p14_supply_1', taskType: 'supply_delivery', roomId: 'cryo_vault', x: 1160, y: 1260, step: 1, label: 'Deliver Cryo Samples' },
    { id: 't_p14_fuse', taskType: 'fuse_align', roomId: 'solar_battery', x: 220, y: 1280, label: 'Align Solar Array' },
    { id: 't_p14_server', taskType: 'server_ping', roomId: 'robotics_bay', x: 540, y: 1020, label: 'Robotics Core Ping' },
    { id: 't_p14_clinic', taskType: 'clinic_scan', roomId: 'biomed_lab', x: 840, y: 200, label: 'Bio-Med Visual Scan' }
  ],
  sabotageNodes: [
    { id: 'sab_p14_power', kind: 'power', roomId: 'solar_battery', x: 520, y: 1500, label: 'Solar Power Breakers' },
    { id: 'sab_p14_ma', kind: 'meltdown_a', roomId: 'drone_bay', x: 220, y: 420, label: 'Meltdown Scanner A' },
    { id: 'sab_p14_mb', kind: 'meltdown_b', roomId: 'radio_tower', x: 2080, y: 690, label: 'Meltdown Scanner B' }
  ],
  props: [
    // Circular Glass Atrium Hub
    { id: 'p14_atr_rug', kind: 'rug', x: 1120, y: 715, width: 360, height: 270, tall: false },
    { id: 'p14_bell', kind: 'bell', x: 1268, y: 818, width: 64, height: 64, tall: true },
    { id: 'p14_plant3', kind: 'plant', x: 732, y: 604, width: 36, height: 36, tall: true, solid: true },
    { id: 'p14_plant4', kind: 'plant', x: 1834, y: 604, width: 36, height: 36, tall: true, solid: true },
    { id: 'p14_plant5', kind: 'plant', x: 732, y: 1066, width: 36, height: 36, tall: true, solid: true },
    { id: 'p14_plant6', kind: 'plant', x: 1834, y: 1066, width: 36, height: 36, tall: true, solid: true },
    // Radio Tower Deck + CCTV Desk
    { id: 'p14_cctv_desk', kind: 'cctv_desk', x: 2410, y: 810, width: 78, height: 80, tall: true, solid: true },
    // Botanical Greenhouse
    { id: 'p14_bed1', kind: 'greenhouse_bed', x: 1350, y: 405, width: 130, height: 54, tall: true, solid: true },
    { id: 'p14_bed2', kind: 'greenhouse_bed', x: 1560, y: 116, width: 140, height: 52, tall: true, solid: true },
    { id: 'p14_plant1', kind: 'plant', x: 1834, y: 120, width: 38, height: 38, tall: true, solid: true },
    // Bio-Med Lab
    { id: 'p14_biomed_table', kind: 'table', x: 960, y: 116, width: 125, height: 48, tall: false, solid: true },
    { id: 'p14_biomed_pod', kind: 'cryo_pod', x: 726, y: 410, width: 52, height: 84, tall: true, solid: true },
    // Drone Bay
    { id: 'p14_drone_crate', kind: 'crate', x: 330, y: 116, width: 72, height: 54, tall: true, solid: true },
    { id: 'p14_drone_cables', kind: 'cables', x: 160, y: 420, width: 160, height: 22, tall: false },
    // Robotics Maintenance Bay
    { id: 'p14_robo_console', kind: 'console', x: 114, y: 815, width: 54, height: 74, tall: true, solid: true },
    { id: 'p14_robo_lock', kind: 'lockers', x: 520, y: 604, width: 110, height: 42, tall: true, solid: true },
    // Telemetry & Weather Station
    { id: 'p14_rack1', kind: 'server_rack', x: 2150, y: 116, width: 92, height: 42, tall: true, solid: true },
    { id: 'p14_rack2', kind: 'server_rack', x: 2260, y: 116, width: 92, height: 42, tall: true, solid: true },
    // Solar Battery Room
    { id: 'p14_solar1', kind: 'solar_panel', x: 120, y: 1180, width: 130, height: 48, tall: true, solid: true },
    { id: 'p14_solar2', kind: 'solar_panel', x: 480, y: 1180, width: 130, height: 48, tall: true, solid: true },
    // Cryo Sample Vault
    { id: 'p14_cryo_pod1', kind: 'cryo_pod', x: 736, y: 1210, width: 52, height: 84, tall: true, solid: true },
    { id: 'p14_cryo_pod2', kind: 'cryo_pod', x: 806, y: 1210, width: 52, height: 84, tall: true, solid: true },
    // Storage Vault
    { id: 'p14_stor_crate', kind: 'crate', x: 1730, y: 1200, width: 68, height: 56, tall: true, solid: true },
    { id: 'p14_stor_crate2', kind: 'crate', x: 1808, y: 1208, width: 56, height: 50, tall: true, solid: true },
    // Helipad Airlock: Painted Helipad H circle on floor!
    { id: 'p14_helipad', kind: 'helipad_pad', x: 2090, y: 1265, width: 250, height: 220, tall: false }
  ],
  botWaypoints: [
    // Row 0
    { id: 'p14_w_drn', roomId: 'drone_bay', x: 385, y: 320, neighbors: ['p14_w_bio', 'p14_w_rob'] },
    { id: 'p14_w_bio', roomId: 'biomed_lab', x: 995, y: 320, neighbors: ['p14_w_drn', 'p14_w_grn', 'p14_w_atw'] },
    { id: 'p14_w_grn', roomId: 'greenhouse', x: 1605, y: 320, neighbors: ['p14_w_bio', 'p14_w_tel', 'p14_w_ate'] },
    { id: 'p14_w_tel', roomId: 'telemetry_station', x: 2215, y: 320, neighbors: ['p14_w_grn', 'p14_w_rad'] },
    // Row 1
    { id: 'p14_w_rob', roomId: 'robotics_bay', x: 385, y: 850, neighbors: ['p14_w_drn', 'p14_w_atw', 'p14_w_sol'] },
    { id: 'p14_w_atw', roomId: 'atrium_hub', x: 995, y: 850, neighbors: ['p14_w_bio', 'p14_w_rob', 'p14_w_ate', 'p14_w_cry'] },
    { id: 'p14_w_ate', roomId: 'atrium_hub', x: 1605, y: 850, neighbors: ['p14_w_grn', 'p14_w_atw', 'p14_w_rad', 'p14_w_str'] },
    { id: 'p14_w_rad', roomId: 'radio_tower', x: 2215, y: 850, neighbors: ['p14_w_tel', 'p14_w_ate', 'p14_w_hel'] },
    // Row 2
    { id: 'p14_w_sol', roomId: 'solar_battery', x: 385, y: 1380, neighbors: ['p14_w_rob', 'p14_w_cry'] },
    { id: 'p14_w_cry', roomId: 'cryo_vault', x: 995, y: 1380, neighbors: ['p14_w_sol', 'p14_w_atw', 'p14_w_str'] },
    { id: 'p14_w_str', roomId: 'storage_vault', x: 1605, y: 1380, neighbors: ['p14_w_cry', 'p14_w_ate', 'p14_w_hel'] },
    { id: 'p14_w_hel', roomId: 'helipad_airlock', x: 2215, y: 1380, neighbors: ['p14_w_str', 'p14_w_rad'] }
  ]
};
