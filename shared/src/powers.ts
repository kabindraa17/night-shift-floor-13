import type { RoleId } from './types.js';

export const POWER_CONSTANTS = {
  TAKEDOWN_RANGE: 80,
  INITIAL_COOLDOWN_SEC: 10,
  STUN_RANGE: 220,
  SHIELD_RANGE: 120,
  AUDIT_RANGE: 130,
  AUDIT_COOLDOWN_SEC: 35,
  AUDIT_CHARGES: 2,
  FORENSICS_RANGE: 85,
  FORENSICS_COOLDOWN_SEC: 25,
  MIMIC_RANGE: 180,
  MIMIC_COOLDOWN_SEC: 45,
  MIMIC_DURATION_SEC: 12,
  SWEEP_RANGE: 90,
  SWEEP_COOLDOWN_SEC: 35,
  SWEEP_CHARGES: 2,
  SWEEP_FOOTPRINT_RADIUS: 250,
  LEAK_RANGE: 100,
  LEAK_COOLDOWN_SEC: 30,
  LEAK_GLITCH_DELAY_SEC: 5,
  SHAFT_RANGE: 55,
  FOOTPRINT_LIFETIME_SEC: 6,
  FOOTPRINT_INTERVAL_SEC: 0.3,
  FOOTPRINT_MIN_STEP: 18,
  SHIELD_CLANG_CD_FACTOR: 0.5,
  TASK_INTERACT_RADIUS: 70,
  TASK_CANCEL_RADIUS: 95,
  WITNESS_RADIUS: 350
} as const;

export const SABOTAGE_CONSTANTS = {
  START_DELAY_SEC: 15,
  COOLDOWN_SEC: 30,
  POWER_AUTO_RESTORE_SEC: 60,
  POWER_REPAIR_SEC: 3,
  MELTDOWN_SMALL_SEC: 35,
  MELTDOWN_LARGE_SEC: 45,
  MELTDOWN_HOLD_SEC: 1.5,
  LOCKDOWN_SEC: 10,
  REPAIR_RADIUS: 75
} as const;

export function leakTagTargetFor(playerCount: number): number {
  return playerCount >= 10 ? 4 : 3;
}

export function roleCanTakedown(role: RoleId): boolean {
  return (
    role === 'saboteur' ||
    role === 'mimic' ||
    role === 'cleaner' ||
    role === 'rogue_agent'
  );
}
