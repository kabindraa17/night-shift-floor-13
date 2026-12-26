import type { MapId } from '../types.js';
import type { FloorVariantSpec } from './rearrange.js';

/**
 * Every arrangement the elevator can bring, per map. Each one passes `validateArena` in the tests,
 * so the server can use it without checking again. Lines are x1, y1, x2, y2 on the original map.
 */
export const FLOOR_VARIANT_SPECS: Record<MapId, readonly FloorVariantSpec[]> = {
  basement_b2: [
    // Closed: dispatch_hub - ring_north; evidence_darkroom - records_stacks. Opened: dispatch_hub - ring_south; boiler_fuse - ring_west.
    {
      id: 'v1',
      close: [[800, 520, 920, 520], [1160, 230, 1160, 350]],
      open: [[825, 840, 945, 840], [620, 560, 620, 680]]
    },
    // Closed: dispatch_hub - ring_south; dispatch_hub - ring_west. Opened: records_stacks - ring_north; dispatch_hub - ring_east.
    {
      id: 'v2',
      close: [[1030, 840, 1150, 840], [740, 550, 740, 670]],
      open: [[680, 400, 800, 400], [1200, 565, 1200, 675]]
    },
    // Closed: dispatch_hub - ring_east. Opened: boiler_fuse - pump_hazmat.
    {
      id: 'v3',
      close: [[1200, 690, 1200, 810]],
      open: [[150, 900, 270, 900]]
    },
    // Closed: boiler_fuse - ring_west; evidence_darkroom - ring_north. Opened: boiler_fuse - ring_west; boiler_fuse - pump_hazmat.
    {
      id: 'v4',
      close: [[620, 700, 620, 820], [1180, 400, 1300, 400]],
      open: [[620, 560, 620, 680], [150, 900, 270, 900]]
    },
    // Closed: ring_east - shredding_mail. Opened: records_stacks - ring_north.
    {
      id: 'v5',
      close: [[1320, 590, 1320, 710]],
      open: [[680, 400, 800, 400]]
    },
    // Closed: evidence_darkroom - ring_north; dispatch_hub - ring_east. Opened: dispatch_hub - ring_south; dispatch_hub - ring_east.
    {
      id: 'v6',
      close: [[1180, 400, 1300, 400], [1200, 690, 1200, 810]],
      open: [[825, 840, 945, 840], [1200, 565, 1200, 675]]
    },
    // Closed: boiler_fuse - pump_hazmat. Opened: boiler_fuse - pump_hazmat.
    {
      id: 'v7',
      close: [[300, 900, 420, 900]],
      open: [[150, 900, 270, 900]]
    },
    // Closed: ring_east - shredding_mail; dispatch_hub - ring_south. Opened: records_stacks - ring_north; dispatch_hub - ring_east.
    {
      id: 'v8',
      close: [[1320, 590, 1320, 710], [1030, 840, 1150, 840]],
      open: [[680, 400, 800, 400], [1200, 565, 1200, 675]]
    }
  ],
  skybridge_13: [
    // Closed: biomed_lab - bridge_south; greenhouse_deck - west_gallery. Opened: greenhouse_deck - relay_server; drone_cargo - east_concourse.
    {
      id: 'v1',
      close: [[620, 965, 620, 1075], [500, 530, 500, 650]],
      open: [[365, 390, 485, 390], [1590, 770, 1710, 770]],
      clear: ['sb_barrel_24', 'sb_sofa_50', 'sb_crate_54']
    },
    // Closed: bridge_south - drone_cargo. Opened: greenhouse_deck - west_gallery.
    {
      id: 'v2',
      close: [[1380, 965, 1380, 1075]],
      open: [[500, 405, 500, 515]],
      clear: ['sb_barrel_24', 'sb_planter_33']
    },
    // Closed: biomed_lab - greenhouse_deck. Opened: comms_office - espresso_bar.
    {
      id: 'v3',
      close: [[300, 740, 420, 740]],
      open: [[1720, 315, 1720, 425]],
      clear: ['sb_plant_38', 'sb_bookshelf_43']
    },
    // Closed: greenhouse_deck - relay_server; biomed_lab - west_gallery. Opened: greenhouse_deck - relay_server; comms_office - espresso_bar.
    {
      id: 'v4',
      close: [[140, 390, 260, 390], [505, 740, 615, 740]],
      open: [[365, 390, 485, 390], [1720, 315, 1720, 425]],
      clear: ['sb_barrel_24', 'sb_plant_38', 'sb_bookshelf_43']
    },
    // Closed: espresso_bar - security_office. Opened: greenhouse_deck - west_gallery.
    {
      id: 'v5',
      close: [[1540, 440, 1660, 440]],
      open: [[500, 405, 500, 515]],
      clear: ['sb_barrel_24', 'sb_planter_33']
    },
    // Closed: drone_cargo - east_concourse. Opened: drone_cargo - east_concourse.
    {
      id: 'v6',
      close: [[1430, 770, 1550, 770]],
      open: [[1590, 770, 1710, 770]],
      clear: ['sb_sofa_50', 'sb_crate_54']
    },
    // Closed: relay_server - west_gallery; comms_office - espresso_bar. Opened: greenhouse_deck - relay_server; comms_office - espresso_bar.
    {
      id: 'v7',
      close: [[500, 230, 500, 350], [1720, 180, 1720, 300]],
      open: [[365, 390, 485, 390], [1720, 315, 1720, 425]],
      clear: ['sb_barrel_24', 'sb_plant_38', 'sb_bookshelf_43']
    },
    // Closed: biomed_lab - greenhouse_deck; drone_cargo - east_concourse. Opened: drone_cargo - east_concourse; greenhouse_deck - west_gallery.
    {
      id: 'v8',
      close: [[300, 740, 420, 740], [1430, 770, 1550, 770]],
      open: [[1590, 770, 1710, 770], [500, 405, 500, 515]],
      clear: ['sb_sofa_50', 'sb_crate_54', 'sb_barrel_24', 'sb_planter_33']
    }
  ],
  floor13: [
    // Closed: it_helpdesk - west_hall; open_desks - south_cross. Opened: east_hall - open_desks; hr_records - mail_room.
    {
      id: 'v1',
      close: [[700, 860, 850, 860], [1780, 1410, 1780, 1550]],
      open: [[1850, 1000, 2010, 1000], [860, 1065, 860, 1225]],
      clear: ['f13_hr_cab1']
    },
    // Closed: it_helpdesk - wellness_clinic; generator_room - west_hall. Opened: north_hall - wellness_clinic; breakroom - exec_lounge.
    {
      id: 'v2',
      close: [[1040, 340, 1040, 490], [460, 870, 460, 1030]],
      open: [[1420, 380, 1420, 540], [2100, 425, 2100, 585]]
    },
    // Closed: boardroom - north_hall. Opened: mail_room - west_hall.
    {
      id: 'v3',
      close: [[1430, 760, 1590, 760]],
      open: [[710, 1040, 850, 1040]],
      clear: ['f13_wh_bench']
    },
    // Closed: generator_room - mail_room; mail_room - west_hall. Opened: north_hall - wellness_clinic; mail_room - west_hall.
    {
      id: 'v4',
      close: [[460, 1050, 460, 1190], [540, 1040, 690, 1040]],
      open: [[1420, 380, 1420, 540], [710, 1040, 850, 1040]],
      clear: ['f13_wh_bench']
    },
    // Closed: boardroom - west_hall; boardroom - east_hall. Opened: east_hall - open_desks; breakroom - exec_lounge.
    {
      id: 'v5',
      close: [[1240, 870, 1240, 1030], [1780, 830, 1780, 990]],
      open: [[1850, 1000, 2010, 1000], [2100, 425, 2100, 585]]
    },
    // Closed: hr_records - west_hall. Opened: hr_records - mail_room.
    {
      id: 'v6',
      close: [[1000, 1040, 1150, 1040]],
      open: [[860, 1065, 860, 1225]],
      clear: ['f13_hr_cab1']
    },
    // Closed: east_hall - open_desks; breakroom - exec_lounge. Opened: east_hall - open_desks; breakroom - exec_lounge.
    {
      id: 'v7',
      close: [[2080, 1000, 2230, 1000], [2100, 260, 2100, 410]],
      open: [[1850, 1000, 2010, 1000], [2100, 425, 2100, 585]]
    },
    // Closed: east_hall - security_desk. Opened: hr_records - mail_room.
    {
      id: 'v8',
      close: [[2560, 830, 2560, 980]],
      open: [[860, 1065, 860, 1225]],
      clear: ['f13_hr_cab1']
    }
  ],
  penthouse14: [
    // Closed: battery_bank - robotics_lab; north_gallery - robotics_lab. Opened: north_gallery - observatory; observatory - server_core.
    {
      id: 'v1',
      close: [[560, 700, 710, 700], [900, 555, 900, 690]],
      open: [[1315, 540, 1465, 540], [1300, 375, 1300, 525]],
      clear: ['p14_ob_shelf', 'p14_ng_pl1', 'p14_ob_plant']
    },
    // Closed: robotics_lab - server_core; greenhouse - helipad. Opened: cryo_lab - sky_lounge; atrium_hub - north_gallery.
    {
      id: 'v2',
      close: [[900, 290, 900, 430], [2080, 1240, 2220, 1240]],
      open: [[1480, 1395, 1480, 1545], [1475, 700, 1615, 700]],
      clear: ['p14_ng_bench']
    },
    // Closed: atrium_hub - north_gallery. Opened: atrium_hub - south_walk.
    {
      id: 'v3',
      close: [[1300, 700, 1460, 700]],
      open: [[1225, 1220, 1365, 1220]]
    },
    // Closed: biomed_lab - greenhouse; battery_bank - security_suite. Opened: cryo_lab - sky_lounge; atrium_hub - south_walk.
    {
      id: 'v4',
      close: [[2010, 760, 2160, 760], [700, 1120, 850, 1120]],
      open: [[1480, 1395, 1480, 1545], [1225, 1220, 1365, 1220]]
    },
    // Closed: observatory - server_core; atrium_hub - greenhouse. Opened: north_gallery - observatory; atrium_hub - north_gallery.
    {
      id: 'v5',
      close: [[1300, 220, 1300, 360], [1720, 900, 1720, 1060]],
      open: [[1315, 540, 1465, 540], [1475, 700, 1615, 700]],
      clear: ['p14_ob_shelf', 'p14_ng_pl1', 'p14_ng_bench']
    },
    // Closed: north_gallery - server_core. Opened: observatory - server_core.
    {
      id: 'v6',
      close: [[1010, 540, 1150, 540]],
      open: [[1300, 375, 1300, 525]],
      clear: ['p14_ob_shelf', 'p14_ob_plant']
    },
    // Closed: battery_bank - west_gantry; atrium_hub - south_walk. Opened: observatory - server_core; atrium_hub - north_gallery.
    {
      id: 'v7',
      close: [[960, 820, 960, 960], [1380, 1220, 1540, 1220]],
      open: [[1300, 375, 1300, 525], [1475, 700, 1615, 700]],
      clear: ['p14_ob_shelf', 'p14_ob_plant', 'p14_ng_bench']
    },
    // Closed: north_gallery - observatory. Opened: north_gallery - observatory.
    {
      id: 'v8',
      close: [[1480, 540, 1640, 540]],
      open: [[1315, 540, 1465, 540]],
      clear: ['p14_ob_shelf', 'p14_ng_pl1']
    }
  ]
};
