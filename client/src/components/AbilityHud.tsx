import {
  ROLE_SPECS,
  roleCanTakedown,
  type ArenaBlueprint,
  type CctvPrivateState,
  type PlayerPrivateState
} from '@ns13/shared';
import {
  AlertTriangle,
  ArrowDownToLine,
  Bell,
  Camera,
  Crosshair,
  Eye,
  Megaphone,
  Radio,
  Search,
  Shield,
  Skull,
  Sparkles,
  Trash2,
  UserCheck
} from 'lucide-react';
import type { GameActions } from '../net/gameActions';

interface AbilityHudProps {
  arena: ArenaBlueprint;
  privateState: PlayerPrivateState | null;
  cctvState: CctvPrivateState;
  reportAvailable: boolean;
  emergencyAvailable: boolean;
  actions: GameActions;
  onToggleSabotageMenu: () => void;
}

interface ActionBtnSpec {
  keyCap: string;
  label: string;
  cooldownSec: number;
  charges?: number | null;
  activeLabel?: string;
  disabled: boolean;
  tone: 'danger' | 'cyan' | 'emerald' | 'amber' | 'violet';
  Icon: typeof Skull;
  onClick: () => void;
}

const TONE_CLASSES: Record<ActionBtnSpec['tone'], string> = {
  danger: 'border-rose-500/50 bg-rose-500/15 text-rose-100 hover:bg-rose-500/25',
  cyan: 'border-cyan-400/50 bg-cyan-500/15 text-cyan-100 hover:bg-cyan-500/25',
  emerald: 'border-emerald-400/50 bg-emerald-500/15 text-emerald-100 hover:bg-emerald-500/25',
  amber: 'border-amber-400/50 bg-amber-500/15 text-amber-100 hover:bg-amber-500/25',
  violet: 'border-violet-400/50 bg-violet-500/15 text-violet-100 hover:bg-violet-500/25'
};

export function AbilityHud({
  arena,
  privateState,
  cctvState,
  reportAvailable,
  emergencyAvailable,
  actions,
  onToggleSabotageMenu
}: AbilityHudProps) {
  if (!privateState || !privateState.alive) return null;

  const spec = ROLE_SPECS[privateState.role];

  // If inside a Service Shaft, show shaft travel & exit controls
  if (privateState.inShaftId) {
    return (
      <div className="absolute right-3 bottom-3 z-20 flex flex-wrap items-center justify-end gap-2">
        {privateState.shaftLinks.map((linkId, idx) => {
          const dest = arena.shafts.find(s => s.id === linkId);
          const roomName = arena.rooms.find(r => r.id === dest?.roomId)?.name ?? linkId;
          return (
            <button
              key={linkId}
              type="button"
              onClick={() => actions.shaftMove(linkId)}
              className="flex items-center gap-2 rounded-xl border border-cyan-400/60 bg-[#0B0F19]/92 px-3 py-2 font-mono text-xs font-bold text-cyan-200 shadow-lg transition hover:bg-cyan-500/20"
            >
              <span className="rounded bg-cyan-500/25 px-1.5 py-0.5 text-[10px]">{idx + 1}</span>
              <span>{roomName}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={actions.shaftToggle}
          className="flex items-center gap-2 rounded-xl border border-amber-400/60 bg-amber-500/20 px-3 py-2 font-mono text-xs font-bold text-amber-100 shadow-lg transition hover:bg-amber-500/30"
        >
          <span className="rounded bg-amber-400/30 px-1.5 py-0.5 text-[10px]">V</span>
          <span>Exit Shaft</span>
        </button>
      </div>
    );
  }

  const buttons: ActionBtnSpec[] = [];

  if (reportAvailable) {
    buttons.push({
      keyCap: 'R',
      label: 'Report',
      cooldownSec: 0,
      disabled: cctvState.active,
      tone: 'danger',
      Icon: Megaphone,
      onClick: actions.report
    });
  }

  if (emergencyAvailable) {
    buttons.push({
      keyCap: 'E',
      label: 'Meeting',
      cooldownSec: 0,
      disabled: cctvState.active,
      tone: 'amber',
      Icon: Bell,
      onClick: actions.emergency
    });
  }

  // Q ability
  if (roleCanTakedown(privateState.role)) {
    const cd = privateState.takedownCooldownSec ?? 0;
    buttons.push({
      keyCap: 'Q',
      label: 'Takedown',
      cooldownSec: cd,
      disabled: cd > 0 || cctvState.active,
      tone: 'danger',
      Icon: Skull,
      onClick: actions.q
    });
  } else if (privateState.role === 'night_guard') {
    buttons.push({
      keyCap: 'Q',
      label: 'Stun Shot',
      cooldownSec: 0,
      charges: privateState.stunShotAvailable ? 1 : 0,
      disabled: !privateState.stunShotAvailable || cctvState.active,
      tone: 'cyan',
      Icon: Crosshair,
      onClick: actions.q
    });
  }

  // F primary ability
  switch (privateState.role) {
    case 'detective':
      buttons.push({
        keyCap: 'F',
        label: 'Forensics',
        cooldownSec: privateState.primaryCooldownSec,
        disabled: privateState.primaryCooldownSec > 0 || cctvState.active,
        tone: 'cyan',
        Icon: Search,
        onClick: actions.primary
      });
      buttons.push({
        keyCap: 'G',
        label: 'Audit',
        cooldownSec: privateState.secondaryCooldownSec,
        charges: privateState.secondaryCharges,
        disabled:
          privateState.secondaryCooldownSec > 0 ||
          (privateState.secondaryCharges ?? 0) <= 0 ||
          cctvState.active,
        tone: 'amber',
        Icon: UserCheck,
        onClick: actions.secondary
      });
      break;

    case 'medic':
      buttons.push({
        keyCap: 'F',
        label: 'Badge Shield',
        cooldownSec: privateState.primaryCooldownSec,
        charges: privateState.primaryCharges,
        disabled: (privateState.primaryCharges ?? 0) <= 0 || cctvState.active,
        tone: 'emerald',
        Icon: Shield,
        onClick: actions.primary
      });
      break;

    case 'security_lead':
      buttons.push({
        keyCap: 'F',
        label: 'Portable Cam',
        cooldownSec: cctvState.portableCooldownSec,
        disabled: cctvState.portableCooldownSec > 0 || cctvState.active,
        tone: 'cyan',
        Icon: Camera,
        onClick: actions.primary
      });
      break;

    case 'mimic':
      buttons.push({
        keyCap: 'F',
        label: 'Badge Mimic',
        cooldownSec: privateState.primaryActiveSec > 0 ? 0 : privateState.primaryCooldownSec,
        activeLabel:
          privateState.primaryActiveSec > 0
            ? `${Math.ceil(privateState.primaryActiveSec)}s`
            : undefined,
        disabled:
          privateState.primaryCooldownSec > 0 ||
          privateState.primaryActiveSec > 0 ||
          cctvState.active,
        tone: 'violet',
        Icon: Eye,
        onClick: actions.primary
      });
      break;

    case 'cleaner':
      buttons.push({
        keyCap: 'F',
        label: 'Sweep Scene',
        cooldownSec: privateState.primaryCooldownSec,
        charges: privateState.primaryCharges,
        disabled:
          privateState.primaryCooldownSec > 0 ||
          (privateState.primaryCharges ?? 0) <= 0 ||
          cctvState.active,
        tone: 'violet',
        Icon: Trash2,
        onClick: actions.primary
      });
      break;

    case 'scapegoat':
      buttons.push({
        keyCap: 'F',
        label: 'Alert Beep',
        cooldownSec: 0,
        charges: privateState.primaryCharges,
        disabled: (privateState.primaryCharges ?? 0) <= 0 || cctvState.active,
        tone: 'amber',
        Icon: Radio,
        onClick: actions.primary
      });
      break;

    case 'whistleblower':
      buttons.push({
        keyCap: 'F',
        label: `Leak (${privateState.leakTaggedIds.length}/${privateState.leakTagTarget})`,
        cooldownSec: privateState.primaryCooldownSec,
        disabled: privateState.primaryCooldownSec > 0 || cctvState.active,
        tone: 'amber',
        Icon: Sparkles,
        onClick: actions.primary
      });
      break;

    default:
      break;
  }

  // V Service Shafts
  if (spec.canUseShafts) {
    buttons.push({
      keyCap: 'V',
      label: 'Shaft',
      cooldownSec: 0,
      disabled: cctvState.active,
      tone: 'cyan',
      Icon: ArrowDownToLine,
      onClick: actions.shaftToggle
    });
  }

  // Tab Sabotage Menu
  if (spec.canSabotage) {
    const cd = privateState.sabotageCooldownSec ?? 0;
    buttons.push({
      keyCap: 'Tab',
      label: 'Sabotage',
      cooldownSec: cd,
      disabled: cctvState.active,
      tone: 'danger',
      Icon: AlertTriangle,
      onClick: onToggleSabotageMenu
    });
  }

  if (buttons.length === 0) return null;

  return (
    <div className="absolute right-3 bottom-3 z-20 flex flex-wrap items-center justify-end gap-2">
      {buttons.map(btn => {
        const Icon = btn.Icon;
        return (
          <button
            key={btn.keyCap + btn.label}
            type="button"
            onClick={btn.onClick}
            disabled={btn.disabled}
            className={`relative flex min-w-[92px] flex-col items-center gap-0.5 rounded-xl border px-3 py-2 font-mono text-[11px] font-bold shadow-xl backdrop-blur-sm transition disabled:cursor-not-allowed disabled:opacity-45 ${TONE_CLASSES[btn.tone]}`}
          >
            <div className="flex w-full items-center justify-between gap-2">
              <span className="rounded bg-black/40 px-1.5 py-0.5 text-[10px] font-extrabold">
                {btn.keyCap}
              </span>
              {btn.charges !== undefined && btn.charges !== null && (
                <span className="text-[10px] opacity-85">×{btn.charges}</span>
              )}
            </div>
            <Icon className="my-0.5 h-4 w-4" />
            <span className="truncate">{btn.label}</span>
            {btn.activeLabel ? (
              <span className="text-[10px] text-emerald-300">ACTIVE {btn.activeLabel}</span>
            ) : btn.cooldownSec > 0 ? (
              <span className="text-[10px] text-slate-300">{Math.ceil(btn.cooldownSec)}s</span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
