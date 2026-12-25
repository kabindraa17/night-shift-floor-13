import type { MapCatalogMeta } from './catalog.js';
import type { ArenaBlueprint, WallKind, WallSegment } from '../types.js';

/** A door opening along a wall line: [start, end] on the line's axis. */
type Gap = readonly [number, number];

/** One straight wall line, split wherever a doorway interrupts it. `at` is y for 'h' lines and x for 'v' lines. */
function wallLine(
  id: string,
  axis: 'h' | 'v',
  at: number,
  from: number,
  to: number,
  gaps: readonly Gap[] = [],
  kind: WallKind = 'SOLID'
): WallSegment[] {
  const starts = [from, ...gaps.map(g => g[1])];
  const ends = [...gaps.map(g => g[0]), to];
  return starts.map((s, i) =>
    axis === 'h'
      ? { id: `${id}_${i}`, x1: s, y1: at, x2: ends[i], y2: at, kind }
      : { id: `${id}_${i}`, x1: at, y1: s, x2: at, y2: ends[i], kind }
  );
}

function makeSpawnRing(cx: number, cy: number, radius: number): { x: number; y: number }[] {
  return Array.from({ length: 12 }, (_, i) => {
    const a = (i / 12) * Math.PI * 2;
    return { x: Math.round(cx + Math.cos(a) * radius), y: Math.round(cy + Math.sin(a) * radius) };
  });
}

/**
 * Map 1: Basement B2 — Archive Vault (small, 10 rooms).
 * A ring corridor wraps the Dispatch Hub; an outer loop of vaults, plant rooms and service
 * tunnels runs around it. The holding cell, darkroom and fuse nook are the risky corners.
 */
export const BASEMENT_B2_MAP: ArenaBlueprint = {
  id: 'basement_b2',
  name: 'Basement B2 — Archive Vault',
  theme: 'archive',
  width: 1960,
  height: 1400,
  rooms: [
    // Core
    { id: 'dispatch_hub', name: 'Dispatch Hub', x: 740, y: 520, width: 460, height: 320, floorColor: '#1C2A40', floor: 'terrazzo', accent: '#22D3EE' },
    { id: 'ring_north', name: 'Ring Corridor North', x: 620, y: 400, width: 700, height: 120, floorColor: '#161D2B', floor: 'concrete', accent: '#F59E0B', kind: 'corridor' },
    { id: 'ring_west', name: 'Ring Corridor West', x: 620, y: 520, width: 120, height: 320, floorColor: '#161D2B', floor: 'concrete', accent: '#F59E0B', kind: 'corridor' },
    { id: 'ring_east', name: 'Ring Corridor East', x: 1200, y: 520, width: 120, height: 320, floorColor: '#161D2B', floor: 'concrete', accent: '#F59E0B', kind: 'corridor' },
    { id: 'ring_south', name: 'Ring Corridor South', x: 620, y: 840, width: 700, height: 120, floorColor: '#161D2B', floor: 'concrete', accent: '#F59E0B', kind: 'corridor' },
    // North: cold vault, records, darkroom, servers
    { id: 'cold_storage', name: 'Cold Storage Vault', x: 80, y: 80, width: 420, height: 320, floorColor: '#14293A', floor: 'lab_tile', accent: '#7DD3FC' },
    { id: 'cryo_airlock', name: 'Cryo Airlock', x: 500, y: 180, width: 120, height: 140, floorColor: '#14222F', floor: 'steel_grate', accent: '#7DD3FC', kind: 'corridor' },
    { id: 'records_stacks', name: 'Records Stacks', x: 620, y: 60, width: 540, height: 340, floorColor: '#2A2119', floor: 'wood_plank', accent: '#FBBF24' },
    { id: 'evidence_darkroom', name: 'Evidence Darkroom', x: 1160, y: 140, width: 340, height: 260, floorColor: '#2A1420', floor: 'checker', accent: '#F43F5E' },
    { id: 'server_closet', name: 'Backup Server Closet', x: 1500, y: 80, width: 400, height: 340, floorColor: '#10242C', floor: 'steel_grate', accent: '#34D399' },
    { id: 'cable_run', name: 'Cable Run', x: 1640, y: 420, width: 140, height: 140, floorColor: '#121D26', floor: 'steel_grate', accent: '#34D399', kind: 'corridor' },
    // West: boiler and pump wing
    { id: 'steam_tunnel', name: 'Steam Tunnel', x: 200, y: 400, width: 140, height: 140, floorColor: '#201B1C', floor: 'steel_grate', accent: '#FB923C', kind: 'corridor' },
    { id: 'boiler_fuse', name: 'Boiler & Fuse Bay', x: 120, y: 540, width: 500, height: 360, floorColor: '#2A1D1A', floor: 'steel_grate', accent: '#FB923C' },
    { id: 'pump_hazmat', name: 'Pump & Hazmat Locker', x: 60, y: 900, width: 400, height: 340, floorColor: '#16261F', floor: 'concrete', accent: '#A3E635' },
    { id: 'drain_tunnel', name: 'Drain Tunnel', x: 460, y: 1080, width: 280, height: 120, floorColor: '#122019', floor: 'concrete', accent: '#A3E635', kind: 'corridor' },
    // South and east: freight, security, mail
    { id: 'freight_elevator', name: 'Freight Elevator Bay', x: 740, y: 1040, width: 500, height: 300, floorColor: '#22242C', floor: 'concrete', accent: '#FACC15' },
    { id: 'dock_ramp', name: 'Dock Ramp', x: 900, y: 960, width: 160, height: 80, floorColor: '#1C1F28', floor: 'steel_grate', accent: '#FACC15', kind: 'corridor' },
    { id: 'patrol_passage', name: 'Patrol Passage', x: 1240, y: 1140, width: 260, height: 120, floorColor: '#171C2C', floor: 'concrete', accent: '#818CF8', kind: 'corridor' },
    { id: 'security_holding', name: 'Security & Holding Cell', x: 1500, y: 980, width: 400, height: 320, floorColor: '#1A1E36', floor: 'checker', accent: '#818CF8' },
    { id: 'mail_chute', name: 'Mail Chute Hall', x: 1600, y: 900, width: 130, height: 80, floorColor: '#1D1A2C', floor: 'concrete', accent: '#C084FC', kind: 'corridor' },
    { id: 'shredding_mail', name: 'Shredding & Mail Intake', x: 1320, y: 560, width: 460, height: 340, floorColor: '#241D33', floor: 'carpet', accent: '#C084FC' }
  ],
  walls: [
    // Dispatch Hub (pinwheel doors, one per side)
    ...wallLine('b2_hub_n', 'h', 520, 740, 1200, [[800, 920]]),
    ...wallLine('b2_hub_s', 'h', 840, 740, 1200, [[1030, 1150]]),
    ...wallLine('b2_hub_w', 'v', 740, 520, 840, [[550, 670]]),
    ...wallLine('b2_hub_e', 'v', 1200, 520, 840, [[690, 810]]),
    // Ring corridor outer walls, shared with the rooms around it
    ...wallLine('b2_ring_n', 'h', 400, 620, 1500, [[960, 1080], [1180, 1300]]),
    ...wallLine('b2_ring_w', 'v', 620, 400, 960, [[700, 820]]),
    ...wallLine('b2_ring_e', 'v', 1320, 400, 960, [[590, 710]]),
    ...wallLine('b2_ring_s', 'h', 960, 620, 1320, [[910, 1050]]),
    // Cold Storage + Cryo Airlock
    ...wallLine('b2_cold_t', 'h', 80, 80, 500),
    ...wallLine('b2_cold_l', 'v', 80, 80, 400),
    ...wallLine('b2_cold_r', 'v', 500, 80, 400, [[190, 310]]),
    ...wallLine('b2_cold_b', 'h', 400, 80, 500, [[210, 330]]),
    ...wallLine('b2_air_t', 'h', 180, 500, 620),
    ...wallLine('b2_air_b', 'h', 320, 500, 620),
    { id: 'b2_cold_stub', x1: 300, y1: 80, x2: 300, y2: 200, kind: 'SOLID' },
    // Records Stacks: shelf rows double as sight blockers
    ...wallLine('b2_rec_t', 'h', 60, 620, 1160),
    ...wallLine('b2_rec_l', 'v', 620, 60, 400, [[190, 310]]),
    ...wallLine('b2_rec_r', 'v', 1160, 60, 400, [[230, 350]]),
    { id: 'b2_shelf_1', x1: 718, y1: 132, x2: 718, y2: 288, kind: 'SOLID' },
    { id: 'b2_shelf_2', x1: 818, y1: 132, x2: 818, y2: 288, kind: 'SOLID' },
    { id: 'b2_shelf_3', x1: 918, y1: 132, x2: 918, y2: 288, kind: 'SOLID' },
    // Evidence Darkroom with a light trap
    ...wallLine('b2_dark_t', 'h', 140, 1160, 1500),
    { id: 'b2_dark_trap', x1: 1330, y1: 140, x2: 1330, y2: 255, kind: 'SOLID' },
    // Backup Server Closet + Cable Run
    ...wallLine('b2_srv_t', 'h', 80, 1500, 1900),
    ...wallLine('b2_srv_l', 'v', 1500, 80, 420, [[200, 320]]),
    ...wallLine('b2_srv_r', 'v', 1900, 80, 420),
    ...wallLine('b2_srv_b', 'h', 420, 1500, 1900, [[1650, 1770]]),
    { id: 'b2_srv_rack', x1: 1652, y1: 241, x2: 1748, y2: 241, kind: 'SOLID' },
    ...wallLine('b2_cab_l', 'v', 1640, 420, 560),
    ...wallLine('b2_cab_r', 'v', 1780, 420, 560),
    // Steam Tunnel + Boiler & Fuse Bay
    ...wallLine('b2_steam_l', 'v', 200, 400, 540),
    ...wallLine('b2_steam_r', 'v', 340, 400, 540),
    ...wallLine('b2_boil_t', 'h', 540, 120, 620, [[210, 330]]),
    ...wallLine('b2_boil_l', 'v', 120, 540, 900),
    { id: 'b2_boil_chamfer', x1: 120, y1: 610, x2: 190, y2: 540, kind: 'SOLID' },
    { id: 'b2_boil_nook', x1: 440, y1: 540, x2: 440, y2: 650, kind: 'SOLID' },
    // Pump & Hazmat + Drain Tunnel
    ...wallLine('b2_pump_t', 'h', 900, 60, 620, [[300, 420]]),
    ...wallLine('b2_pump_l', 'v', 60, 900, 1240),
    ...wallLine('b2_pump_b', 'h', 1240, 60, 460),
    ...wallLine('b2_pump_r', 'v', 460, 900, 1240, [[1085, 1195]]),
    { id: 'b2_pump_stub', x1: 60, y1: 1015, x2: 190, y2: 1015, kind: 'SOLID' },
    ...wallLine('b2_drain_t', 'h', 1080, 460, 740),
    ...wallLine('b2_drain_b', 'h', 1200, 460, 740),
    // Freight Elevator Bay + Dock Ramp
    ...wallLine('b2_ramp_l', 'v', 900, 960, 1040),
    ...wallLine('b2_ramp_r', 'v', 1060, 960, 1040),
    ...wallLine('b2_fr_t', 'h', 1040, 740, 1240, [[910, 1050]]),
    ...wallLine('b2_fr_l', 'v', 740, 1040, 1340, [[1085, 1195]]),
    ...wallLine('b2_fr_r', 'v', 1240, 1040, 1340, [[1145, 1255]]),
    ...wallLine('b2_fr_b', 'h', 1340, 740, 1240),
    { id: 'b2_fr_ch_l', x1: 740, y1: 1270, x2: 810, y2: 1340, kind: 'SOLID' },
    { id: 'b2_fr_ch_r', x1: 1170, y1: 1340, x2: 1240, y2: 1270, kind: 'SOLID' },
    { id: 'b2_fr_pillar', x1: 990, y1: 1130, x2: 990, y2: 1235, kind: 'SOLID' },
    // Security & Holding Cell + passages
    ...wallLine('b2_pat_t', 'h', 1140, 1240, 1500),
    ...wallLine('b2_pat_b', 'h', 1260, 1240, 1500),
    ...wallLine('b2_sec_t', 'h', 980, 1500, 1900, [[1605, 1725]]),
    ...wallLine('b2_sec_l', 'v', 1500, 980, 1300, [[1145, 1255]]),
    ...wallLine('b2_sec_r', 'v', 1900, 980, 1300),
    ...wallLine('b2_sec_b', 'h', 1300, 1500, 1900),
    { id: 'b2_cell_bars', x1: 1750, y1: 1170, x2: 1750, y2: 1300, kind: 'GLASS' },
    ...wallLine('b2_chute_l', 'v', 1600, 900, 980),
    ...wallLine('b2_chute_r', 'v', 1730, 900, 980),
    // Shredding & Mail Intake
    ...wallLine('b2_mail_t', 'h', 560, 1320, 1780, [[1650, 1770]]),
    ...wallLine('b2_mail_r', 'v', 1780, 560, 900),
    ...wallLine('b2_mail_b', 'h', 900, 1320, 1780, [[1605, 1725]]),
    { id: 'b2_mail_stub', x1: 1560, y1: 560, x2: 1560, y2: 690, kind: 'SOLID' }
  ],
  spawnPoints: makeSpawnRing(970, 680, 112),
  bellPos: { x: 970, y: 680 },
  cctvDeskPos: { x: 1770, y: 1045 },
  cctvCameras: [
    { id: 'cam_b2_north', name: 'Ring North', roomId: 'ring_north', x: 980, y: 410, viewRadius: 340 },
    { id: 'cam_b2_boiler', name: 'Boiler Bay', roomId: 'boiler_fuse', x: 420, y: 550, viewRadius: 320 },
    { id: 'cam_b2_freight', name: 'Freight Bay', roomId: 'freight_elevator', x: 1080, y: 1050, viewRadius: 340 },
    { id: 'cam_b2_mail', name: 'Mail Intake', roomId: 'shredding_mail', x: 1640, y: 570, viewRadius: 320 }
  ],
  shafts: [
    { id: 'b2_sh_cold', roomId: 'cold_storage', x: 130, y: 130, linksTo: ['b2_sh_records', 'b2_sh_pump'] },
    { id: 'b2_sh_records', roomId: 'records_stacks', x: 660, y: 100, linksTo: ['b2_sh_cold', 'b2_sh_server'] },
    { id: 'b2_sh_server', roomId: 'server_closet', x: 1850, y: 250, linksTo: ['b2_sh_records', 'b2_sh_cell'] },
    { id: 'b2_sh_cell', roomId: 'security_holding', x: 1800, y: 1190, linksTo: ['b2_sh_server', 'b2_sh_pump'] },
    { id: 'b2_sh_pump', roomId: 'pump_hazmat', x: 110, y: 955, linksTo: ['b2_sh_cell', 'b2_sh_cold'] }
  ],
  taskNodes: [
    { id: 't_b2_keycard', taskType: 'keycard_swipe', roomId: 'dispatch_hub', x: 785, y: 795, label: 'Dispatch Keycard Swipe' },
    { id: 't_b2_cable_1', taskType: 'patch_wall_cables', roomId: 'cold_storage', x: 440, y: 125, step: 0, label: 'Cold Vault Cable Box' },
    { id: 't_b2_cable_2', taskType: 'patch_wall_cables', roomId: 'records_stacks', x: 1115, y: 105, step: 1, label: 'Records Cable Box' },
    { id: 't_b2_cable_3', taskType: 'patch_wall_cables', roomId: 'security_holding', x: 1550, y: 1255, step: 2, label: 'Security Cable Box' },
    { id: 't_b2_shred', taskType: 'doc_shred', roomId: 'shredding_mail', x: 1370, y: 850, label: 'Shred Confidential Files' },
    { id: 't_b2_espresso', taskType: 'espresso_cal', roomId: 'security_holding', x: 1550, y: 1030, label: 'Guard Coffee Station' },
    { id: 't_b2_printer', taskType: 'printer_jam', roomId: 'shredding_mail', x: 1735, y: 850, label: 'Mail Room Printer' },
    { id: 't_b2_thermo', taskType: 'ac_thermostat', roomId: 'boiler_fuse', x: 170, y: 855, label: 'Boiler Thermostat' },
    { id: 't_b2_mail', taskType: 'sort_mail', roomId: 'shredding_mail', x: 1450, y: 605, label: 'Sort Mail Intake' },
    { id: 't_b2_vent', taskType: 'clean_vent_filter', roomId: 'pump_hazmat', x: 110, y: 1190, label: 'Clean Sump Filter' },
    { id: 't_b2_radar', taskType: 'align_radar', roomId: 'freight_elevator', x: 1190, y: 1085, label: 'Dock Radio Mast' },
    { id: 't_b2_backup', taskType: 'data_backup', roomId: 'records_stacks', x: 980, y: 105, step: 0, label: 'Download Archive Data' },
    { id: 't_b2_upload', taskType: 'data_backup', roomId: 'server_closet', x: 1850, y: 370, step: 1, label: 'Upload to Backup Server' },
    { id: 't_b2_pin_read', taskType: 'reboot_code', roomId: 'evidence_darkroom', x: 1280, y: 185, step: 0, label: 'Read Reboot PIN' },
    { id: 't_b2_pin_enter', taskType: 'reboot_code', roomId: 'freight_elevator', x: 860, y: 1290, step: 1, label: 'Terminal B: Enter PIN' },
    { id: 't_b2_pickup', taskType: 'supply_delivery', roomId: 'cold_storage', x: 130, y: 350, step: 0, label: 'Pick Up Cold Vault Crate' },
    { id: 't_b2_dropoff', taskType: 'supply_delivery', roomId: 'freight_elevator', x: 1120, y: 1290, step: 1, label: 'Freight Dropoff Dock' },
    { id: 't_b2_fuse', taskType: 'fuse_align', roomId: 'boiler_fuse', x: 575, y: 585, label: 'Align Fuse Strip' },
    { id: 't_b2_server', taskType: 'server_ping', roomId: 'server_closet', x: 1850, y: 130, label: 'Backup Server Ping' },
    { id: 't_b2_badge', taskType: 'badge_pattern', roomId: 'security_holding', x: 1850, y: 1255, label: 'Holding Cell Badge Lock' },
    { id: 't_b2_vending', taskType: 'stock_vending', roomId: 'dispatch_hub', x: 1145, y: 570, label: 'Dispatch Vending Machine' },
    { id: 't_b2_intercom', taskType: 'tune_intercom', roomId: 'pump_hazmat', x: 300, y: 1190, label: 'Pump Room Intercom' }
  ],
  sabotageNodes: [
    { id: 'sab_b2_power', kind: 'power', roomId: 'boiler_fuse', x: 485, y: 590, label: 'Power Breakers' },
    { id: 'sab_b2_ma', kind: 'meltdown_a', roomId: 'server_closet', x: 1550, y: 130, label: 'Meltdown Scanner A' },
    { id: 'sab_b2_mb', kind: 'meltdown_b', roomId: 'pump_hazmat', x: 110, y: 1070, label: 'Meltdown Scanner B' }
  ],
  decals: [
    { id: 'b2_d_1', kind: 'logo_13', x: 970, y: 680, width: 220, height: 220, color: '#22D3EE' },
    { id: 'b2_d_2', kind: 'floor_text', x: 815, y: 805, width: 150, height: 28, text: 'DISPATCH', color: '#22D3EE' },
    { id: 'b2_d_3', kind: 'floor_text', x: 390, y: 225, width: 140, height: 28, text: 'COLD VAULT', color: '#7DD3FC' },
    { id: 'b2_d_4', kind: 'floor_text', x: 1060, y: 250, width: 130, height: 28, text: 'RECORDS', color: '#FBBF24' },
    { id: 'b2_d_5', kind: 'floor_text', x: 1240, y: 370, width: 120, height: 28, text: 'DARKROOM', color: '#F43F5E' },
    { id: 'b2_d_6', kind: 'floor_text', x: 1690, y: 315, width: 150, height: 28, text: 'BACKUP SRV', color: '#34D399' },
    { id: 'b2_d_7', kind: 'floor_text', x: 320, y: 645, width: 140, height: 28, text: 'BOILER 02', color: '#FB923C' },
    { id: 'b2_d_8', kind: 'floor_text', x: 340, y: 1040, width: 130, height: 28, text: 'HAZMAT', color: '#A3E635' },
    { id: 'b2_d_9', kind: 'floor_text', x: 1110, y: 1235, width: 130, height: 28, text: 'FREIGHT', color: '#FACC15' },
    { id: 'b2_d_10', kind: 'floor_text', x: 1625, y: 1160, width: 130, height: 28, text: 'SECURITY', color: '#818CF8' },
    { id: 'b2_d_11', kind: 'floor_text', x: 1690, y: 730, width: 130, height: 28, text: 'MAIL', color: '#C084FC' },
    { id: 'b2_d_12', kind: 'floor_text', x: 760, y: 460, width: 120, height: 28, text: 'RING N', color: '#F59E0B' },
    { id: 'b2_d_13', kind: 'floor_text', x: 820, y: 900, width: 120, height: 28, text: 'RING S', color: '#F59E0B' },
    { id: 'b2_d_14', kind: 'arrow', x: 680, y: 560, width: 44, height: 60, color: '#F59E0B' },
    { id: 'b2_d_15', kind: 'arrow', x: 1260, y: 765, width: 44, height: 60, rotation: 3.14, color: '#F59E0B' },
    { id: 'b2_d_16', kind: 'arrow', x: 1120, y: 460, width: 44, height: 60, rotation: 1.57, color: '#F59E0B' },
    { id: 'b2_d_17', kind: 'arrow', x: 600, y: 1140, width: 44, height: 60, rotation: 1.57, color: '#A3E635' },
    { id: 'b2_d_18', kind: 'arrow', x: 1400, y: 1200, width: 44, height: 60, rotation: 1.57, color: '#818CF8' },
    { id: 'b2_d_19', kind: 'hazard_stripe', x: 980, y: 1000, width: 140, height: 22 },
    { id: 'b2_d_20', kind: 'hazard_stripe', x: 270, y: 470, width: 120, height: 20 },
    { id: 'b2_d_21', kind: 'hazard_stripe', x: 530, y: 560, width: 150, height: 14 },
    { id: 'b2_d_22', kind: 'hazard_stripe', x: 560, y: 250, width: 20, height: 130 },
    { id: 'b2_d_23', kind: 'hazard_stripe', x: 990, y: 1325, width: 300, height: 16 },
    { id: 'b2_d_24', kind: 'parking_line', x: 860, y: 1120, width: 110, height: 70, color: '#FACC15' },
    { id: 'b2_d_25', kind: 'parking_line', x: 1150, y: 1150, width: 110, height: 90, color: '#FACC15' },
    { id: 'b2_d_26', kind: 'puddle', x: 560, y: 1165, width: 90, height: 40 },
    { id: 'b2_d_27', kind: 'puddle', x: 250, y: 1000, width: 100, height: 56 },
    { id: 'b2_d_28', kind: 'puddle', x: 420, y: 300, width: 80, height: 44, color: '#7DD3FC' },
    { id: 'b2_d_29', kind: 'puddle', x: 290, y: 440, width: 60, height: 30 },
    { id: 'b2_d_30', kind: 'crack', x: 700, y: 880, width: 80, height: 50 },
    { id: 'b2_d_31', kind: 'crack', x: 1270, y: 560, width: 60, height: 70 },
    { id: 'b2_d_32', kind: 'crack', x: 150, y: 930, width: 70, height: 40 },
    { id: 'b2_d_33', kind: 'crack', x: 1330, y: 1170, width: 80, height: 40 },
    { id: 'b2_d_34', kind: 'paper_scatter', x: 1430, y: 790, width: 110, height: 70 },
    { id: 'b2_d_35', kind: 'paper_scatter', x: 980, y: 320, width: 110, height: 60 },
    { id: 'b2_d_36', kind: 'paper_scatter', x: 770, y: 330, width: 80, height: 50 },
    { id: 'b2_d_37', kind: 'paper_scatter', x: 1430, y: 330, width: 80, height: 50 },
    { id: 'b2_d_38', kind: 'paper_scatter', x: 1620, y: 1100, width: 90, height: 60 },
    { id: 'b2_d_39', kind: 'light_pool', x: 970, y: 680, width: 420, height: 280, color: '#22D3EE' },
    { id: 'b2_d_40', kind: 'light_pool', x: 290, y: 240, width: 300, height: 220, color: '#7DD3FC' },
    { id: 'b2_d_41', kind: 'light_pool', x: 290, y: 720, width: 280, height: 220, color: '#FB923C' },
    { id: 'b2_d_42', kind: 'light_pool', x: 1330, y: 270, width: 260, height: 180, color: '#F43F5E' },
    { id: 'b2_d_43', kind: 'light_pool', x: 1070, y: 240, width: 180, height: 220, color: '#FBBF24' },
    { id: 'b2_d_44', kind: 'light_pool', x: 1700, y: 250, width: 300, height: 220, color: '#34D399' },
    { id: 'b2_d_45', kind: 'light_pool', x: 990, y: 1190, width: 340, height: 220, color: '#FACC15' },
    { id: 'b2_d_46', kind: 'light_pool', x: 1540, y: 740, width: 300, height: 220, color: '#C084FC' },
    { id: 'b2_d_47', kind: 'light_pool', x: 1640, y: 1120, width: 240, height: 220, color: '#818CF8' },
    { id: 'b2_d_48', kind: 'light_pool', x: 300, y: 1090, width: 260, height: 200, color: '#A3E635' }
  ],
  props: [
    // Dispatch Hub
    { id: 'b2_rug_1', kind: 'rug', x: 830, y: 565, width: 280, height: 230, tall: false },
    { id: 'b2_conference_table_2', kind: 'conference_table', x: 912, y: 634, width: 116, height: 92, tall: false, solid: true },
    { id: 'b2_bell_3', kind: 'bell', x: 938, y: 648, width: 64, height: 64, tall: true },
    { id: 'b2_vending_4', kind: 'vending', x: 1140, y: 528, width: 52, height: 30, tall: true, solid: true },
    { id: 'b2_plant_5', kind: 'plant', x: 752, y: 532, width: 32, height: 32, tall: true, solid: true },
    { id: 'b2_whiteboard_6', kind: 'whiteboard', x: 940, y: 528, width: 110, height: 16, tall: true, solid: true },
    { id: 'b2_filing_cabinet_7', kind: 'filing_cabinet', x: 1160, y: 816, width: 34, height: 18, tall: true, solid: true },
    { id: 'b2_water_cooler_8', kind: 'water_cooler', x: 750, y: 690, width: 26, height: 26, tall: true, solid: true },
    // Cold Storage Vault
    { id: 'b2_cryo_pod_9', kind: 'cryo_pod', x: 185, y: 92, width: 50, height: 78, tall: true, solid: true },
    { id: 'b2_cryo_pod_10', kind: 'cryo_pod', x: 235, y: 92, width: 52, height: 78, tall: true, solid: true },
    { id: 'b2_cryo_pod_11', kind: 'cryo_pod', x: 340, y: 92, width: 52, height: 78, tall: true, solid: true },
    { id: 'b2_cryo_pod_12', kind: 'cryo_pod', x: 92, y: 225, width: 52, height: 60, tall: true, solid: true },
    { id: 'b2_pallet_13', kind: 'pallet', x: 380, y: 330, width: 84, height: 54, tall: false, solid: true },
    { id: 'b2_crate_14', kind: 'crate', x: 392, y: 336, width: 52, height: 42, tall: true, solid: true },
    { id: 'b2_barrel_15', kind: 'barrel', x: 90, y: 285, width: 30, height: 30, tall: true, solid: true },
    // Records Stacks
    { id: 'b2_bookshelf_16', kind: 'bookshelf', x: 700, y: 120, width: 36, height: 180, tall: true, solid: true },
    { id: 'b2_bookshelf_17', kind: 'bookshelf', x: 800, y: 120, width: 36, height: 180, tall: true, solid: true },
    { id: 'b2_bookshelf_18', kind: 'bookshelf', x: 900, y: 120, width: 36, height: 180, tall: true, solid: true },
    { id: 'b2_table_19', kind: 'table', x: 1010, y: 170, width: 96, height: 48, tall: false, solid: true },
    { id: 'b2_filing_cabinet_20', kind: 'filing_cabinet', x: 1118, y: 356, width: 34, height: 36, tall: true, solid: true },
    { id: 'b2_bookshelf_21', kind: 'bookshelf', x: 770, y: 72, width: 130, height: 24, tall: true, solid: true },
    { id: 'b2_filing_cabinet_22', kind: 'filing_cabinet', x: 850, y: 366, width: 80, height: 26, tall: true, solid: true },
    // Evidence Darkroom
    { id: 'b2_table_23', kind: 'table', x: 1346, y: 152, width: 100, height: 38, tall: false, solid: true },
    { id: 'b2_filing_cabinet_24', kind: 'filing_cabinet', x: 1172, y: 152, width: 38, height: 64, tall: true, solid: true },
    { id: 'b2_lockers_25', kind: 'lockers', x: 1400, y: 362, width: 88, height: 30, tall: true, solid: true },
    { id: 'b2_cables_26', kind: 'cables', x: 1350, y: 205, width: 110, height: 20, tall: false },
    // Backup Server Closet
    { id: 'b2_server_rack_27', kind: 'server_rack', x: 1620, y: 92, width: 92, height: 42, tall: true, solid: true },
    { id: 'b2_server_rack_28', kind: 'server_rack', x: 1724, y: 92, width: 92, height: 42, tall: true, solid: true },
    { id: 'b2_server_rack_29', kind: 'server_rack', x: 1645, y: 220, width: 110, height: 42, tall: true, solid: true },
    { id: 'b2_cables_30', kind: 'cables', x: 1620, y: 165, width: 190, height: 24, tall: false },
    { id: 'b2_ac_unit_31', kind: 'ac_unit', x: 1520, y: 360, width: 70, height: 46, tall: true, solid: true },
    // Boiler & Fuse Bay
    { id: 'b2_boiler_32', kind: 'boiler', x: 145, y: 650, width: 90, height: 110, tall: true, solid: true },
    { id: 'b2_boiler_33', kind: 'boiler', x: 350, y: 675, width: 90, height: 110, tall: true, solid: true },
    { id: 'b2_pipe_run_34', kind: 'pipe_run', x: 150, y: 775, width: 280, height: 20, tall: false },
    { id: 'b2_console_35', kind: 'console', x: 455, y: 548, width: 54, height: 22, tall: true, solid: true },
    { id: 'b2_barrel_36', kind: 'barrel', x: 580, y: 850, width: 30, height: 30, tall: true, solid: true },
    { id: 'b2_barrel_37', kind: 'barrel', x: 545, y: 858, width: 28, height: 28, tall: true, solid: true },
    { id: 'b2_cables_38', kind: 'cables', x: 470, y: 625, width: 120, height: 20, tall: false },
    { id: 'b2_lockers_39', kind: 'lockers', x: 130, y: 790, width: 34, height: 34, tall: true, solid: true },
    // Pump & Hazmat Locker
    { id: 'b2_generator_40', kind: 'generator', x: 215, y: 1050, width: 96, height: 62, tall: true, solid: true },
    { id: 'b2_pipe_run_41', kind: 'pipe_run', x: 80, y: 1110, width: 120, height: 20, tall: false },
    { id: 'b2_lockers_42', kind: 'lockers', x: 430, y: 915, width: 24, height: 100, tall: true, solid: true },
    { id: 'b2_barrel_43', kind: 'barrel', x: 72, y: 1130, width: 28, height: 28, tall: true, solid: true },
    { id: 'b2_barrel_44', kind: 'barrel', x: 380, y: 1200, width: 30, height: 30, tall: true, solid: true },
    { id: 'b2_barrel_45', kind: 'barrel', x: 414, y: 1192, width: 32, height: 32, tall: true, solid: true },
    { id: 'b2_crate_46', kind: 'crate', x: 190, y: 1200, width: 42, height: 30, tall: true, solid: true },
    // Freight Elevator Bay
    { id: 'b2_forklift_47', kind: 'forklift', x: 1040, y: 1130, width: 84, height: 56, tall: true, solid: true },
    { id: 'b2_pallet_48', kind: 'pallet', x: 940, y: 1262, width: 96, height: 40, tall: false, solid: true },
    { id: 'b2_crate_49', kind: 'crate', x: 958, y: 1160, width: 64, height: 52, tall: true, solid: true },
    { id: 'b2_crate_50', kind: 'crate', x: 752, y: 1210, width: 46, height: 44, tall: true, solid: true },
    { id: 'b2_barrel_51', kind: 'barrel', x: 905, y: 1300, width: 28, height: 28, tall: true, solid: true },
    { id: 'b2_barrel_52', kind: 'barrel', x: 752, y: 1050, width: 28, height: 28, tall: true, solid: true },
    // Security & Holding Cell
    { id: 'b2_cctv_desk_53', kind: 'cctv_desk', x: 1800, y: 995, width: 80, height: 56, tall: true, solid: true },
    { id: 'b2_lockers_54', kind: 'lockers', x: 1512, y: 1062, width: 30, height: 70, tall: true, solid: true },
    { id: 'b2_desk_55', kind: 'desk', x: 1600, y: 1240, width: 110, height: 40, tall: true, solid: true },
    { id: 'b2_bed_56', kind: 'bed', x: 1862, y: 1086, width: 30, height: 110, tall: false, solid: true },
    { id: 'b2_whiteboard_57', kind: 'whiteboard', x: 1510, y: 990, width: 80, height: 14, tall: true, solid: true },
    { id: 'b2_water_cooler_58', kind: 'water_cooler', x: 1735, y: 992, width: 26, height: 26, tall: true, solid: true },
    // Shredding & Mail Intake
    { id: 'b2_table_59', kind: 'table', x: 1586, y: 690, width: 64, height: 96, tall: false, solid: true },
    { id: 'b2_printer_60', kind: 'printer', x: 1735, y: 775, width: 36, height: 48, tall: true, solid: true },
    { id: 'b2_bookshelf_61', kind: 'bookshelf', x: 1410, y: 572, width: 130, height: 20, tall: true, solid: true },
    { id: 'b2_crate_62', kind: 'crate', x: 1332, y: 765, width: 44, height: 44, tall: true, solid: true },
    { id: 'b2_pallet_63', kind: 'pallet', x: 1440, y: 840, width: 90, height: 46, tall: false, solid: true },
    { id: 'b2_plant_64', kind: 'plant', x: 1740, y: 572, width: 30, height: 30, tall: true, solid: true },
    // Ring corridor clutter
    { id: 'b2_water_cooler_65', kind: 'water_cooler', x: 1286, y: 412, width: 24, height: 24, tall: true, solid: true },
    { id: 'b2_crate_66', kind: 'crate', x: 632, y: 920, width: 30, height: 30, tall: true, solid: true },
    { id: 'b2_filing_cabinet_67', kind: 'filing_cabinet', x: 1284, y: 926, width: 28, height: 26, tall: true, solid: true }
  ],
  botWaypoints: [
    { id: 'b2_w_hub_n', roomId: 'dispatch_hub', x: 860, y: 575, neighbors: ['b2_w_hub_w', 'b2_w_hub_ne', 'b2_w_rn1'] },
    { id: 'b2_w_hub_w', roomId: 'dispatch_hub', x: 800, y: 610, neighbors: ['b2_w_hub_n', 'b2_w_hub_sw', 'b2_w_rw2'] },
    { id: 'b2_w_hub_sw', roomId: 'dispatch_hub', x: 860, y: 785, neighbors: ['b2_w_hub_w', 'b2_w_hub_s'] },
    { id: 'b2_w_hub_s', roomId: 'dispatch_hub', x: 1090, y: 785, neighbors: ['b2_w_hub_sw', 'b2_w_hub_e', 'b2_w_rs1'] },
    { id: 'b2_w_hub_e', roomId: 'dispatch_hub', x: 1145, y: 750, neighbors: ['b2_w_hub_s', 'b2_w_hub_ne', 'b2_w_re2'] },
    { id: 'b2_w_hub_ne', roomId: 'dispatch_hub', x: 1100, y: 600, neighbors: ['b2_w_hub_e', 'b2_w_hub_n'] },
    { id: 'b2_w_rnw', roomId: 'ring_north', x: 680, y: 460, neighbors: ['b2_w_rn1', 'b2_w_rw2'] },
    { id: 'b2_w_rn1', roomId: 'ring_north', x: 860, y: 460, neighbors: ['b2_w_rnw', 'b2_w_rn2', 'b2_w_hub_n'] },
    { id: 'b2_w_rn2', roomId: 'ring_north', x: 1020, y: 460, neighbors: ['b2_w_rn1', 'b2_w_rn3', 'b2_w_rec_s'] },
    { id: 'b2_w_rn3', roomId: 'ring_north', x: 1240, y: 460, neighbors: ['b2_w_rn2', 'b2_w_re1', 'b2_w_dk_w'] },
    { id: 'b2_w_re1', roomId: 'ring_east', x: 1260, y: 650, neighbors: ['b2_w_rn3', 'b2_w_re2', 'b2_w_ma_w'] },
    { id: 'b2_w_re2', roomId: 'ring_east', x: 1260, y: 750, neighbors: ['b2_w_re1', 'b2_w_rse', 'b2_w_hub_e'] },
    { id: 'b2_w_rse', roomId: 'ring_south', x: 1260, y: 890, neighbors: ['b2_w_re2', 'b2_w_rs1'] },
    { id: 'b2_w_rs1', roomId: 'ring_south', x: 1090, y: 900, neighbors: ['b2_w_rse', 'b2_w_rs2', 'b2_w_hub_s'] },
    { id: 'b2_w_rs2', roomId: 'ring_south', x: 980, y: 900, neighbors: ['b2_w_rs1', 'b2_w_rsw', 'b2_w_ramp'] },
    { id: 'b2_w_rsw', roomId: 'ring_south', x: 685, y: 890, neighbors: ['b2_w_rs2', 'b2_w_rw1'] },
    { id: 'b2_w_rw1', roomId: 'ring_west', x: 680, y: 760, neighbors: ['b2_w_rsw', 'b2_w_rw2', 'b2_w_bo_e'] },
    { id: 'b2_w_rw2', roomId: 'ring_west', x: 680, y: 610, neighbors: ['b2_w_rw1', 'b2_w_rnw', 'b2_w_hub_w'] },
    { id: 'b2_w_cold_e', roomId: 'cold_storage', x: 440, y: 250, neighbors: ['b2_w_cold_s', 'b2_w_air'] },
    { id: 'b2_w_cold_s', roomId: 'cold_storage', x: 270, y: 340, neighbors: ['b2_w_cold_e', 'b2_w_steam'] },
    { id: 'b2_w_air', roomId: 'cryo_airlock', x: 560, y: 250, neighbors: ['b2_w_cold_e', 'b2_w_rec_w'] },
    { id: 'b2_w_rec_w', roomId: 'records_stacks', x: 660, y: 250, neighbors: ['b2_w_air', 'b2_w_rec_sw'] },
    { id: 'b2_w_rec_sw', roomId: 'records_stacks', x: 660, y: 350, neighbors: ['b2_w_rec_w', 'b2_w_rec_s'] },
    { id: 'b2_w_rec_s', roomId: 'records_stacks', x: 1010, y: 340, neighbors: ['b2_w_rec_sw', 'b2_w_rec_e', 'b2_w_rn2'] },
    { id: 'b2_w_rec_e', roomId: 'records_stacks', x: 1090, y: 290, neighbors: ['b2_w_rec_s', 'b2_w_dk_w'] },
    { id: 'b2_w_dk_w', roomId: 'evidence_darkroom', x: 1235, y: 310, neighbors: ['b2_w_rec_e', 'b2_w_dk_e', 'b2_w_rn3'] },
    { id: 'b2_w_dk_e', roomId: 'evidence_darkroom', x: 1440, y: 300, neighbors: ['b2_w_dk_w', 'b2_w_sv_w'] },
    { id: 'b2_w_sv_w', roomId: 'server_closet', x: 1560, y: 270, neighbors: ['b2_w_dk_e', 'b2_w_sv_s'] },
    { id: 'b2_w_sv_s', roomId: 'server_closet', x: 1710, y: 365, neighbors: ['b2_w_sv_w', 'b2_w_sv_e', 'b2_w_cable'] },
    { id: 'b2_w_sv_e', roomId: 'server_closet', x: 1810, y: 250, neighbors: ['b2_w_sv_s'] },
    { id: 'b2_w_cable', roomId: 'cable_run', x: 1710, y: 490, neighbors: ['b2_w_sv_s', 'b2_w_ma_n'] },
    { id: 'b2_w_steam', roomId: 'steam_tunnel', x: 270, y: 470, neighbors: ['b2_w_cold_s', 'b2_w_bo_n'] },
    { id: 'b2_w_bo_n', roomId: 'boiler_fuse', x: 270, y: 600, neighbors: ['b2_w_steam', 'b2_w_bo_sw'] },
    { id: 'b2_w_bo_sw', roomId: 'boiler_fuse', x: 290, y: 835, neighbors: ['b2_w_bo_n', 'b2_w_bo_s'] },
    { id: 'b2_w_bo_s', roomId: 'boiler_fuse', x: 360, y: 840, neighbors: ['b2_w_bo_sw', 'b2_w_bo_se', 'b2_w_pu_n'] },
    { id: 'b2_w_bo_se', roomId: 'boiler_fuse', x: 500, y: 835, neighbors: ['b2_w_bo_s', 'b2_w_bo_e'] },
    { id: 'b2_w_bo_e', roomId: 'boiler_fuse', x: 550, y: 760, neighbors: ['b2_w_bo_se', 'b2_w_bo_nook', 'b2_w_rw1'] },
    { id: 'b2_w_bo_nook', roomId: 'boiler_fuse', x: 530, y: 680, neighbors: ['b2_w_bo_e'] },
    { id: 'b2_w_pu_n', roomId: 'pump_hazmat', x: 350, y: 960, neighbors: ['b2_w_bo_s', 'b2_w_pu_e', 'b2_w_pu_pocket'] },
    { id: 'b2_w_pu_pocket', roomId: 'pump_hazmat', x: 240, y: 960, neighbors: ['b2_w_pu_n'] },
    { id: 'b2_w_pu_e', roomId: 'pump_hazmat', x: 400, y: 1140, neighbors: ['b2_w_pu_n', 'b2_w_drain', 'b2_w_pu_s'] },
    { id: 'b2_w_pu_s', roomId: 'pump_hazmat', x: 210, y: 1160, neighbors: ['b2_w_pu_e'] },
    { id: 'b2_w_drain', roomId: 'drain_tunnel', x: 600, y: 1140, neighbors: ['b2_w_pu_e', 'b2_w_fr_w'] },
    { id: 'b2_w_fr_w', roomId: 'freight_elevator', x: 810, y: 1140, neighbors: ['b2_w_drain', 'b2_w_fr_n'] },
    { id: 'b2_w_fr_n', roomId: 'freight_elevator', x: 980, y: 1085, neighbors: ['b2_w_fr_w', 'b2_w_fr_ne', 'b2_w_ramp'] },
    { id: 'b2_w_ramp', roomId: 'dock_ramp', x: 980, y: 1000, neighbors: ['b2_w_fr_n', 'b2_w_rs2'] },
    { id: 'b2_w_fr_ne', roomId: 'freight_elevator', x: 1160, y: 1090, neighbors: ['b2_w_fr_n', 'b2_w_fr_e'] },
    { id: 'b2_w_fr_e', roomId: 'freight_elevator', x: 1180, y: 1200, neighbors: ['b2_w_fr_ne', 'b2_w_fr_s', 'b2_w_patrol'] },
    { id: 'b2_w_fr_s', roomId: 'freight_elevator', x: 1060, y: 1290, neighbors: ['b2_w_fr_e'] },
    { id: 'b2_w_patrol', roomId: 'patrol_passage', x: 1370, y: 1200, neighbors: ['b2_w_fr_e', 'b2_w_se_w'] },
    { id: 'b2_w_se_w', roomId: 'security_holding', x: 1570, y: 1190, neighbors: ['b2_w_patrol', 'b2_w_se_e'] },
    { id: 'b2_w_se_n', roomId: 'security_holding', x: 1665, y: 1060, neighbors: ['b2_w_se_e', 'b2_w_chute'] },
    { id: 'b2_w_se_e', roomId: 'security_holding', x: 1700, y: 1125, neighbors: ['b2_w_se_w', 'b2_w_se_n', 'b2_w_cell_a'] },
    { id: 'b2_w_cell_a', roomId: 'security_holding', x: 1800, y: 1125, neighbors: ['b2_w_se_e', 'b2_w_cell_b'] },
    { id: 'b2_w_cell_b', roomId: 'security_holding', x: 1805, y: 1235, neighbors: ['b2_w_cell_a'] },
    { id: 'b2_w_chute', roomId: 'mail_chute', x: 1665, y: 940, neighbors: ['b2_w_se_n', 'b2_w_ma_s'] },
    { id: 'b2_w_ma_s', roomId: 'shredding_mail', x: 1665, y: 835, neighbors: ['b2_w_chute', 'b2_w_ma_c', 'b2_w_ma_n'] },
    { id: 'b2_w_ma_c', roomId: 'shredding_mail', x: 1480, y: 775, neighbors: ['b2_w_ma_s', 'b2_w_ma_w'] },
    { id: 'b2_w_ma_w', roomId: 'shredding_mail', x: 1380, y: 650, neighbors: ['b2_w_ma_c', 'b2_w_re1'] },
    { id: 'b2_w_ma_n', roomId: 'shredding_mail', x: 1710, y: 620, neighbors: ['b2_w_cable', 'b2_w_ma_s'] }
  ]
};

export const BASEMENT_B2_META: MapCatalogMeta = {
  subtitle: '10 Rooms · Ring corridor + service tunnels',
  sizeClass: 'small',
  recommendedMin: 6,
  recommendedMax: 8
};
