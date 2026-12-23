import type { ArenaBlueprint, WallSegment } from '../types.js';

function hWall(id: string, x1: number, x2: number, y: number): WallSegment {
  return { id, x1, y1: y, x2, y2: y, kind: 'SOLID' };
}

function vWall(id: string, x: number, y1: number, y2: number): WallSegment {
  return { id, x1: x, y1, x2: x, y2, kind: 'SOLID' };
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
 * Map 1: Basement B2 — Archive Vault (Small — 8 Rooms, 1800x1200, Solid Walls, 3 CCTV, Zero Dead Ends).
 * Every room connects via >= 2 wide 120px doorways forming continuous perimeter & hub loops.
 */
export const BASEMENT_B2_MAP: ArenaBlueprint = {
  id: 'basement_b2',
  name: 'Basement B2 — Archive Vault',
  width: 1800,
  height: 1200,
  rooms: [
    { id: 'cold_storage', name: 'Cold Storage Vault', x: 60, y: 60, width: 500, height: 340, floorColor: '#131D2E' },
    { id: 'evidence_darkroom', name: 'Evidence Darkroom', x: 560, y: 60, width: 680, height: 340, floorColor: '#161B2C' },
    { id: 'server_closet', name: 'Backup Server Closet', x: 1240, y: 60, width: 500, height: 340, floorColor: '#12202E' },
    { id: 'boiler_fuse', name: 'Boiler & Fuse Bay', x: 60, y: 400, width: 500, height: 400, floorColor: '#1B1A26' },
    { id: 'dispatch_hub', name: 'Dispatch Hub', x: 560, y: 400, width: 680, height: 400, floorColor: '#182234' },
    { id: 'shredding_mail', name: 'Shredding & Mail Intake', x: 1240, y: 400, width: 500, height: 400, floorColor: '#171E2E' },
    { id: 'pump_hazmat', name: 'Pump & Hazmat Locker', x: 60, y: 800, width: 840, height: 340, floorColor: '#141D28' },
    { id: 'freight_elevator', name: 'Freight Elevator Bay', x: 900, y: 800, width: 840, height: 340, floorColor: '#151C2B' }
  ],
  walls: [
    // Outer solid perimeter (60,60) -> (1740,1140)
    hWall('p_top', 60, 1740, 60),
    hWall('p_bottom', 60, 1740, 1140),
    vWall('p_left', 60, 60, 1140),
    vWall('p_right', 1740, 60, 1140),

    // Horizontal divider y = 400 (doors: 250..370, 840..960, 1430..1550)
    hWall('h400_1', 60, 250, 400),
    hWall('h400_2', 370, 840, 400),
    hWall('h400_3', 960, 1430, 400),
    hWall('h400_4', 1550, 1740, 400),

    // Horizontal divider y = 800 (doors: 250..370, 680..800, 1000..1120, 1430..1550)
    hWall('h800_1', 60, 250, 800),
    hWall('h800_2', 370, 680, 800),
    hWall('h800_3', 800, 1000, 800),
    hWall('h800_4', 1120, 1430, 800),
    hWall('h800_5', 1550, 1740, 800),

    // Vertical divider x = 560 (y = 60..800; doors: 170..290, 540..660)
    vWall('v560_1', 560, 60, 170),
    vWall('v560_2', 560, 290, 540),
    vWall('v560_3', 560, 660, 800),

    // Vertical divider x = 1240 (y = 60..800; doors: 170..290, 540..660)
    vWall('v1240_1', 1240, 60, 170),
    vWall('v1240_2', 1240, 290, 540),
    vWall('v1240_3', 1240, 660, 800),

    // Vertical divider x = 900 (y = 800..1140; door: 910..1030)
    vWall('v900_1', 900, 800, 910),
    vWall('v900_2', 900, 1030, 1140)
  ],
  spawnPoints: makeSpawnRing(900, 600, 128),
  bellPos: { x: 900, y: 600 },
  cctvDeskPos: { x: 1625, y: 600 },
  cctvCameras: [
    { id: 'cam_north', name: 'North Junction', roomId: 'evidence_darkroom', x: 900, y: 390, viewRadius: 340 },
    { id: 'cam_west', name: 'West Junction', roomId: 'boiler_fuse', x: 560, y: 600, viewRadius: 340 },
    { id: 'cam_south', name: 'Freight Corridor', roomId: 'freight_elevator', x: 960, y: 940, viewRadius: 360 }
  ],
  shafts: [
    { id: 'sh_cold', roomId: 'cold_storage', x: 130, y: 130, linksTo: ['sh_server', 'sh_pump'] },
    { id: 'sh_server', roomId: 'server_closet', x: 1660, y: 130, linksTo: ['sh_cold', 'sh_freight'] },
    { id: 'sh_pump', roomId: 'pump_hazmat', x: 150, y: 1060, linksTo: ['sh_cold', 'sh_freight'] },
    { id: 'sh_freight', roomId: 'freight_elevator', x: 1650, y: 1060, linksTo: ['sh_server', 'sh_pump'] }
  ],
  taskNodes: [
    { id: 't_b2_keycard', taskType: 'keycard_swipe', roomId: 'dispatch_hub', x: 640, y: 455, label: 'Keycard Swipe' },
    { id: 't_b2_cable_1', taskType: 'patch_wall_cables', roomId: 'cold_storage', x: 420, y: 330, step: 0, label: 'Cold Vault Cable Box' },
    { id: 't_b2_cable_2', taskType: 'patch_wall_cables', roomId: 'evidence_darkroom', x: 1100, y: 330, step: 1, label: 'Darkroom Cable Box' },
    { id: 't_b2_cable_3', taskType: 'patch_wall_cables', roomId: 'freight_elevator', x: 1100, y: 1080, step: 2, label: 'Freight Cable Box' },
    { id: 't_b2_shred', taskType: 'doc_shred', roomId: 'shredding_mail', x: 1350, y: 465, label: 'Shred Confidential Files' },
    { id: 't_b2_espresso', taskType: 'espresso_cal', roomId: 'dispatch_hub', x: 1170, y: 460, label: 'Dispatch Coffee Station' },
    { id: 't_b2_printer', taskType: 'printer_jam', roomId: 'shredding_mail', x: 1480, y: 720, label: 'Mail Room Printer' },
    { id: 't_b2_thermo', taskType: 'ac_thermostat', roomId: 'boiler_fuse', x: 460, y: 720, label: 'Boiler Thermostat' },
    { id: 't_b2_mail', taskType: 'sort_mail', roomId: 'shredding_mail', x: 1350, y: 730, label: 'Sort Mail Intake' },
    { id: 't_b2_vent', taskType: 'clean_vent_filter', roomId: 'pump_hazmat', x: 470, y: 990, label: 'Clean Vent Filter' },
    { id: 't_b2_radar', taskType: 'align_radar', roomId: 'pump_hazmat', x: 760, y: 1080, label: 'Hazmat Radio Mast' },
    { id: 't_b2_backup', taskType: 'data_backup', roomId: 'evidence_darkroom', x: 740, y: 140, step: 0, label: 'Download Archive Data' },
    { id: 't_b2_upload', taskType: 'data_backup', roomId: 'server_closet', x: 1320, y: 330, step: 1, label: 'Upload to Backup Server' },
    { id: 't_b2_pin_read', taskType: 'reboot_code', roomId: 'evidence_darkroom', x: 1150, y: 140, step: 0, label: 'Read Reboot PIN' },
    { id: 't_b2_pin_enter', taskType: 'reboot_code', roomId: 'freight_elevator', x: 1500, y: 870, step: 1, label: 'Terminal B: Enter PIN' },
    { id: 't_b2_delivery', taskType: 'supply_delivery', roomId: 'cold_storage', x: 310, y: 145, step: 0, label: 'Pick Up Cold Vault Crate' },
    { id: 't_b2_dropoff', taskType: 'supply_delivery', roomId: 'freight_elevator', x: 1200, y: 900, step: 1, label: 'Freight Dropoff Dock' },
    { id: 't_b2_fuse', taskType: 'fuse_align', roomId: 'boiler_fuse', x: 145, y: 590, label: 'Align Fuse Strip' },
    { id: 't_b2_server', taskType: 'server_ping', roomId: 'server_closet', x: 1540, y: 200, label: 'Backup Server Ping' }
  ],
  sabotageNodes: [
    { id: 'sab_b2_power', kind: 'power', roomId: 'boiler_fuse', x: 155, y: 475, label: 'Power Breakers' },
    { id: 'sab_b2_ma', kind: 'meltdown_a', roomId: 'server_closet', x: 1620, y: 245, label: 'Meltdown Scanner A' },
    { id: 'sab_b2_mb', kind: 'meltdown_b', roomId: 'shredding_mail', x: 1620, y: 495, label: 'Meltdown Scanner B' }
  ],
  props: [
    // Dispatch Hub: Grand oval conference table + emergency bell + corner plants
    { id: 'b2_hub_rug', kind: 'rug', x: 730, y: 495, width: 340, height: 210, tall: false },
    { id: 'b2_conf', kind: 'conference_table', x: 842, y: 554, width: 116, height: 92, tall: false, solid: true },
    { id: 'b2_bell', kind: 'bell', x: 868, y: 568, width: 64, height: 64, tall: true },
    { id: 'b2_hub_plant_nw', kind: 'plant', x: 584, y: 422, width: 34, height: 34, tall: true, solid: true },
    { id: 'b2_hub_plant_se', kind: 'plant', x: 1184, y: 742, width: 34, height: 34, tall: true, solid: true },
    // Cold Storage Vault
    { id: 'b2_cryo_1', kind: 'cryo_pod', x: 88, y: 268, width: 52, height: 84, tall: true, solid: true },
    { id: 'b2_crate1', kind: 'crate', x: 162, y: 298, width: 58, height: 52, tall: true, solid: true },
    // Evidence Darkroom
    { id: 'b2_cab_evid', kind: 'filing_cabinet', x: 586, y: 88, width: 46, height: 86, tall: true, solid: true },
    { id: 'b2_table1', kind: 'table', x: 825, y: 92, width: 150, height: 50, tall: false, solid: true },
    // Backup Server Closet
    { id: 'b2_srv_cables', kind: 'cables', x: 1380, y: 152, width: 220, height: 28, tall: false },
    { id: 'b2_rack1', kind: 'server_rack', x: 1350, y: 92, width: 92, height: 42, tall: true, solid: true },
    { id: 'b2_rack2', kind: 'server_rack', x: 1470, y: 92, width: 92, height: 42, tall: true, solid: true },
    // Boiler & Fuse Bay
    { id: 'b2_boiler_cables', kind: 'cables', x: 145, y: 635, width: 140, height: 22, tall: false },
    { id: 'b2_console', kind: 'console', x: 82, y: 555, width: 44, height: 74, tall: true, solid: true },
    { id: 'b2_boiler_lock', kind: 'lockers', x: 84, y: 678, width: 46, height: 92, tall: true, solid: true },
    // Shredding & Mail Intake + Mini CCTV Desk
    { id: 'b2_cctv_desk', kind: 'cctv_desk', x: 1648, y: 560, width: 68, height: 80, tall: true, solid: true },
    { id: 'b2_mail_cab', kind: 'filing_cabinet', x: 1662, y: 680, width: 48, height: 86, tall: true, solid: true },
    // Pump & Hazmat Locker
    { id: 'b2_haz_lock', kind: 'lockers', x: 520, y: 826, width: 106, height: 42, tall: true, solid: true },
    { id: 'b2_haz_crate', kind: 'crate', x: 88, y: 836, width: 62, height: 52, tall: true, solid: true },
    // Freight Elevator Bay
    { id: 'b2_freight_cables', kind: 'cables', x: 1240, y: 1050, width: 180, height: 24, tall: false },
    { id: 'b2_crate2', kind: 'crate', x: 1320, y: 1040, width: 64, height: 54, tall: true, solid: true },
    { id: 'b2_crate3', kind: 'crate', x: 1396, y: 1044, width: 54, height: 48, tall: true, solid: true }
  ],
  botWaypoints: [
    { id: 'wp_cold', roomId: 'cold_storage', x: 310, y: 230, neighbors: ['wp_evid', 'wp_boiler'] },
    { id: 'wp_evid', roomId: 'evidence_darkroom', x: 900, y: 230, neighbors: ['wp_cold', 'wp_server', 'wp_hub_n'] },
    { id: 'wp_server', roomId: 'server_closet', x: 1490, y: 230, neighbors: ['wp_evid', 'wp_shred'] },
    { id: 'wp_boiler', roomId: 'boiler_fuse', x: 310, y: 600, neighbors: ['wp_cold', 'wp_hub_w', 'wp_pump_w'] },
    { id: 'wp_hub_n', roomId: 'dispatch_hub', x: 900, y: 470, neighbors: ['wp_evid', 'wp_hub_w', 'wp_hub_e'] },
    { id: 'wp_hub_w', roomId: 'dispatch_hub', x: 740, y: 600, neighbors: ['wp_boiler', 'wp_hub_n', 'wp_pump_e'] },
    { id: 'wp_hub_e', roomId: 'dispatch_hub', x: 1060, y: 600, neighbors: ['wp_shred', 'wp_hub_n', 'wp_freight_n'] },
    { id: 'wp_shred', roomId: 'shredding_mail', x: 1490, y: 600, neighbors: ['wp_server', 'wp_hub_e', 'wp_freight_e'] },
    { id: 'wp_pump_w', roomId: 'pump_hazmat', x: 310, y: 965, neighbors: ['wp_boiler', 'wp_pump_e'] },
    { id: 'wp_pump_e', roomId: 'pump_hazmat', x: 740, y: 965, neighbors: ['wp_pump_w', 'wp_hub_w', 'wp_freight_n'] },
    { id: 'wp_freight_n', roomId: 'freight_elevator', x: 1060, y: 965, neighbors: ['wp_pump_e', 'wp_hub_e', 'wp_freight_e'] },
    { id: 'wp_freight_e', roomId: 'freight_elevator', x: 1490, y: 965, neighbors: ['wp_freight_n', 'wp_shred'] }
  ]
};
