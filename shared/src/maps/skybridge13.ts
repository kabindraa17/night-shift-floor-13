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
 * Map 2: Skybridge 13 — Observation Deck (small, 10 rooms).
 * Two towers over the void, joined by three parallel glass bridges. The middle one passes through
 * the Sky Hub; the north one serves the observatory. You can see across the gaps, not cross them.
 */
export const SKYBRIDGE_13_MAP: ArenaBlueprint = {
  id: 'skybridge_13',
  name: 'Skybridge 13 — Observation Deck',
  theme: 'skybridge',
  width: 2000,
  height: 1220,
  rooms: [
    // Bridges and the hub hanging between the towers
    { id: 'sky_hub', name: 'Sky Hub', x: 800, y: 500, width: 400, height: 300, floorColor: '#1B2B47', floor: 'marble', accent: '#38BDF8' },
    { id: 'observatory', name: 'Observatory', x: 820, y: 40, width: 360, height: 230, floorColor: '#1B1B3A', floor: 'carpet', accent: '#A78BFA' },
    { id: 'bridge_north', name: 'North Skybridge', x: 620, y: 270, width: 760, height: 120, floorColor: '#13233A', floor: 'steel_grate', accent: '#38BDF8', kind: 'corridor' },
    { id: 'bridge_hub_west', name: 'Hub Bridge West', x: 620, y: 540, width: 180, height: 120, floorColor: '#13233A', floor: 'steel_grate', accent: '#38BDF8', kind: 'corridor' },
    { id: 'bridge_hub_east', name: 'Hub Bridge East', x: 1200, y: 640, width: 180, height: 120, floorColor: '#13233A', floor: 'steel_grate', accent: '#38BDF8', kind: 'corridor' },
    { id: 'hub_gangway', name: 'Maintenance Gangway', x: 1000, y: 800, width: 140, height: 160, floorColor: '#1A2230', floor: 'steel_grate', accent: '#F59E0B', kind: 'corridor' },
    { id: 'bridge_south', name: 'South Skybridge', x: 620, y: 960, width: 760, height: 120, floorColor: '#13233A', floor: 'steel_grate', accent: '#38BDF8', kind: 'corridor' },
    // West tower
    { id: 'relay_server', name: 'Relay Server Room', x: 80, y: 100, width: 420, height: 290, floorColor: '#10262E', floor: 'steel_grate', accent: '#2DD4BF' },
    { id: 'greenhouse_deck', name: 'Greenhouse Deck', x: 60, y: 390, width: 440, height: 350, floorColor: '#16301F', floor: 'grass', accent: '#4ADE80' },
    { id: 'west_gallery', name: 'West Gallery', x: 500, y: 200, width: 120, height: 540, floorColor: '#1B2436', floor: 'terrazzo', accent: '#94A3B8', kind: 'corridor' },
    { id: 'biomed_lab', name: 'BioMed Lab', x: 120, y: 740, width: 500, height: 400, floorColor: '#1A2C3A', floor: 'lab_tile', accent: '#22D3EE' },
    // East tower
    { id: 'espresso_bar', name: 'Espresso Bar', x: 1380, y: 140, width: 340, height: 300, floorColor: '#2C2018', floor: 'wood_plank', accent: '#FBBF24' },
    { id: 'comms_office', name: 'Comms Office', x: 1720, y: 80, width: 220, height: 360, floorColor: '#1F1B38', floor: 'carpet', accent: '#C084FC' },
    { id: 'security_office', name: 'Security Office', x: 1480, y: 440, width: 460, height: 200, floorColor: '#1A2140', floor: 'checker', accent: '#818CF8' },
    { id: 'east_concourse', name: 'East Concourse', x: 1380, y: 640, width: 560, height: 130, floorColor: '#1B2436', floor: 'terrazzo', accent: '#94A3B8', kind: 'corridor' },
    { id: 'drone_cargo', name: 'Drone Cargo Bay', x: 1380, y: 770, width: 360, height: 370, floorColor: '#23252E', floor: 'concrete', accent: '#FB923C' },
    { id: 'battery_vault', name: 'Battery Vault', x: 1740, y: 770, width: 200, height: 290, floorColor: '#2A2518', floor: 'steel_grate', accent: '#FACC15' }
  ],
  walls: [
    // Sky Hub: glass towards both neighbouring bridges
    ...wallLine('sb_hub_n', 'h', 500, 800, 1200, [], 'GLASS'),
    ...wallLine('sb_hub_s', 'h', 800, 800, 1200, [[1010, 1130]], 'GLASS'),
    ...wallLine('sb_hub_w', 'v', 800, 500, 800, [[545, 655]]),
    ...wallLine('sb_hub_e', 'v', 1200, 500, 800, [[645, 755]]),
    // Observatory dome
    ...wallLine('sb_obs_t', 'h', 40, 820, 1180, [], 'GLASS'),
    ...wallLine('sb_obs_l', 'v', 820, 40, 270, [], 'GLASS'),
    ...wallLine('sb_obs_r', 'v', 1180, 40, 270, [], 'GLASS'),
    { id: 'sb_obs_ch_l', x1: 820, y1: 110, x2: 890, y2: 40, kind: 'GLASS' },
    { id: 'sb_obs_ch_r', x1: 1110, y1: 40, x2: 1180, y2: 110, kind: 'GLASS' },
    // Glass bridges
    ...wallLine('sb_bn_t', 'h', 270, 620, 1380, [[850, 970], [1040, 1160]], 'GLASS'),
    ...wallLine('sb_bn_b', 'h', 390, 620, 1380, [], 'GLASS'),
    ...wallLine('sb_bw_t', 'h', 540, 620, 800, [], 'GLASS'),
    ...wallLine('sb_bw_b', 'h', 660, 620, 800, [], 'GLASS'),
    ...wallLine('sb_be_t', 'h', 640, 1200, 1380, [], 'GLASS'),
    ...wallLine('sb_be_b', 'h', 760, 1200, 1380, [], 'GLASS'),
    ...wallLine('sb_gang_l', 'v', 1000, 800, 960),
    ...wallLine('sb_gang_r', 'v', 1140, 800, 960),
    ...wallLine('sb_bs_t', 'h', 960, 620, 1380, [[1010, 1130]], 'GLASS'),
    ...wallLine('sb_bs_b', 'h', 1080, 620, 1380, [], 'GLASS'),
    // West tower
    ...wallLine('sb_srv_t', 'h', 100, 80, 500),
    ...wallLine('sb_srv_l', 'v', 80, 100, 390),
    ...wallLine('sb_srv_b', 'h', 390, 60, 500, [[140, 260]]),
    ...wallLine('sb_gal_l', 'v', 500, 100, 740, [[230, 350], [530, 650]]),
    ...wallLine('sb_gal_t', 'h', 200, 500, 620),
    ...wallLine('sb_gal_r1', 'v', 620, 200, 390, [[275, 385]]),
    ...wallLine('sb_gal_glass', 'v', 620, 390, 540, [], 'GLASS'),
    ...wallLine('sb_gal_r2', 'v', 620, 540, 740, [[545, 655]]),
    ...wallLine('sb_grn_l', 'v', 60, 390, 740, [], 'GLASS'),
    ...wallLine('sb_lab_t', 'h', 740, 60, 620, [[300, 420], [505, 615]]),
    ...wallLine('sb_lab_l', 'v', 120, 740, 1140),
    ...wallLine('sb_lab_b', 'h', 1140, 120, 620),
    ...wallLine('sb_lab_r', 'v', 620, 740, 1140, [[965, 1075]]),
    { id: 'sb_lab_partition', x1: 370, y1: 930, x2: 370, y2: 1140, kind: 'SOLID' },
    { id: 'sb_srv_rack_a', x1: 212, y1: 136, x2: 368, y2: 136, kind: 'SOLID' },
    { id: 'sb_srv_rack_b', x1: 172, y1: 261, x2: 288, y2: 261, kind: 'SOLID' },
    // East tower
    ...wallLine('sb_esp_t', 'h', 140, 1380, 1720),
    ...wallLine('sb_esp_l', 'v', 1380, 140, 440, [[275, 385]]),
    ...wallLine('sb_esp_r', 'v', 1720, 80, 440, [[180, 300]]),
    ...wallLine('sb_sec_t', 'h', 440, 1380, 1940, [[1540, 1660], [1780, 1900]]),
    ...wallLine('sb_com_t', 'h', 80, 1720, 1940),
    ...wallLine('sb_east_r', 'v', 1940, 80, 1060),
    { id: 'sb_com_ch', x1: 1870, y1: 80, x2: 1940, y2: 150, kind: 'SOLID' },
    ...wallLine('sb_sec_l', 'v', 1480, 440, 640),
    ...wallLine('sb_con_t', 'h', 640, 1380, 1940, [[1690, 1810]]),
    { id: 'sb_sec_stub', x1: 1690, y1: 440, x2: 1690, y2: 530, kind: 'SOLID' },
    ...wallLine('sb_con_l', 'v', 1380, 640, 770, [[645, 755]]),
    ...wallLine('sb_con_b', 'h', 770, 1380, 1940, [[1430, 1550], [1790, 1910]]),
    ...wallLine('sb_dro_l', 'v', 1380, 770, 1140, [[965, 1075]]),
    ...wallLine('sb_dro_b', 'h', 1140, 1380, 1740),
    ...wallLine('sb_dro_r', 'v', 1740, 770, 1140, [[880, 1000]]),
    { id: 'sb_dro_ch', x1: 1660, y1: 1140, x2: 1740, y2: 1060, kind: 'SOLID' },
    ...wallLine('sb_bat_b', 'h', 1060, 1740, 1940),
    { id: 'sb_bat_stub', x1: 1840, y1: 880, x2: 1840, y2: 960, kind: 'SOLID' }
  ],
  spawnPoints: makeSpawnRing(1000, 650, 110),
  bellPos: { x: 1000, y: 650 },
  cctvDeskPos: { x: 1570, y: 588 },
  cctvCameras: [
    { id: 'cam_sb_north', name: 'North Skybridge', roomId: 'bridge_north', x: 1000, y: 280, viewRadius: 380 },
    { id: 'cam_sb_west', name: 'West Gallery', roomId: 'west_gallery', x: 560, y: 460, viewRadius: 320 },
    { id: 'cam_sb_south', name: 'South Skybridge', roomId: 'bridge_south', x: 860, y: 970, viewRadius: 360 },
    { id: 'cam_sb_concourse', name: 'East Concourse', roomId: 'east_concourse', x: 1640, y: 650, viewRadius: 320 }
  ],
  shafts: [
    { id: 'sb_sh_server', roomId: 'relay_server', x: 125, y: 240, linksTo: ['sb_sh_lab', 'sb_sh_comms'] },
    { id: 'sb_sh_lab', roomId: 'biomed_lab', x: 170, y: 940, linksTo: ['sb_sh_server', 'sb_sh_drone'] },
    { id: 'sb_sh_drone', roomId: 'drone_cargo', x: 1430, y: 830, linksTo: ['sb_sh_lab', 'sb_sh_battery'] },
    { id: 'sb_sh_battery', roomId: 'battery_vault', x: 1895, y: 900, linksTo: ['sb_sh_drone', 'sb_sh_comms'] },
    { id: 'sb_sh_comms', roomId: 'comms_office', x: 1890, y: 220, linksTo: ['sb_sh_battery', 'sb_sh_server'] }
  ],
  taskNodes: [
    { id: 't_sb_keycard', taskType: 'keycard_swipe', roomId: 'sky_hub', x: 845, y: 755, label: 'Sky Hub Keycard Swipe' },
    { id: 't_sb_cable_1', taskType: 'patch_wall_cables', roomId: 'relay_server', x: 130, y: 150, step: 0, label: 'Relay Cable Box' },
    { id: 't_sb_cable_2', taskType: 'patch_wall_cables', roomId: 'comms_office', x: 1775, y: 130, step: 1, label: 'Comms Cable Box' },
    { id: 't_sb_cable_3', taskType: 'patch_wall_cables', roomId: 'drone_cargo', x: 1430, y: 1095, step: 2, label: 'Cargo Cable Box' },
    { id: 't_sb_shred', taskType: 'doc_shred', roomId: 'security_office', x: 1890, y: 490, label: 'Shred Visitor Logs' },
    { id: 't_sb_espresso', taskType: 'espresso_cal', roomId: 'espresso_bar', x: 1565, y: 205, label: 'Espresso Bar Calibration' },
    { id: 't_sb_printer', taskType: 'printer_jam', roomId: 'security_office', x: 1885, y: 595, label: 'Security Printer' },
    { id: 't_sb_thermo', taskType: 'ac_thermostat', roomId: 'greenhouse_deck', x: 110, y: 695, label: 'Greenhouse Thermostat' },
    { id: 't_sb_mail', taskType: 'sort_mail', roomId: 'drone_cargo', x: 1690, y: 820, label: 'Sort Drone Mail' },
    { id: 't_sb_vent', taskType: 'clean_vent_filter', roomId: 'greenhouse_deck', x: 110, y: 440, label: 'Clean Greenhouse Intake' },
    { id: 't_sb_radar', taskType: 'align_radar', roomId: 'observatory', x: 885, y: 135, label: 'Align Observatory Dish' },
    { id: 't_sb_backup', taskType: 'data_backup', roomId: 'observatory', x: 1120, y: 135, step: 0, label: 'Download Star Survey' },
    { id: 't_sb_upload', taskType: 'data_backup', roomId: 'relay_server', x: 445, y: 150, step: 1, label: 'Upload to Relay Server' },
    { id: 't_sb_pin_read', taskType: 'reboot_code', roomId: 'comms_office', x: 1890, y: 330, step: 0, label: 'Read Reboot PIN' },
    { id: 't_sb_pin_enter', taskType: 'reboot_code', roomId: 'biomed_lab', x: 170, y: 1090, step: 1, label: 'Lab Terminal B: Enter PIN' },
    { id: 't_sb_pickup', taskType: 'supply_delivery', roomId: 'drone_cargo', x: 1560, y: 1095, step: 0, label: 'Pick Up Drone Crate' },
    { id: 't_sb_dropoff', taskType: 'supply_delivery', roomId: 'biomed_lab', x: 460, y: 1090, step: 1, label: 'Lab Dropoff Shelf' },
    { id: 't_sb_fuse', taskType: 'fuse_align', roomId: 'battery_vault', x: 1890, y: 1010, label: 'Align Battery Fuses' },
    { id: 't_sb_server', taskType: 'server_ping', roomId: 'relay_server', x: 290, y: 198, label: 'Relay Server Ping' },
    { id: 't_sb_clinic', taskType: 'clinic_scan', roomId: 'biomed_lab', x: 300, y: 1080, label: 'BioMed Body Scan' },
    { id: 't_sb_badge', taskType: 'badge_pattern', roomId: 'security_office', x: 1525, y: 485, label: 'Security Badge Lock' },
    { id: 't_sb_vending', taskType: 'stock_vending', roomId: 'espresso_bar', x: 1430, y: 200, label: 'Espresso Bar Vending' },
    { id: 't_sb_intercom', taskType: 'tune_intercom', roomId: 'biomed_lab', x: 170, y: 795, label: 'Lab Intercom' }
  ],
  sabotageNodes: [
    { id: 'sab_sb_power', kind: 'power', roomId: 'battery_vault', x: 1790, y: 1010, label: 'Battery Breakers' },
    { id: 'sab_sb_ma', kind: 'meltdown_a', roomId: 'relay_server', x: 130, y: 335, label: 'Meltdown Scanner A' },
    { id: 'sab_sb_mb', kind: 'meltdown_b', roomId: 'drone_cargo', x: 1680, y: 1040, label: 'Meltdown Scanner B' }
  ],
  decals: [
    { id: 'sb_d_1', kind: 'logo_13', x: 1000, y: 650, width: 210, height: 210, color: '#38BDF8' },
    { id: 'sb_d_2', kind: 'floor_text', x: 875, y: 775, width: 130, height: 28, text: 'SKY HUB', color: '#38BDF8' },
    { id: 'sb_d_3', kind: 'floor_text', x: 1000, y: 250, width: 150, height: 28, text: 'OBSERVATORY', color: '#A78BFA' },
    { id: 'sb_d_4', kind: 'floor_text', x: 320, y: 350, width: 120, height: 28, text: 'RELAY', color: '#2DD4BF' },
    { id: 'sb_d_5', kind: 'floor_text', x: 320, y: 665, width: 150, height: 28, text: 'GREENHOUSE', color: '#4ADE80' },
    { id: 'sb_d_6', kind: 'floor_text', x: 500, y: 1050, width: 130, height: 28, text: 'BIOMED', color: '#22D3EE' },
    { id: 'sb_d_7', kind: 'floor_text', x: 1485, y: 360, width: 130, height: 28, text: 'ESPRESSO', color: '#FBBF24' },
    { id: 'sb_d_8', kind: 'floor_text', x: 1830, y: 280, width: 100, height: 28, text: 'COMMS', color: '#C084FC' },
    { id: 'sb_d_9', kind: 'floor_text', x: 1770, y: 560, width: 130, height: 28, text: 'SECURITY', color: '#818CF8' },
    { id: 'sb_d_10', kind: 'floor_text', x: 1640, y: 870, width: 120, height: 28, text: 'CARGO', color: '#FB923C' },
    { id: 'sb_d_11', kind: 'floor_text', x: 1850, y: 1015, width: 110, height: 28, text: 'BATTERY', color: '#FACC15' },
    { id: 'sb_d_12', kind: 'floor_text', x: 1000, y: 330, width: 130, height: 28, text: 'BRIDGE N', color: '#38BDF8' },
    { id: 'sb_d_13', kind: 'floor_text', x: 860, y: 1020, width: 130, height: 28, text: 'BRIDGE S', color: '#38BDF8' },
    { id: 'sb_d_14', kind: 'arrow', x: 710, y: 600, width: 44, height: 60, rotation: 1.57, color: '#38BDF8' },
    { id: 'sb_d_15', kind: 'arrow', x: 1290, y: 700, width: 44, height: 60, rotation: -1.57, color: '#38BDF8' },
    { id: 'sb_d_16', kind: 'arrow', x: 760, y: 330, width: 44, height: 60, rotation: -1.57, color: '#2DD4BF' },
    { id: 'sb_d_17', kind: 'arrow', x: 1260, y: 330, width: 44, height: 60, rotation: 1.57, color: '#FBBF24' },
    { id: 'sb_d_18', kind: 'arrow', x: 720, y: 1020, width: 44, height: 60, rotation: -1.57, color: '#22D3EE' },
    { id: 'sb_d_19', kind: 'arrow', x: 1280, y: 1020, width: 44, height: 60, rotation: 1.57, color: '#FB923C' },
    { id: 'sb_d_20', kind: 'arrow', x: 560, y: 410, width: 44, height: 60, color: '#94A3B8' },
    { id: 'sb_d_21', kind: 'hazard_stripe', x: 1070, y: 825, width: 120, height: 18 },
    { id: 'sb_d_22', kind: 'hazard_stripe', x: 1070, y: 935, width: 120, height: 18 },
    { id: 'sb_d_23', kind: 'hazard_stripe', x: 1565, y: 1015, width: 160, height: 16 },
    { id: 'sb_d_24', kind: 'hazard_stripe', x: 1840, y: 1045, width: 160, height: 14 },
    { id: 'sb_d_25', kind: 'parking_line', x: 1565, y: 945, width: 180, height: 170, color: '#FB923C' },
    { id: 'sb_d_26', kind: 'puddle', x: 210, y: 560, width: 60, height: 44 },
    { id: 'sb_d_27', kind: 'puddle', x: 1620, y: 310, width: 60, height: 34, color: '#92400E' },
    { id: 'sb_d_28', kind: 'puddle', x: 250, y: 1000, width: 80, height: 40, color: '#22D3EE' },
    { id: 'sb_d_29', kind: 'crack', x: 1180, y: 1040, width: 80, height: 40 },
    { id: 'sb_d_30', kind: 'crack', x: 1470, y: 960, width: 70, height: 50 },
    { id: 'sb_d_31', kind: 'crack', x: 560, y: 560, width: 50, height: 60 },
    { id: 'sb_d_32', kind: 'paper_scatter', x: 1830, y: 200, width: 80, height: 60 },
    { id: 'sb_d_33', kind: 'paper_scatter', x: 1600, y: 540, width: 100, height: 50 },
    { id: 'sb_d_34', kind: 'paper_scatter', x: 540, y: 840, width: 80, height: 50 },
    { id: 'sb_d_35', kind: 'light_pool', x: 1000, y: 650, width: 380, height: 280, color: '#38BDF8' },
    { id: 'sb_d_36', kind: 'light_pool', x: 1000, y: 150, width: 300, height: 190, color: '#A78BFA' },
    { id: 'sb_d_37', kind: 'light_pool', x: 280, y: 240, width: 320, height: 220, color: '#2DD4BF' },
    { id: 'sb_d_38', kind: 'light_pool', x: 280, y: 560, width: 360, height: 280, color: '#4ADE80' },
    { id: 'sb_d_39', kind: 'light_pool', x: 500, y: 940, width: 220, height: 300, color: '#22D3EE' },
    { id: 'sb_d_40', kind: 'light_pool', x: 1560, y: 280, width: 280, height: 220, color: '#FBBF24' },
    { id: 'sb_d_41', kind: 'light_pool', x: 1830, y: 250, width: 180, height: 260, color: '#C084FC' },
    { id: 'sb_d_42', kind: 'light_pool', x: 1600, y: 540, width: 220, height: 150, color: '#818CF8' },
    { id: 'sb_d_43', kind: 'light_pool', x: 1565, y: 940, width: 300, height: 300, color: '#FB923C' },
    { id: 'sb_d_44', kind: 'light_pool', x: 1840, y: 900, width: 160, height: 220, color: '#FACC15' }
  ],
  props: [
    // Sky Hub
    { id: 'sb_rug_1', kind: 'rug', x: 865, y: 535, width: 270, height: 230, tall: false },
    { id: 'sb_conference_table_2', kind: 'conference_table', x: 942, y: 604, width: 116, height: 92, tall: false, solid: true },
    { id: 'sb_bell_3', kind: 'bell', x: 968, y: 618, width: 64, height: 64, tall: true },
    { id: 'sb_planter_4', kind: 'planter', x: 812, y: 512, width: 90, height: 24, tall: false, solid: true },
    { id: 'sb_planter_5', kind: 'planter', x: 1090, y: 512, width: 90, height: 24, tall: false, solid: true },
    { id: 'sb_plant_6', kind: 'plant', x: 1160, y: 766, width: 28, height: 28, tall: true, solid: true },
    // Observatory
    { id: 'sb_telescope_7', kind: 'telescope', x: 965, y: 70, width: 70, height: 80, tall: true, solid: true },
    { id: 'sb_hologram_table_8', kind: 'hologram_table', x: 1050, y: 56, width: 52, height: 30, tall: true, solid: true },
    { id: 'sb_sofa_9', kind: 'sofa', x: 832, y: 236, width: 14, height: 28, tall: false, solid: true },
    { id: 'sb_bookshelf_10', kind: 'bookshelf', x: 905, y: 50, width: 46, height: 16, tall: true, solid: true },
    { id: 'sb_rug_11', kind: 'rug', x: 900, y: 150, width: 200, height: 60, tall: false },
    // Relay Server Room
    { id: 'sb_server_rack_12', kind: 'server_rack', x: 200, y: 115, width: 90, height: 42, tall: true, solid: true },
    { id: 'sb_server_rack_13', kind: 'server_rack', x: 290, y: 115, width: 90, height: 42, tall: true, solid: true },
    { id: 'sb_server_rack_14', kind: 'server_rack', x: 160, y: 240, width: 140, height: 42, tall: true, solid: true },
    { id: 'sb_cables_15', kind: 'cables', x: 210, y: 180, width: 60, height: 20, tall: false },
    { id: 'sb_ac_unit_16', kind: 'ac_unit', x: 330, y: 240, width: 60, height: 42, tall: true, solid: true },
    { id: 'sb_console_17', kind: 'console', x: 90, y: 275, width: 30, height: 34, tall: true, solid: true },
    // Greenhouse Deck
    { id: 'sb_greenhouse_bed_18', kind: 'greenhouse_bed', x: 255, y: 480, width: 120, height: 56, tall: false, solid: true },
    { id: 'sb_greenhouse_bed_19', kind: 'greenhouse_bed', x: 255, y: 570, width: 120, height: 56, tall: false, solid: true },
    { id: 'sb_greenhouse_bed_20', kind: 'greenhouse_bed', x: 72, y: 490, width: 86, height: 56, tall: false, solid: true },
    { id: 'sb_greenhouse_bed_21', kind: 'greenhouse_bed', x: 72, y: 580, width: 86, height: 56, tall: false, solid: true },
    { id: 'sb_fountain_22', kind: 'fountain', x: 300, y: 394, width: 56, height: 32, tall: false, solid: true },
    { id: 'sb_planter_23', kind: 'planter', x: 450, y: 690, width: 40, height: 36, tall: false, solid: true },
    { id: 'sb_barrel_24', kind: 'barrel', x: 460, y: 400, width: 28, height: 28, tall: true, solid: true },
    // BioMed Lab
    { id: 'sb_bed_25', kind: 'bed', x: 385, y: 890, width: 46, height: 96, tall: false, solid: true },
    { id: 'sb_bed_26', kind: 'bed', x: 450, y: 890, width: 46, height: 96, tall: false, solid: true },
    { id: 'sb_hologram_table_27', kind: 'hologram_table', x: 210, y: 900, width: 80, height: 56, tall: true, solid: true },
    { id: 'sb_filing_cabinet_28', kind: 'filing_cabinet', x: 132, y: 850, width: 34, height: 50, tall: true, solid: true },
    { id: 'sb_table_29', kind: 'table', x: 440, y: 752, width: 50, height: 30, tall: false, solid: true },
    { id: 'sb_whiteboard_30', kind: 'whiteboard', x: 200, y: 752, width: 80, height: 14, tall: true, solid: true },
    { id: 'sb_ac_unit_31', kind: 'ac_unit', x: 560, y: 1090, width: 50, height: 40, tall: true, solid: true },
    { id: 'sb_water_cooler_32', kind: 'water_cooler', x: 586, y: 880, width: 26, height: 26, tall: true, solid: true },
    // West Gallery
    { id: 'sb_planter_33', kind: 'planter', x: 510, y: 440, width: 22, height: 70, tall: false, solid: true },
    { id: 'sb_sofa_34', kind: 'sofa', x: 510, y: 212, width: 80, height: 24, tall: false, solid: true },
    // Espresso Bar
    { id: 'sb_kitchen_counter_35', kind: 'kitchen_counter', x: 1480, y: 152, width: 180, height: 30, tall: false, solid: true },
    { id: 'sb_table_36', kind: 'table', x: 1500, y: 250, width: 56, height: 44, tall: false, solid: true },
    { id: 'sb_table_37', kind: 'table', x: 1410, y: 398, width: 56, height: 32, tall: false, solid: true },
    { id: 'sb_plant_38', kind: 'plant', x: 1684, y: 400, width: 28, height: 28, tall: true, solid: true },
    { id: 'sb_water_cooler_39', kind: 'water_cooler', x: 1390, y: 226, width: 24, height: 24, tall: true, solid: true },
    { id: 'sb_rug_40', kind: 'rug', x: 1470, y: 230, width: 130, height: 90, tall: false },
    // Comms Office
    { id: 'sb_desk_41', kind: 'desk', x: 1800, y: 90, width: 64, height: 34, tall: true, solid: true },
    { id: 'sb_console_42', kind: 'console', x: 1902, y: 250, width: 28, height: 44, tall: true, solid: true },
    { id: 'sb_bookshelf_43', kind: 'bookshelf', x: 1732, y: 330, width: 24, height: 96, tall: true, solid: true },
    // Security Office
    { id: 'sb_cctv_desk_44', kind: 'cctv_desk', x: 1492, y: 560, width: 40, height: 70, tall: true, solid: true },
    { id: 'sb_lockers_45', kind: 'lockers', x: 1712, y: 450, width: 60, height: 24, tall: true, solid: true },
    { id: 'sb_desk_46', kind: 'desk', x: 1600, y: 594, width: 70, height: 36, tall: true, solid: true },
    { id: 'sb_filing_cabinet_47', kind: 'filing_cabinet', x: 1838, y: 612, width: 20, height: 20, tall: true, solid: true },
    { id: 'sb_whiteboard_48', kind: 'whiteboard', x: 1910, y: 525, width: 18, height: 40, tall: true, solid: true },
    // East Concourse
    { id: 'sb_planter_49', kind: 'planter', x: 1580, y: 650, width: 90, height: 22, tall: false, solid: true },
    { id: 'sb_sofa_50', kind: 'sofa', x: 1600, y: 740, width: 90, height: 22, tall: false, solid: true },
    { id: 'sb_vending_51', kind: 'vending', x: 1900, y: 680, width: 30, height: 46, tall: true, solid: true },
    // Drone Cargo Bay
    { id: 'sb_helipad_pad_52', kind: 'helipad_pad', x: 1500, y: 880, width: 130, height: 130, tall: false },
    { id: 'sb_crate_53', kind: 'crate', x: 1392, y: 880, width: 46, height: 44, tall: true, solid: true },
    { id: 'sb_crate_54', kind: 'crate', x: 1580, y: 782, width: 52, height: 40, tall: true, solid: true },
    { id: 'sb_pallet_55', kind: 'pallet', x: 1470, y: 1090, width: 56, height: 40, tall: false, solid: true },
    { id: 'sb_forklift_56', kind: 'forklift', x: 1600, y: 1040, width: 46, height: 40, tall: true, solid: true },
    { id: 'sb_barrel_57', kind: 'barrel', x: 1700, y: 1010, width: 26, height: 26, tall: true, solid: true },
    // Battery Vault
    { id: 'sb_generator_58', kind: 'generator', x: 1752, y: 782, width: 34, height: 80, tall: true, solid: true },
    { id: 'sb_solar_panel_59', kind: 'solar_panel', x: 1868, y: 940, width: 60, height: 34, tall: false, solid: true },
    { id: 'sb_cables_60', kind: 'cables', x: 1770, y: 960, width: 60, height: 20, tall: false },
    { id: 'sb_barrel_61', kind: 'barrel', x: 1750, y: 1024, width: 24, height: 26, tall: true, solid: true }
  ],
  botWaypoints: [
    { id: 'sb_w_hub_w', roomId: 'sky_hub', x: 860, y: 600, neighbors: ['sb_w_hub_nw', 'sb_w_hub_sw', 'sb_w_bw'] },
    { id: 'sb_w_hub_nw', roomId: 'sky_hub', x: 890, y: 560, neighbors: ['sb_w_hub_w', 'sb_w_hub_ne'] },
    { id: 'sb_w_hub_ne', roomId: 'sky_hub', x: 1115, y: 560, neighbors: ['sb_w_hub_nw', 'sb_w_hub_e'] },
    { id: 'sb_w_hub_e', roomId: 'sky_hub', x: 1140, y: 700, neighbors: ['sb_w_hub_ne', 'sb_w_hub_s', 'sb_w_be'] },
    { id: 'sb_w_hub_s', roomId: 'sky_hub', x: 1070, y: 745, neighbors: ['sb_w_hub_e', 'sb_w_hub_sw', 'sb_w_gang'] },
    { id: 'sb_w_hub_sw', roomId: 'sky_hub', x: 870, y: 735, neighbors: ['sb_w_hub_s', 'sb_w_hub_w'] },
    { id: 'sb_w_bw', roomId: 'bridge_hub_west', x: 710, y: 600, neighbors: ['sb_w_gal_m', 'sb_w_hub_w'] },
    { id: 'sb_w_be', roomId: 'bridge_hub_east', x: 1290, y: 700, neighbors: ['sb_w_hub_e', 'sb_w_con_w'] },
    { id: 'sb_w_gang', roomId: 'hub_gangway', x: 1070, y: 880, neighbors: ['sb_w_hub_s', 'sb_w_bs_m'] },
    { id: 'sb_w_bs_m', roomId: 'bridge_south', x: 1070, y: 1020, neighbors: ['sb_w_gang', 'sb_w_bs_w', 'sb_w_bs_e'] },
    { id: 'sb_w_bs_w', roomId: 'bridge_south', x: 720, y: 1020, neighbors: ['sb_w_lab_e', 'sb_w_bs_m'] },
    { id: 'sb_w_bs_e', roomId: 'bridge_south', x: 1300, y: 1020, neighbors: ['sb_w_bs_m', 'sb_w_dr_w'] },
    { id: 'sb_w_bn_w', roomId: 'bridge_north', x: 700, y: 330, neighbors: ['sb_w_gal_n', 'sb_w_bn_1'] },
    { id: 'sb_w_bn_1', roomId: 'bridge_north', x: 910, y: 330, neighbors: ['sb_w_bn_w', 'sb_w_bn_2', 'sb_w_obs_w'] },
    { id: 'sb_w_bn_2', roomId: 'bridge_north', x: 1100, y: 330, neighbors: ['sb_w_bn_1', 'sb_w_bn_e', 'sb_w_obs_e'] },
    { id: 'sb_w_bn_e', roomId: 'bridge_north', x: 1300, y: 330, neighbors: ['sb_w_bn_2', 'sb_w_es_w'] },
    { id: 'sb_w_obs_w', roomId: 'observatory', x: 910, y: 215, neighbors: ['sb_w_bn_1', 'sb_w_obs_m'] },
    { id: 'sb_w_obs_m', roomId: 'observatory', x: 1000, y: 185, neighbors: ['sb_w_obs_w', 'sb_w_obs_e'] },
    { id: 'sb_w_obs_e', roomId: 'observatory', x: 1095, y: 215, neighbors: ['sb_w_obs_m', 'sb_w_bn_2'] },
    { id: 'sb_w_gal_n', roomId: 'west_gallery', x: 560, y: 310, neighbors: ['sb_w_bn_w', 'sb_w_gal_m', 'sb_w_sv_e'] },
    { id: 'sb_w_gal_m', roomId: 'west_gallery', x: 565, y: 600, neighbors: ['sb_w_bw', 'sb_w_gal_n', 'sb_w_gal_s', 'sb_w_gr_e'] },
    { id: 'sb_w_gal_s', roomId: 'west_gallery', x: 560, y: 690, neighbors: ['sb_w_gal_m', 'sb_w_lab_ne'] },
    { id: 'sb_w_sv_e', roomId: 'relay_server', x: 450, y: 290, neighbors: ['sb_w_gal_n', 'sb_w_sv_m'] },
    { id: 'sb_w_sv_m', roomId: 'relay_server', x: 420, y: 340, neighbors: ['sb_w_sv_e', 'sb_w_sv_s'] },
    { id: 'sb_w_sv_s', roomId: 'relay_server', x: 200, y: 340, neighbors: ['sb_w_sv_m', 'sb_w_gr_n'] },
    { id: 'sb_w_gr_n', roomId: 'greenhouse_deck', x: 205, y: 455, neighbors: ['sb_w_sv_s', 'sb_w_gr_ne', 'sb_w_gr_w'] },
    { id: 'sb_w_gr_ne', roomId: 'greenhouse_deck', x: 425, y: 460, neighbors: ['sb_w_gr_n', 'sb_w_gr_e'] },
    { id: 'sb_w_gr_e', roomId: 'greenhouse_deck', x: 440, y: 590, neighbors: ['sb_w_gr_ne', 'sb_w_gr_s', 'sb_w_gal_m'] },
    { id: 'sb_w_gr_s', roomId: 'greenhouse_deck', x: 360, y: 685, neighbors: ['sb_w_gr_e', 'sb_w_gr_w', 'sb_w_lab_n'] },
    { id: 'sb_w_gr_w', roomId: 'greenhouse_deck', x: 205, y: 685, neighbors: ['sb_w_gr_s', 'sb_w_gr_n'] },
    { id: 'sb_w_lab_n', roomId: 'biomed_lab', x: 360, y: 810, neighbors: ['sb_w_gr_s', 'sb_w_lab_ne', 'sb_w_lab_w'] },
    { id: 'sb_w_lab_ne', roomId: 'biomed_lab', x: 555, y: 805, neighbors: ['sb_w_gal_s', 'sb_w_lab_e', 'sb_w_lab_n'] },
    { id: 'sb_w_lab_e', roomId: 'biomed_lab', x: 550, y: 1020, neighbors: ['sb_w_bs_w', 'sb_w_lab_ne'] },
    { id: 'sb_w_lab_w', roomId: 'biomed_lab', x: 325, y: 860, neighbors: ['sb_w_lab_n', 'sb_w_lab_bay'] },
    { id: 'sb_w_lab_bay', roomId: 'biomed_lab', x: 325, y: 1020, neighbors: ['sb_w_lab_w'] },
    { id: 'sb_w_es_w', roomId: 'espresso_bar', x: 1440, y: 330, neighbors: ['sb_w_bn_e', 'sb_w_es_c'] },
    { id: 'sb_w_es_c', roomId: 'espresso_bar', x: 1600, y: 340, neighbors: ['sb_w_es_w', 'sb_w_es_e', 'sb_w_sec_w'] },
    { id: 'sb_w_es_e', roomId: 'espresso_bar', x: 1660, y: 240, neighbors: ['sb_w_es_c', 'sb_w_co_w'] },
    { id: 'sb_w_co_w', roomId: 'comms_office', x: 1790, y: 240, neighbors: ['sb_w_es_e', 'sb_w_co_s'] },
    { id: 'sb_w_co_s', roomId: 'comms_office', x: 1840, y: 390, neighbors: ['sb_w_co_w', 'sb_w_sec_e'] },
    { id: 'sb_w_sec_w', roomId: 'security_office', x: 1600, y: 500, neighbors: ['sb_w_sec_m', 'sb_w_es_c'] },
    { id: 'sb_w_sec_m', roomId: 'security_office', x: 1640, y: 560, neighbors: ['sb_w_sec_s', 'sb_w_sec_w'] },
    { id: 'sb_w_sec_e', roomId: 'security_office', x: 1830, y: 510, neighbors: ['sb_w_co_s', 'sb_w_sec_s'] },
    { id: 'sb_w_sec_s', roomId: 'security_office', x: 1750, y: 580, neighbors: ['sb_w_sec_e', 'sb_w_sec_m', 'sb_w_con_m'] },
    { id: 'sb_w_con_w', roomId: 'east_concourse', x: 1445, y: 700, neighbors: ['sb_w_be', 'sb_w_con_1'] },
    { id: 'sb_w_con_1', roomId: 'east_concourse', x: 1490, y: 705, neighbors: ['sb_w_con_w', 'sb_w_con_m', 'sb_w_dr_n'] },
    { id: 'sb_w_con_m', roomId: 'east_concourse', x: 1750, y: 705, neighbors: ['sb_w_con_1', 'sb_w_con_e', 'sb_w_sec_s'] },
    { id: 'sb_w_con_e', roomId: 'east_concourse', x: 1850, y: 705, neighbors: ['sb_w_con_m', 'sb_w_ba_n'] },
    { id: 'sb_w_dr_n', roomId: 'drone_cargo', x: 1490, y: 830, neighbors: ['sb_w_con_1', 'sb_w_dr_w', 'sb_w_dr_e'] },
    { id: 'sb_w_dr_w', roomId: 'drone_cargo', x: 1440, y: 1020, neighbors: ['sb_w_bs_e', 'sb_w_dr_n', 'sb_w_dr_s'] },
    { id: 'sb_w_dr_e', roomId: 'drone_cargo', x: 1680, y: 940, neighbors: ['sb_w_dr_s', 'sb_w_ba_w', 'sb_w_dr_n'] },
    { id: 'sb_w_dr_s', roomId: 'drone_cargo', x: 1560, y: 1035, neighbors: ['sb_w_dr_w', 'sb_w_dr_e'] },
    { id: 'sb_w_ba_w', roomId: 'battery_vault', x: 1790, y: 930, neighbors: ['sb_w_dr_e', 'sb_w_ba_n'] },
    { id: 'sb_w_ba_n', roomId: 'battery_vault', x: 1830, y: 830, neighbors: ['sb_w_ba_w', 'sb_w_con_e'] }
  ]
};

export const SKYBRIDGE_13_META: MapCatalogMeta = {
  subtitle: '10 Rooms · Twin towers, parallel glass bridges',
  sizeClass: 'small',
  recommendedMin: 6,
  recommendedMax: 8
};
