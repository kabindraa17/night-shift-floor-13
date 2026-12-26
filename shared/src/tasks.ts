import type { TaskTier, TaskType } from './types.js';

export type TaskPrimitive = 'drag_to_target' | 'timing_hold' | 'two_stage' | 'pattern' | 'ordered_tap' | 'tune';
export type VisualProofKind = 'fuse' | 'server' | 'scan';

export interface TaskDef {
  type: TaskType;
  name: string;
  tier: TaskTier;
  primitive: TaskPrimitive;
  variant: string;
  steps: number;
  minStepSec: number;
  visualProof: VisualProofKind | null;
  stepLabels: string[];
}

export const TASK_DEFS: Record<TaskType, TaskDef> = {
  keycard_swipe: {
    type: 'keycard_swipe',
    name: 'Keycard Swipe',
    tier: 'common',
    primitive: 'drag_to_target',
    variant: 'swipe',
    steps: 1,
    minStepSec: 1.0,
    visualProof: null,
    stepLabels: ['Swipe badge steadily across reader']
  },
  patch_wall_cables: {
    type: 'patch_wall_cables',
    name: 'Patch Wall Cables',
    tier: 'common',
    primitive: 'drag_to_target',
    variant: 'wires',
    steps: 3,
    minStepSec: 1.2,
    visualProof: null,
    stepLabels: ['Patch junction box 1', 'Patch junction box 2', 'Patch junction box 3']
  },
  doc_shred: {
    type: 'doc_shred',
    name: 'Shred Confidential Files',
    tier: 'short',
    primitive: 'timing_hold',
    variant: 'hold',
    steps: 1,
    minStepSec: 2.0,
    visualProof: null,
    stepLabels: ['Hold feed to shred documents']
  },
  espresso_cal: {
    type: 'espresso_cal',
    name: 'Calibrate Espresso Machine',
    tier: 'short',
    primitive: 'timing_hold',
    variant: 'timing',
    steps: 1,
    minStepSec: 1.2,
    visualProof: null,
    stepLabels: ['Lock pressure gauge in optimal zone']
  },
  printer_jam: {
    type: 'printer_jam',
    name: 'Clear Printer Jam',
    tier: 'short',
    primitive: 'drag_to_target',
    variant: 'clear',
    steps: 1,
    minStepSec: 1.2,
    visualProof: null,
    stepLabels: ['Pull jammed sheets out of tray']
  },
  ac_thermostat: {
    type: 'ac_thermostat',
    name: 'Balance AC Thermostat',
    tier: 'short',
    primitive: 'timing_hold',
    variant: 'timing',
    steps: 1,
    minStepSec: 1.2,
    visualProof: null,
    stepLabels: ['Stabilize thermal dial in green band']
  },
  sort_mail: {
    type: 'sort_mail',
    name: 'Sort Incoming Mail',
    tier: 'short',
    primitive: 'drag_to_target',
    variant: 'sort',
    steps: 1,
    minStepSec: 1.5,
    visualProof: null,
    stepLabels: ['Route envelopes to department bins']
  },
  clean_vent_filter: {
    type: 'clean_vent_filter',
    name: 'Clean Vent Filter',
    tier: 'short',
    primitive: 'drag_to_target',
    variant: 'clear',
    steps: 1,
    minStepSec: 1.5,
    visualProof: null,
    stepLabels: ['Drag debris clear of intake grate']
  },
  align_radar: {
    type: 'align_radar',
    name: 'Align Comms Radar',
    tier: 'short',
    primitive: 'timing_hold',
    variant: 'timing',
    steps: 1,
    minStepSec: 1.2,
    visualProof: null,
    stepLabels: ['Capture carrier signal on target band']
  },
  data_backup: {
    type: 'data_backup',
    name: 'Facility Data Backup',
    tier: 'long',
    primitive: 'two_stage',
    variant: 'transfer',
    steps: 2,
    minStepSec: 3.0,
    visualProof: null,
    stepLabels: ['Download archive packet', 'Upload packet to backup server']
  },
  reboot_code: {
    type: 'reboot_code',
    name: 'Security Reboot Code',
    tier: 'long',
    primitive: 'two_stage',
    variant: 'pin',
    steps: 2,
    minStepSec: 1.5,
    visualProof: null,
    stepLabels: ['Read generated 4-digit PIN', 'Enter PIN at Terminal B']
  },
  supply_delivery: {
    type: 'supply_delivery',
    name: 'Supply Crate Delivery',
    tier: 'long',
    primitive: 'two_stage',
    variant: 'transfer',
    steps: 2,
    minStepSec: 1.5,
    visualProof: null,
    stepLabels: ['Sign out supply manifest', 'Deliver crate to dropoff dock']
  },
  fuse_align: {
    type: 'fuse_align',
    name: 'Align Fuse Strip',
    tier: 'long',
    primitive: 'timing_hold',
    variant: 'hold',
    steps: 1,
    minStepSec: 3.5,
    visualProof: 'fuse',
    stepLabels: ['Hold breaker bar to energize ceiling strip']
  },
  server_ping: {
    type: 'server_ping',
    name: 'Server Diagnostic Ping',
    tier: 'long',
    primitive: 'timing_hold',
    variant: 'hold',
    steps: 1,
    minStepSec: 3.5,
    visualProof: 'server',
    stepLabels: ['Hold diagnostic ping to verify server racks']
  },
  clinic_scan: {
    type: 'clinic_scan',
    name: 'Wellness Bio-Scan',
    tier: 'long',
    primitive: 'timing_hold',
    variant: 'hold',
    steps: 1,
    minStepSec: 3.5,
    visualProof: 'scan',
    stepLabels: ['Hold position for biometric scan ring']
  },
  badge_pattern: {
    type: 'badge_pattern',
    name: 'Badge Pattern Lock',
    tier: 'short',
    primitive: 'pattern',
    variant: 'pattern',
    steps: 1,
    minStepSec: 2.5,
    visualProof: null,
    stepLabels: ['Repeat the light sequence on the badge pad']
  },
  stock_vending: {
    type: 'stock_vending',
    name: 'Restock Vending Machine',
    tier: 'short',
    primitive: 'ordered_tap',
    variant: 'vending',
    steps: 1,
    minStepSec: 2.0,
    visualProof: null,
    stepLabels: ['Load the snacks in the order on the slip']
  },
  tune_intercom: {
    type: 'tune_intercom',
    name: 'Tune Night Intercom',
    tier: 'long',
    primitive: 'tune',
    variant: 'wave',
    steps: 1,
    minStepSec: 3.0,
    visualProof: null,
    stepLabels: ['Match the carrier wave until the static clears']
  }
};

export const CORE_TASK_TYPES: readonly TaskType[] = [
  'keycard_swipe',
  'patch_wall_cables',
  'doc_shred',
  'espresso_cal',
  'printer_jam',
  'ac_thermostat',
  'sort_mail',
  'clean_vent_filter',
  'align_radar',
  'data_backup',
  'reboot_code',
  'supply_delivery',
  'fuse_align',
  'server_ping',
  'badge_pattern',
  'stock_vending',
  'tune_intercom'
];

export function tierCountsFor(total: number): {
  commons: number;
  shorts: number;
  longs: number;
} {
  const commons = total >= 8 ? 2 : 1;
  const longs = total <= 4 ? 1 : total >= 8 ? 3 : 2;
  const shorts = Math.max(0, total - commons - longs);
  return { commons, shorts, longs };
}
