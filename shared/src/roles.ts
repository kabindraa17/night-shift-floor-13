import type { Faction, RoleId } from './types.js';

export interface RoleSpec {
  id: RoleId;
  name: string;
  faction: Faction;
  minPlayers: number;
  summary: string;
  abilityKey: string | null;
  abilityCooldownSec: number | null;
  maxCharges: number | null;
  canUseShafts: boolean;
  canSabotage: boolean;
  countsTowardTaskBar: boolean;
  scansFlagged: boolean;
}

export const ROLE_SPECS: Record<RoleId, RoleSpec> = {
  employee: {
    id: 'employee',
    name: 'Employee',
    faction: 'protagonist',
    minPlayers: 6,
    summary: 'Complete Floor 13 tasks and vote out hidden threats.',
    abilityKey: null,
    abilityCooldownSec: null,
    maxCharges: null,
    canUseShafts: false,
    canSabotage: false,
    countsTowardTaskBar: true,
    scansFlagged: false
  },
  detective: {
    id: 'detective',
    name: 'Detective',
    faction: 'protagonist',
    minPlayers: 6,
    summary: 'Sees 6s footprints, runs Forensics (F) on downed bots, and Audits (G) players.',
    abilityKey: 'F / G',
    abilityCooldownSec: 25,
    maxCharges: 2,
    canUseShafts: false,
    canSabotage: false,
    countsTowardTaskBar: true,
    scansFlagged: false
  },
  medic: {
    id: 'medic',
    name: 'Medic',
    faction: 'protagonist',
    minPlayers: 6,
    summary: 'Secretly applies a one-hit Badge Shield (F) to protect a living player each shift.',
    abilityKey: 'F',
    abilityCooldownSec: 0,
    maxCharges: 1,
    canUseShafts: false,
    canSabotage: false,
    countsTowardTaskBar: true,
    scansFlagged: false
  },
  security_lead: {
    id: 'security_lead',
    name: 'Security Lead',
    faction: 'protagonist',
    minPlayers: 6,
    summary: 'Opens Portable CCTV (F, 6s view / 35s CD) from anywhere on the map.',
    abilityKey: 'F',
    abilityCooldownSec: 35,
    maxCharges: null,
    canUseShafts: false,
    canSabotage: false,
    countsTowardTaskBar: true,
    scansFlagged: false
  },
  night_guard: {
    id: 'night_guard',
    name: 'Night Guard',
    faction: 'protagonist',
    minPlayers: 6,
    summary: '1/match Stun Shot (Q) downs a threat—misfiring on an innocent shorts out the Guard.',
    abilityKey: 'Q',
    abilityCooldownSec: 20,
    maxCharges: 1,
    canUseShafts: false,
    canSabotage: false,
    countsTowardTaskBar: true,
    scansFlagged: false
  },
  saboteur: {
    id: 'saboteur',
    name: 'Saboteur',
    faction: 'antagonist',
    minPlayers: 6,
    summary: 'Takedown (Q), traverse Service Shafts (V), and trigger facility Sabotages (Tab).',
    abilityKey: 'Q / V / Tab',
    abilityCooldownSec: 25,
    maxCharges: null,
    canUseShafts: true,
    canSabotage: true,
    countsTowardTaskBar: false,
    scansFlagged: true
  },
  mimic: {
    id: 'mimic',
    name: 'Badge Mimic',
    faction: 'antagonist',
    minPlayers: 6,
    summary: 'Antagonist who can copy a living player’s Shift-Bot appearance and name for 12s (F).',
    abilityKey: 'F',
    abilityCooldownSec: 45,
    maxCharges: null,
    canUseShafts: true,
    canSabotage: true,
    countsTowardTaskBar: false,
    scansFlagged: true
  },
  cleaner: {
    id: 'cleaner',
    name: 'Scene Cleaner',
    faction: 'antagonist',
    minPlayers: 6,
    summary: 'Antagonist who can permanently Sweep Scene (F, 2/match) to erase downed bots and footprints.',
    abilityKey: 'F',
    abilityCooldownSec: 35,
    maxCharges: 2,
    canUseShafts: true,
    canSabotage: true,
    countsTowardTaskBar: false,
    scansFlagged: true
  },
  scapegoat: {
    id: 'scapegoat',
    name: 'Scapegoat',
    faction: 'neutral',
    minPlayers: 6,
    summary: 'Wins solo immediately if voted out in a Meeting. Has 1x/shift Fake Alert Beep (F).',
    abilityKey: 'F',
    abilityCooldownSec: 20,
    maxCharges: 1,
    canUseShafts: false,
    canSabotage: false,
    countsTowardTaskBar: false,
    scansFlagged: false
  },
  whistleblower: {
    id: 'whistleblower',
    name: 'Whistleblower',
    faction: 'neutral',
    minPlayers: 6,
    summary: 'Secretly Leak Tag (F) 3 unique players (4 in 10–12p) to win solo.',
    abilityKey: 'F',
    abilityCooldownSec: 30,
    maxCharges: null,
    canUseShafts: false,
    canSabotage: false,
    countsTowardTaskBar: false,
    scansFlagged: true
  },
  rogue_agent: {
    id: 'rogue_agent',
    name: 'Rogue Agent',
    faction: 'neutral',
    minPlayers: 7,
    summary: 'Hidden third-party killer unknown to all factions. Downs anyone (Q), uses Shafts (V), wins solo at 1v1.',
    abilityKey: 'Q / V',
    abilityCooldownSec: 25,
    maxCharges: null,
    canUseShafts: true,
    canSabotage: false,
    countsTowardTaskBar: false,
    scansFlagged: true
  }
};
