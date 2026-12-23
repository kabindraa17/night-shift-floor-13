import { useEffect } from 'react';
import { ROLE_SPECS, type PlayerPublicState, type PrivateRolePacket } from '@ns13/shared';
import { ShieldAlert, Sparkles, UserCheck } from 'lucide-react';

interface RoleRevealOverlayProps {
  rolePacket: PrivateRolePacket | null;
  players: PlayerPublicState[];
  visible: boolean;
  onDismiss: () => void;
}

export function RoleRevealOverlay({
  rolePacket,
  players,
  visible,
  onDismiss
}: RoleRevealOverlayProps) {
  useEffect(() => {
    if (!visible) return;
    const t = window.setTimeout(onDismiss, 4000);
    return () => window.clearTimeout(t);
  }, [visible, onDismiss]);

  if (!visible || !rolePacket) return null;

  const spec = ROLE_SPECS[rolePacket.role];
  const factionStyle =
    rolePacket.faction === 'antagonist'
      ? {
          border: 'border-rose-500/60',
          badge: 'bg-rose-500/20 text-rose-200 border-rose-500/40',
          title: 'text-rose-300',
          label: 'ANTAGONIST',
          Icon: ShieldAlert
        }
      : rolePacket.faction === 'neutral'
        ? {
            border: 'border-amber-500/60',
            badge: 'bg-amber-500/20 text-amber-200 border-amber-500/40',
            title: 'text-amber-300',
            label: 'THIRD PARTY / SOLO',
            Icon: Sparkles
          }
        : {
            border: 'border-cyan-400/60',
            badge: 'bg-cyan-500/20 text-cyan-200 border-cyan-400/40',
            title: 'text-cyan-200',
            label: 'PROTAGONIST',
            Icon: UserCheck
          };

  const allies = rolePacket.fellowAntagonistIds
    .map(id => players.find(p => p.id === id)?.name)
    .filter((n): n is string => Boolean(n));

  const Icon = factionStyle.Icon;

  return (
    <div
      onClick={onDismiss}
      className="fixed inset-0 z-40 flex cursor-pointer items-center justify-center bg-[#050810]/80 p-4 backdrop-blur-sm"
    >
      <div
        className={`w-full max-w-md rounded-2xl border ${factionStyle.border} bg-night-panel p-6 text-center shadow-2xl`}
      >
        <div className="mb-3 inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-[11px] font-extrabold tracking-widest uppercase">
          <Icon className={`h-3.5 w-3.5 ${factionStyle.title}`} />
          <span className={factionStyle.title}>{factionStyle.label}</span>
        </div>

        <h2 className={`font-mono text-2xl font-black tracking-wide ${factionStyle.title}`}>
          {spec.name.toUpperCase()}
        </h2>

        <p className="mt-3 text-sm leading-relaxed text-slate-300">{spec.summary}</p>

        {allies.length > 0 && (
          <div className="mt-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
            <span className="font-mono font-bold uppercase tracking-wider text-rose-300">
              Fellow Antagonists:{' '}
            </span>
            <span className="font-semibold">{allies.join(', ')}</span>
          </div>
        )}

        <p className="mt-5 font-mono text-[11px] text-slate-500">Click anywhere to begin shift</p>
      </div>
    </div>
  );
}
