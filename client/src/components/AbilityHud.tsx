import {
  ROLE_SPECS,
  SOCIAL_CONSTANTS,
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
  Ghost,
  Hand,
  Megaphone,
  Radio,
  Search,
  Shield,
  Skull,
  Sparkles,
  Trash2,
  UserCheck,
  Wrench
} from 'lucide-react';
import type { InteractionTarget } from '../engine/interactions';
import type { GameActions } from '../net/gameActions';
import { keyLabel } from '../settings/bindings';
import { useSettings } from '../settings/settings';

interface AbilityHudProps {
  arena: ArenaBlueprint;
  privateState: PlayerPrivateState | null;
  cctvState: CctvPrivateState;
  interaction: InteractionTarget | null;
  reportAvailable: boolean;
  qTargetAvailable: boolean;
  actions: GameActions;
  onInteractDown: () => void;
  onInteractUp: () => void;
  onToggleSabotageMenu: () => void;
}

interface CircleBtnSpec {
  id: string;
  keyCap: string;
  label: string;
  cooldownSec: number;
  maxCooldownSec: number;
  charges?: number | null;
  activeLabel?: string;
  disabled: boolean;
  pulse?: boolean;
  ringColor: string;
  bgClass: string;
  Icon: typeof Skull;
  onClick?: () => void;
  onPointerDown?: () => void;
  onPointerUp?: () => void;
}

function CircularGameButton({ btn }: { btn: CircleBtnSpec }) {
  const Icon = btn.Icon;
  const cdRatio =
    btn.cooldownSec > 0 && btn.maxCooldownSec > 0
      ? Math.min(1, btn.cooldownSec / btn.maxCooldownSec)
      : 0;
  const radius = 31;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - cdRatio);

  return (
    <button
      type="button"
      disabled={btn.disabled}
      onClick={e => {
        e.currentTarget.blur();
        btn.onClick?.();
      }}
      onPointerDown={btn.onPointerDown}
      onPointerUp={btn.onPointerUp}
      onPointerLeave={btn.onPointerUp}
      onPointerCancel={btn.onPointerUp}
      className={`group relative flex h-[78px] w-[78px] touch-none max-sm:h-[60px] max-sm:w-[60px] flex-col items-center justify-center rounded-full border-[3px] font-mono shadow-[0_8px_24px_rgba(0,0,0,0.65)] backdrop-blur-sm transition active:scale-95 disabled:cursor-not-allowed disabled:opacity-35 ${btn.bgClass} ${
        btn.pulse && !btn.disabled ? 'animate-pulse ring-4 ring-white/25' : ''
      }`}
    >
      {/* Radial Cooldown Ring */}
      {cdRatio > 0 && (
        <svg viewBox="0 0 74 74" className="pointer-events-none absolute -inset-[3px] h-[calc(100%+6px)] w-[calc(100%+6px)] -rotate-90">
          <circle
            cx="37"
            cy="37"
            r={radius}
            fill="none"
            stroke={btn.ringColor}
            strokeWidth="4"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            strokeLinecap="round"
          />
        </svg>
      )}

      {/* Keycap Badge */}
      <span className="absolute -top-1.5 -left-1 rounded-md border border-slate-700 bg-[#0B0F19] px-1.5 py-0.5 text-[9.5px] font-black text-slate-200 shadow">
        {btn.keyCap}
      </span>

      {/* Charges Pill */}
      {btn.charges !== undefined && btn.charges !== null && (
        <span className="absolute -top-1.5 -right-1 rounded-full border border-slate-700 bg-[#0B0F19] px-1.5 py-0.5 text-[9.5px] font-black text-amber-300 shadow">
          ×{btn.charges}
        </span>
      )}

      {btn.cooldownSec > 0 ? (
        <span className="text-xl font-black text-white drop-shadow">
          {Math.ceil(btn.cooldownSec)}
        </span>
      ) : (
        <Icon className="h-6 w-6 drop-shadow" />
      )}

      <span className="mt-0.5 max-w-[62px] truncate text-[9.5px] max-sm:max-w-[52px] max-sm:text-[8.5px] font-black tracking-wide uppercase">
        {btn.activeLabel ?? btn.label}
      </span>
    </button>
  );
}

export function AbilityHud({
  arena,
  privateState,
  cctvState,
  interaction,
  reportAvailable,
  qTargetAvailable,
  actions,
  onInteractDown,
  onInteractUp,
  onToggleSabotageMenu
}: AbilityHudProps) {
  const { bindings } = useSettings();
  if (!privateState) return null;

  const spec = ROLE_SPECS[privateState.role];

  // Shaft travel dock when inside a Service Shaft
  if (privateState.alive && privateState.inShaftId) {
    return (
      <div className="absolute right-4 bottom-4 z-20 flex flex-wrap items-center justify-end gap-2">
        {privateState.shaftLinks.map((linkId, idx) => {
          const dest = arena.shafts.find(s => s.id === linkId);
          const roomName = arena.rooms.find(r => r.id === dest?.roomId)?.name ?? linkId;
          return (
            <button
              key={linkId}
              type="button"
              onClick={() => actions.shaftMove(linkId)}
              className="flex items-center gap-2 rounded-2xl border-2 border-cyan-400/70 bg-[#0B1220]/95 px-3.5 py-2.5 font-mono text-xs font-black text-cyan-100 shadow-2xl transition hover:bg-cyan-500/25"
            >
              <span className="rounded bg-cyan-500/30 px-1.5 py-0.5 text-[10px]">{idx + 1}</span>
              <span>{roomName}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={actions.shaftToggle}
          className="flex items-center gap-2 rounded-2xl border-2 border-amber-400/70 bg-amber-500/25 px-3.5 py-2.5 font-mono text-xs font-black text-amber-100 shadow-2xl transition hover:bg-amber-500/35"
        >
          <span className="rounded bg-amber-400/30 px-1.5 py-0.5 text-[10px]">{keyLabel(bindings.shaft)}</span>
          <span>EXIT VENT</span>
        </button>
      </div>
    );
  }

  const buttons: CircleBtnSpec[] = [];

  // 1. Primary Role / Killer Powers (living only)
  if (privateState.alive) {
    if (roleCanTakedown(privateState.role)) {
      const cd = privateState.takedownCooldownSec ?? 0;
      const ready = cd <= 0 && qTargetAvailable && !cctvState.active;
      buttons.push({
        id: 'q_kill',
        keyCap: keyLabel(bindings.takedown),
        label: 'KILL',
        cooldownSec: cd,
        maxCooldownSec: 25,
        disabled: !ready,
        pulse: ready,
        ringColor: '#FB7185',
        bgClass: ready
          ? 'border-rose-300 bg-rose-600/95 text-white shadow-[0_0_28px_rgba(244,63,94,0.6)] hover:bg-rose-500'
          : 'border-rose-500/45 bg-rose-950/80 text-rose-200',
        Icon: Skull,
        onClick: () => actions.q()
      });
    } else if (privateState.role === 'night_guard') {
      const ready = privateState.stunShotAvailable && qTargetAvailable && !cctvState.active;
      buttons.push({
        id: 'q_stun',
        keyCap: keyLabel(bindings.takedown),
        label: 'STUN',
        cooldownSec: 0,
        maxCooldownSec: 1,
        charges: privateState.stunShotAvailable ? 1 : 0,
        disabled: !ready,
        pulse: ready,
        ringColor: '#38BDF8',
        bgClass: ready
          ? 'border-sky-300 bg-sky-500/95 text-slate-950 shadow-[0_0_26px_rgba(56,189,248,0.6)] hover:bg-sky-400'
          : 'border-sky-500/45 bg-sky-950/80 text-sky-200',
        Icon: Crosshair,
        onClick: () => actions.q()
      });
    }

    switch (privateState.role) {
      case 'detective':
        buttons.push({
          id: 'f_forensics',
          keyCap: keyLabel(bindings.primary),
          label: 'SCAN',
          cooldownSec: privateState.primaryCooldownSec,
          maxCooldownSec: 25,
          disabled: privateState.primaryCooldownSec > 0 || cctvState.active,
          ringColor: '#22D3EE',
          bgClass: 'border-cyan-400/80 bg-cyan-950/90 text-cyan-100 hover:bg-cyan-900',
          Icon: Search,
          onClick: () => actions.primary()
        });
        buttons.push({
          id: 'g_audit',
          keyCap: keyLabel(bindings.secondary),
          label: 'AUDIT',
          cooldownSec: privateState.secondaryCooldownSec,
          maxCooldownSec: 35,
          charges: privateState.secondaryCharges,
          disabled:
            privateState.secondaryCooldownSec > 0 ||
            (privateState.secondaryCharges ?? 0) <= 0 ||
            cctvState.active,
          ringColor: '#FBBF24',
          bgClass: 'border-amber-400/80 bg-amber-950/90 text-amber-100 hover:bg-amber-900',
          Icon: UserCheck,
          onClick: () => actions.secondary()
        });
        break;

      case 'medic':
        buttons.push({
          id: 'f_shield',
          keyCap: keyLabel(bindings.primary),
          label: 'SHIELD',
          cooldownSec: privateState.primaryCooldownSec,
          maxCooldownSec: 10,
          charges: privateState.primaryCharges,
          disabled: (privateState.primaryCharges ?? 0) <= 0 || cctvState.active,
          ringColor: '#34D399',
          bgClass: 'border-emerald-400/80 bg-emerald-950/90 text-emerald-100 hover:bg-emerald-900',
          Icon: Shield,
          onClick: () => actions.primary()
        });
        break;

      case 'security_lead':
        buttons.push({
          id: 'f_cams',
          keyCap: keyLabel(bindings.primary),
          label: 'CAMS',
          cooldownSec: cctvState.portableCooldownSec,
          maxCooldownSec: 35,
          disabled: cctvState.portableCooldownSec > 0 || cctvState.active,
          ringColor: '#22D3EE',
          bgClass: 'border-cyan-400/80 bg-cyan-950/90 text-cyan-100 hover:bg-cyan-900',
          Icon: Camera,
          onClick: () => actions.primary()
        });
        break;

      case 'mimic':
        buttons.push({
          id: 'f_mimic',
          keyCap: keyLabel(bindings.primary),
          label: 'MIMIC',
          cooldownSec: privateState.primaryActiveSec > 0 ? 0 : privateState.primaryCooldownSec,
          maxCooldownSec: 45,
          activeLabel:
            privateState.primaryActiveSec > 0
              ? `${Math.ceil(privateState.primaryActiveSec)}s`
              : undefined,
          disabled:
            privateState.primaryCooldownSec > 0 ||
            privateState.primaryActiveSec > 0 ||
            cctvState.active,
          ringColor: '#A78BFA',
          bgClass: 'border-violet-400/80 bg-violet-950/90 text-violet-100 hover:bg-violet-900',
          Icon: Eye,
          onClick: () => actions.primary()
        });
        break;

      case 'cleaner':
        buttons.push({
          id: 'f_sweep',
          keyCap: keyLabel(bindings.primary),
          label: 'SWEEP',
          cooldownSec: privateState.primaryCooldownSec,
          maxCooldownSec: 35,
          charges: privateState.primaryCharges,
          disabled:
            privateState.primaryCooldownSec > 0 ||
            (privateState.primaryCharges ?? 0) <= 0 ||
            cctvState.active,
          ringColor: '#A78BFA',
          bgClass: 'border-violet-400/80 bg-violet-950/90 text-violet-100 hover:bg-violet-900',
          Icon: Trash2,
          onClick: () => actions.primary()
        });
        break;

      case 'scapegoat':
        buttons.push({
          id: 'f_beep',
          keyCap: keyLabel(bindings.primary),
          label: 'BEEP',
          cooldownSec: 0,
          maxCooldownSec: 1,
          charges: privateState.primaryCharges,
          disabled: (privateState.primaryCharges ?? 0) <= 0 || cctvState.active,
          ringColor: '#FBBF24',
          bgClass: 'border-amber-400/80 bg-amber-950/90 text-amber-100 hover:bg-amber-900',
          Icon: Radio,
          onClick: () => actions.primary()
        });
        break;

      case 'whistleblower':
        buttons.push({
          id: 'f_leak',
          keyCap: keyLabel(bindings.primary),
          label: `LEAK ${privateState.leakTaggedIds.length}/${privateState.leakTagTarget}`,
          cooldownSec: privateState.primaryCooldownSec,
          maxCooldownSec: 30,
          disabled: privateState.primaryCooldownSec > 0 || cctvState.active,
          ringColor: '#FBBF24',
          bgClass: 'border-amber-400/80 bg-amber-950/90 text-amber-100 hover:bg-amber-900',
          Icon: Sparkles,
          onClick: () => actions.primary()
        });
        break;

      default:
        break;
    }

    if (spec.canUseShafts) {
      buttons.push({
        id: 'v_shaft',
        keyCap: keyLabel(bindings.shaft),
        label: 'VENT',
        cooldownSec: 0,
        maxCooldownSec: 1,
        disabled: cctvState.active,
        ringColor: '#22D3EE',
        bgClass: 'border-slate-400/80 bg-slate-900/90 text-slate-100 hover:bg-slate-800',
        Icon: ArrowDownToLine,
        onClick: actions.shaftToggle
      });
    }

    if (spec.canSabotage) {
      const cd = privateState.sabotageCooldownSec ?? 0;
      buttons.push({
        id: 'tab_sab',
        keyCap: keyLabel(bindings.sabotage),
        label: 'SABOTAGE',
        cooldownSec: cd,
        maxCooldownSec: 30,
        disabled: cctvState.active,
        ringColor: '#FB7185',
        bgClass: 'border-rose-500/80 bg-[#2B0C16]/90 text-rose-100 hover:bg-rose-950',
        Icon: AlertTriangle,
        onClick: onToggleSabotageMenu
      });
    }

    // Iconic REPORT button (always visible for living players, lights up bright crimson in range!)
    buttons.push({
      id: 'r_report',
      keyCap: keyLabel(bindings.report),
      label: 'REPORT',
      cooldownSec: 0,
      maxCooldownSec: 1,
      disabled: !reportAvailable || cctvState.active,
      pulse: reportAvailable,
      ringColor: '#F43F5E',
      bgClass: reportAvailable
        ? 'border-rose-400 bg-rose-600/90 text-white hover:bg-rose-500'
        : 'border-slate-600 bg-slate-900/80 text-slate-400',
      Icon: Megaphone,
      onClick: actions.report
    });
  }

  if (!privateState.alive && privateState.hauntCooldownSec !== null) {
    buttons.push({
      id: 'h_haunt',
      keyCap: keyLabel(bindings.haunt),
      label: 'HAUNT',
      cooldownSec: privateState.hauntCooldownSec,
      maxCooldownSec: SOCIAL_CONSTANTS.HAUNT_COOLDOWN_SEC,
      disabled: privateState.hauntCooldownSec > 0,
      ringColor: '#A78BFA',
      bgClass: 'border-violet-400/80 bg-violet-950/90 text-violet-100 hover:bg-violet-900',
      Icon: Ghost,
      onClick: actions.haunt
    });
  }

  // Iconic USE / FIX / CALL / CAMS button (always visible, adapts dynamically to interaction!)
  const hasUse = Boolean(interaction && !interaction.cooling && interaction.kind !== 'cctv_close');
  const useMeta = !interaction
    ? {
        label: 'USE',
        Icon: Hand,
        bgClass: 'border-slate-600 bg-slate-900/80 text-slate-400'
      }
    : interaction.kind === 'repair'
      ? {
          label: 'HOLD FIX',
          Icon: Wrench,
          bgClass: 'border-rose-300 bg-rose-600/90 text-white hover:bg-rose-500'
        }
      : interaction.kind === 'emergency'
        ? {
            label: 'MEETING',
            Icon: Bell,
            bgClass: 'border-amber-300 bg-amber-500/90 text-slate-950 hover:bg-amber-400'
          }
        : interaction.kind === 'cctv_desk'
          ? {
              label: 'CAMS',
              Icon: Camera,
              bgClass: 'border-cyan-300 bg-cyan-500/90 text-slate-950 hover:bg-cyan-400'
            }
          : {
              label: 'USE',
              Icon: Hand,
              bgClass: 'border-emerald-300 bg-emerald-500/90 text-slate-950 hover:bg-emerald-400'
            };

  buttons.push({
    id: 'e_use',
    keyCap: keyLabel(bindings.interact),
    label: useMeta.label,
    cooldownSec: 0,
    maxCooldownSec: 1,
    disabled: !hasUse,
    pulse: hasUse,
    ringColor: '#34D399',
    bgClass: useMeta.bgClass,
    Icon: useMeta.Icon,
    onPointerDown: onInteractDown,
    onPointerUp: onInteractUp
  });

  return (
    <div className="absolute right-4 bottom-4 z-20 flex flex-wrap items-end justify-end gap-2.5 max-sm:right-3 max-sm:max-w-[200px] max-sm:gap-2">
      {buttons.map(btn => (
        <CircularGameButton key={btn.id} btn={btn} />
      ))}
    </div>
  );
}
