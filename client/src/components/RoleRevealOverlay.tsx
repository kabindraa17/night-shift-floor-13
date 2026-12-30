import { useEffect } from 'react';
import { ROLE_SPECS, type PlayerPublicState, type PrivateRolePacket } from '@ns13/shared';
import { BotAvatar } from './BotAvatar';

interface RoleRevealOverlayProps {
  rolePacket: PrivateRolePacket | null;
  players: PlayerPublicState[];
  localPlayerId: string;
  visible: boolean;
  /** In The Offer everyone starts the same, so there is no role to reveal. */
  theOffer: boolean;
  onDismiss: () => void;
}

export function RoleRevealOverlay({
  rolePacket,
  players,
  localPlayerId,
  visible,
  theOffer,
  onDismiss
}: RoleRevealOverlayProps) {
  useEffect(() => {
    if (!visible) return;
    const t = window.setTimeout(onDismiss, theOffer ? 9000 : 4200);
    return () => window.clearTimeout(t);
  }, [visible, theOffer, onDismiss]);

  if (!visible || !rolePacket) return null;

  const spec = ROLE_SPECS[rolePacket.role];
  const local = players.find(p => p.id === localPlayerId);
  const fellowSet = new Set(rolePacket.fellowAntagonistIds);

  // Among Us–style lineup:
  // - Protagonist: sees entire crew lineup centered on self
  // - Antagonist: sees self + fellow antagonists under crimson spotlight
  // - Neutral: sees self solo under amber/violet spotlight
  const lineup =
    rolePacket.faction === 'antagonist'
      ? players.filter(p => p.id === localPlayerId || fellowSet.has(p.id))
      : rolePacket.faction === 'neutral'
        ? local
          ? [local]
          : []
        : players.slice(0, 12);

  const theme = theOffer
    ? {
        headline: 'THE OFFER',
        headlineColor: 'text-rose-300',
        glow: 'from-rose-600/30 via-rose-900/10 to-transparent',
        pill: 'border-slate-400/60 bg-slate-500/20 text-slate-100',
        tagline: 'Nobody here is a killer. Not yet.'
      }
    : rolePacket.faction === 'antagonist'
      ? {
          headline: 'SABOTEUR',
          headlineColor: 'text-rose-400',
          glow: 'from-rose-600/35 via-rose-900/10 to-transparent',
          pill: 'border-rose-400/60 bg-rose-500/20 text-rose-200',
          tagline:
            rolePacket.fellowAntagonistIds.length > 0
              ? 'Eliminate the crew before they finish tasks.'
              : 'You are the sole Antagonist on Floor 13.'
        }
      : rolePacket.faction === 'neutral'
        ? {
            headline: rolePacket.role === 'rogue_agent' ? 'ROGUE AGENT' : 'THIRD PARTY',
            headlineColor: rolePacket.role === 'rogue_agent' ? 'text-violet-300' : 'text-amber-300',
            glow:
              rolePacket.role === 'rogue_agent'
                ? 'from-violet-600/35 via-violet-900/10 to-transparent'
                : 'from-amber-500/35 via-amber-900/10 to-transparent',
            pill: 'border-amber-400/60 bg-amber-500/20 text-amber-200',
            tagline: 'You play for yourself—nobody knows your allegiance.'
          }
        : {
            headline: 'CREWMATE',
            headlineColor: 'text-cyan-300',
            glow: 'from-cyan-500/35 via-cyan-900/10 to-transparent',
            pill: 'border-cyan-400/60 bg-cyan-500/20 text-cyan-100',
            tagline: 'Complete all Floor 13 tasks or vote out every hidden threat.'
          };

  return (
    <div
      onClick={onDismiss}
      className="fixed inset-0 z-50 flex cursor-pointer flex-col items-center justify-center overflow-hidden bg-[#04070F]/95 p-6 backdrop-blur-md"
    >
      {/* Dramatic Spotlight Cone */}
      <div
        className={`pointer-events-none absolute top-0 h-[75vh] w-[90vw] max-w-4xl bg-radial ${theme.glow}`}
      />

      <div className="relative z-10 flex w-full max-w-3xl flex-col items-center text-center">
        <span
          className={`rounded-full border px-3.5 py-1 font-mono text-xs font-black tracking-[0.22em] uppercase ${theme.pill}`}
        >
          {theOffer ? 'Everyone is an employee' : `ROLE: ${spec.name}`}
        </span>

        <h2
          className={`mt-3 font-mono text-5xl font-black tracking-[0.14em] drop-shadow-[0_6px_28px_rgba(0,0,0,0.9)] sm:text-6xl ${theme.headlineColor}`}
        >
          {theme.headline}
        </h2>

        <p className="mt-2 max-w-xl text-sm font-medium text-slate-300">{theme.tagline}</p>

        {/* Shift-Bot Spotlight Lineup */}
        <div className="mt-8 flex flex-wrap items-end justify-center gap-3 sm:gap-4">
          {lineup.map(p => {
            const isMe = p.id === localPlayerId;
            return (
              <div
                key={p.id}
                className={`flex flex-col items-center transition ${
                  isMe ? 'z-10 scale-110' : 'opacity-85'
                }`}
              >
                <BotAvatar botId={p.botId} size={isMe ? 92 : 66} />
                <span
                  className={`mt-1 rounded-md px-2 py-0.5 font-mono text-[10.5px] font-black ${
                    isMe
                      ? 'bg-white/15 text-white'
                      : rolePacket.faction === 'antagonist'
                        ? 'bg-rose-500/20 text-rose-200'
                        : 'text-slate-300'
                  }`}
                >
                  {p.name}
                </span>
              </div>
            );
          })}
        </div>

        {/* Role Ability Summary Box */}
        <div className="mt-8 max-w-lg rounded-2xl border border-slate-700/80 bg-[#0B1220]/90 px-5 py-3 shadow-2xl">
          <p className="text-xs leading-relaxed text-slate-200">
            {theOffer
              ? 'Be in the elevator at 6 AM. There are not enough seats for everyone. If a phone rings, somebody has to answer it, and whoever does will be offered a way out.'
              : spec.summary}
          </p>
        </div>

        <p className="mt-5 font-mono text-[11px] tracking-widest text-slate-500 uppercase">
          Click anywhere to begin shift
        </p>
      </div>
    </div>
  );
}
