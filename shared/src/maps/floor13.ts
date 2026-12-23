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
 * Map 3: Floor 13 — Corporate Wing (Large — 12 Rooms, 2800x1800, >=160px Doorways, Solid Walls, 4 CCTV).
 * Zero dead-end loops across a 4x3 interconnected executive floorplate.
 */
export const FLOOR_13_MAP: ArenaBlueprint = {
  id: 'floor13',
  name: 'Floor 13 — Corporate Wing',
  width: 2800,
  height: 1800,
  rooms: [
    // Row 0 (y = 80..620)
    { id: 'server_room', name: 'Server Room', x: 80, y: 80, width: 660, height: 540, floorColor: '#12202E' },
    { id: 'wellness_clinic', name: 'First-Aid Wellness Clinic', x: 740, y: 80, width: 660, height: 540, floorColor: '#14242E' },
    { id: 'hr_records', name: 'HR Personnel Records', x: 1400, y: 80, width: 660, height: 540, floorColor: '#181E2E' },
    { id: 'breakroom', name: 'Breakroom', x: 2060, y: 80, width: 660, height: 540, floorColor: '#1A2130' },
    // Row 1 (y = 620..1180)
    { id: 'generator_room', name: 'Generator Room', x: 80, y: 620, width: 660, height: 560, floorColor: '#1B1A26' },
    { id: 'boardroom', name: 'Boardroom', x: 740, y: 620, width: 660, height: 560, floorColor: '#182438' },
    { id: 'open_desks', name: 'Open Desks', x: 1400, y: 620, width: 660, height: 560, floorColor: '#151E2E' },
    { id: 'exec_lounge', name: 'Executive Lounge', x: 2060, y: 620, width: 660, height: 560, floorColor: '#1A1C2F' },
    // Row 2 (y = 1180..1720)
    { id: 'mail_room', name: 'Mail Room', x: 80, y: 1180, width: 660, height: 540, floorColor: '#151C2B' },
    { id: 'print_copy', name: 'Print & Copy Center', x: 740, y: 1180, width: 660, height: 540, floorColor: '#171E2E' },
    { id: 'it_helpdesk', name: 'IT Helpdesk Lab', x: 1400, y: 1180, width: 660, height: 540, floorColor: '#132030' },
    { id: 'security_desk', name: 'Security Desk', x: 2060, y: 1180, width: 660, height: 540, floorColor: '#131D2E' }
  ],
  walls: [
    // Solid outer perimeter
    hWall('f13_top', 80, 2720, 80),
    hWall('f13_bot', 80, 2720, 1720),
    vWall('f13_left', 80, 80, 1720),
    vWall('f13_right', 2720, 80, 1720),

    // Horizontal divider y = 620 (160px doors at 330..490, 990..1150, 1650..1810, 2310..2470)
    hWall('f13_h620_1', 80, 330, 620),
    hWall('f13_h620_2', 490, 990, 620),
    hWall('f13_h620_3', 1150, 1650, 620),
    hWall('f13_h620_4', 1810, 2310, 620),
    hWall('f13_h620_5', 2470, 2720, 620),

    // Horizontal divider y = 1180 (160px doors at 330..490, 990..1150, 1650..1810, 2310..2470)
    hWall('f13_h1180_1', 80, 330, 1180),
    hWall('f13_h1180_2', 490, 990, 1180),
    hWall('f13_h1180_3', 1150, 1650, 1180),
    hWall('f13_h1180_4', 1810, 2310, 1180),
    hWall('f13_h1180_5', 2470, 2720, 1180),

    // Vertical divider x = 740 (160px doors at 270..430, 820..980, 1370..1530)
    vWall('f13_v740_1', 740, 80, 270),
    vWall('f13_v740_2', 740, 430, 820),
    vWall('f13_v740_3', 740, 980, 1370),
    vWall('f13_v740_4', 740, 1530, 1720),

    // Vertical divider x = 1400 (160px doors at 270..430, 820..980, 1370..1530)
    vWall('f13_v1400_1', 1400, 80, 270),
    vWall('f13_v1400_2', 1400, 430, 820),
    vWall('f13_v1400_3', 1400, 980, 1370),
    vWall('f13_v1400_4', 1400, 1530, 1720),

    // Vertical divider x = 2060 (160px doors at 270..430, 820..980, 1370..1530)
    vWall('f13_v2060_1', 2060, 80, 270),
    vWall('f13_v2060_2', 2060, 430, 820),
    vWall('f13_v2060_3', 2060, 980, 1370),
    vWall('f13_v2060_4', 2060, 1530, 1720)
  ],
  spawnPoints: makeSpawnRing(1070, 900, 145),
  bellPos: { x: 1070, y: 900 },
  cctvDeskPos: { x: 2560, y: 1450 },
  cctvCameras: [
    { id: 'cam_f13_nw', name: 'North-West Wing', roomId: 'server_room', x: 740, y: 350, viewRadius: 380 },
    { id: 'cam_f13_ne', name: 'North-East Wing', roomId: 'hr_records', x: 2060, y: 350, viewRadius: 380 },
    { id: 'cam_f13_center', name: 'Central Executive Hall', roomId: 'boardroom', x: 1400, y: 900, viewRadius: 390 },
    { id: 'cam_f13_sw', name: 'South-West Corridor', roomId: 'mail_room', x: 740, y: 1450, viewRadius: 380 }
  ],
  shafts: [
    { id: 'f13_sh_server', roomId: 'server_room', x: 180, y: 180, linksTo: ['f13_sh_break', 'f13_sh_mail'] },
    { id: 'f13_sh_break', roomId: 'breakroom', x: 2600, y: 180, linksTo: ['f13_sh_server', 'f13_sh_sec'] },
    { id: 'f13_sh_mail', roomId: 'mail_room', x: 180, y: 1620, linksTo: ['f13_sh_server', 'f13_sh_sec'] },
    { id: 'f13_sh_sec', roomId: 'security_desk', x: 2600, y: 1620, linksTo: ['f13_sh_break', 'f13_sh_mail'] },
    { id: 'f13_sh_clinic', roomId: 'wellness_clinic', x: 1290, y: 180, linksTo: ['f13_sh_helpdesk', 'f13_sh_gen'] },
    { id: 'f13_sh_gen', roomId: 'generator_room', x: 180, y: 1070, linksTo: ['f13_sh_clinic', 'f13_sh_helpdesk'] },
    { id: 'f13_sh_helpdesk', roomId: 'it_helpdesk', x: 1940, y: 1620, linksTo: ['f13_sh_clinic', 'f13_sh_gen'] }
  ],
  taskNodes: [
    { id: 't_f13_keycard', taskType: 'keycard_swipe', roomId: 'boardroom', x: 860, y: 720, label: 'Boardroom Keycard Swipe' },
    { id: 't_f13_cable_1', taskType: 'patch_wall_cables', roomId: 'server_room', x: 580, y: 190, step: 0, label: 'Server Wall Cable Box' },
    { id: 't_f13_cable_2', taskType: 'patch_wall_cables', roomId: 'open_desks', x: 1900, y: 740, step: 1, label: 'Open Desks Cable Box' },
    { id: 't_f13_cable_3', taskType: 'patch_wall_cables', roomId: 'it_helpdesk', x: 1560, y: 1600, step: 2, label: 'IT Lab Cable Box' },
    { id: 't_f13_shred', taskType: 'doc_shred', roomId: 'hr_records', x: 1560, y: 200, label: 'Shred HR Dossiers' },
    { id: 't_f13_espresso', taskType: 'espresso_cal', roomId: 'breakroom', x: 2540, y: 260, label: 'Breakroom Espresso Bar' },
    { id: 't_f13_printer', taskType: 'printer_jam', roomId: 'print_copy', x: 920, y: 1580, label: 'Clear Copy Jam' },
    { id: 't_f13_thermo', taskType: 'ac_thermostat', roomId: 'exec_lounge', x: 2540, y: 760, label: 'Executive Thermostat' },
    { id: 't_f13_mail', taskType: 'sort_mail', roomId: 'mail_room', x: 540, y: 1580, label: 'Sort Corporate Mail' },
    { id: 't_f13_vent', taskType: 'clean_vent_filter', roomId: 'generator_room', x: 560, y: 1040, label: 'Clean Generator Intake' },
    { id: 't_f13_radar', taskType: 'align_radar', roomId: 'security_desk', x: 2220, y: 1600, label: 'Align Security Transceiver' },
    { id: 't_f13_backup_0', taskType: 'data_backup', roomId: 'open_desks', x: 1560, y: 1040, step: 0, label: 'Download Workstations' },
    { id: 't_f13_backup_1', taskType: 'data_backup', roomId: 'server_room', x: 560, y: 500, step: 1, label: 'Upload to Mainframe' },
    { id: 't_f13_pin_0', taskType: 'reboot_code', roomId: 'hr_records', x: 1900, y: 220, step: 0, label: 'Read Reboot PIN' },
    { id: 't_f13_pin_1', taskType: 'reboot_code', roomId: 'it_helpdesk', x: 1900, y: 1300, step: 1, label: 'Helpdesk Terminal B PIN' },
    { id: 't_f13_supply_0', taskType: 'supply_delivery', roomId: 'mail_room', x: 220, y: 1320, step: 0, label: 'Pick Up Office Supplies' },
    { id: 't_f13_supply_1', taskType: 'supply_delivery', roomId: 'exec_lounge', x: 2220, y: 1040, step: 1, label: 'Deliver to Executive Lounge' },
    { id: 't_f13_fuse', taskType: 'fuse_align', roomId: 'generator_room', x: 220, y: 760, label: 'Align Generator Fuses' },
    { id: 't_f13_server', taskType: 'server_ping', roomId: 'server_room', x: 240, y: 480, label: 'Core Server Ping' },
    { id: 't_f13_clinic', taskType: 'clinic_scan', roomId: 'wellness_clinic', x: 960, y: 220, label: 'Wellness Bio-Scan' }
  ],
  sabotageNodes: [
    { id: 'sab_f13_power', kind: 'power', roomId: 'generator_room', x: 220, y: 900, label: 'Main Power Breakers' },
    { id: 'sab_f13_ma', kind: 'meltdown_a', roomId: 'server_room', x: 380, y: 190, label: 'Meltdown Scanner A' },
    { id: 'sab_f13_mb', kind: 'meltdown_b', roomId: 'security_desk', x: 2560, y: 1290, label: 'Meltdown Scanner B' }
  ],
  props: [
    // Boardroom: plush rug + oval bell pedestal + corner plants
    { id: 'f13_brd_rug', kind: 'rug', x: 890, y: 775, width: 360, height: 250, tall: false },
    { id: 'f13_bell', kind: 'bell', x: 1038, y: 868, width: 64, height: 64, tall: true },
    { id: 'f13_brd_plant1', kind: 'plant', x: 775, y: 655, width: 36, height: 36, tall: true, solid: true },
    { id: 'f13_brd_plant2', kind: 'plant', x: 1328, y: 1110, width: 36, height: 36, tall: true, solid: true },
    // Security Desk
    { id: 'f13_cctv_desk', kind: 'cctv_desk', x: 2600, y: 1410, width: 82, height: 80, tall: true, solid: true },
    { id: 'f13_sec_lock', kind: 'lockers', x: 2096, y: 1216, width: 110, height: 42, tall: true, solid: true },
    // Server Room
    { id: 'f13_srv_cables', kind: 'cables', x: 240, y: 300, width: 140, height: 30, tall: false },
    { id: 'f13_rack1', kind: 'server_rack', x: 114, y: 224, width: 92, height: 42, tall: true, solid: true },
    { id: 'f13_rack2', kind: 'server_rack', x: 114, y: 394, width: 92, height: 42, tall: true, solid: true },
    // First-Aid Wellness Clinic
    { id: 'f13_clinic_bed', kind: 'table', x: 1110, y: 120, width: 118, height: 50, tall: false, solid: true },
    { id: 'f13_clinic_cab', kind: 'filing_cabinet', x: 776, y: 120, width: 48, height: 84, tall: true, solid: true },
    // HR Personnel Records
    { id: 'f13_hr_desk', kind: 'desk', x: 1660, y: 116, width: 148, height: 46, tall: true, solid: true },
    { id: 'f13_hr_cab', kind: 'filing_cabinet', x: 1435, y: 470, width: 48, height: 96, tall: true, solid: true },
    // Breakroom
    { id: 'f13_break_vend', kind: 'vending', x: 2620, y: 460, width: 62, height: 54, tall: true, solid: true },
    { id: 'f13_break_table', kind: 'table', x: 2140, y: 460, width: 148, height: 56, tall: false, solid: true },
    // Open Desks
    { id: 'f13_open_desk1', kind: 'desk', x: 1480, y: 690, width: 132, height: 46, tall: true, solid: true },
    { id: 'f13_open_desk2', kind: 'desk', x: 1840, y: 1030, width: 132, height: 46, tall: true, solid: true },
    // Executive Lounge
    { id: 'f13_lounge_rug', kind: 'rug', x: 2230, y: 760, width: 320, height: 280, tall: false },
    { id: 'f13_lounge_plant', kind: 'plant', x: 2640, y: 1104, width: 36, height: 36, tall: true, solid: true },
    { id: 'f13_lounge_table', kind: 'conference_table', x: 2130, y: 668, width: 118, height: 62, tall: false, solid: true },
    // Generator Room
    { id: 'f13_gen_cables', kind: 'cables', x: 190, y: 890, width: 180, height: 24, tall: false },
    { id: 'f13_gen_console', kind: 'console', x: 114, y: 860, width: 54, height: 74, tall: true, solid: true },
    { id: 'f13_gen_lock', kind: 'lockers', x: 540, y: 656, width: 110, height: 42, tall: true, solid: true },
    // Mail Room
    { id: 'f13_mail_crate', kind: 'crate', x: 120, y: 1510, width: 68, height: 56, tall: true, solid: true },
    { id: 'f13_mail_crate2', kind: 'crate', x: 200, y: 1520, width: 58, height: 50, tall: true, solid: true },
    // Print & Copy Center
    { id: 'f13_print_desk', kind: 'desk', x: 1170, y: 1570, width: 140, height: 48, tall: true, solid: true },
    // IT Helpdesk Lab
    { id: 'f13_it_rack', kind: 'server_rack', x: 1450, y: 1220, width: 92, height: 42, tall: true, solid: true }
  ],
  botWaypoints: [
    // Row 0
    { id: 'f13_w_srv', roomId: 'server_room', x: 410, y: 350, neighbors: ['f13_w_cli', 'f13_w_gen'] },
    { id: 'f13_w_cli', roomId: 'wellness_clinic', x: 1070, y: 350, neighbors: ['f13_w_srv', 'f13_w_hr', 'f13_w_brd'] },
    { id: 'f13_w_hr', roomId: 'hr_records', x: 1730, y: 350, neighbors: ['f13_w_cli', 'f13_w_brk', 'f13_w_opn'] },
    { id: 'f13_w_brk', roomId: 'breakroom', x: 2390, y: 350, neighbors: ['f13_w_hr', 'f13_w_lng'] },
    // Row 1
    { id: 'f13_w_gen', roomId: 'generator_room', x: 410, y: 900, neighbors: ['f13_w_srv', 'f13_w_brd', 'f13_w_mal'] },
    { id: 'f13_w_brd', roomId: 'boardroom', x: 1070, y: 900, neighbors: ['f13_w_cli', 'f13_w_gen', 'f13_w_opn', 'f13_w_prt'] },
    { id: 'f13_w_opn', roomId: 'open_desks', x: 1730, y: 900, neighbors: ['f13_w_hr', 'f13_w_brd', 'f13_w_lng', 'f13_w_it'] },
    { id: 'f13_w_lng', roomId: 'exec_lounge', x: 2390, y: 900, neighbors: ['f13_w_brk', 'f13_w_opn', 'f13_w_sec'] },
    // Row 2
    { id: 'f13_w_mal', roomId: 'mail_room', x: 410, y: 1450, neighbors: ['f13_w_gen', 'f13_w_prt'] },
    { id: 'f13_w_prt', roomId: 'print_copy', x: 1070, y: 1450, neighbors: ['f13_w_mal', 'f13_w_brd', 'f13_w_it'] },
    { id: 'f13_w_it', roomId: 'it_helpdesk', x: 1730, y: 1450, neighbors: ['f13_w_prt', 'f13_w_opn', 'f13_w_sec'] },
    { id: 'f13_w_sec', roomId: 'security_desk', x: 2390, y: 1450, neighbors: ['f13_w_it', 'f13_w_lng'] }
  ]
};
