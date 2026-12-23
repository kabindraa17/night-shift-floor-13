import { ROLE_SPECS, SHIFT_BOT_MAP, type MatchOutcome } from '@ns13/shared';
import { ArrowLeft, Trophy } from 'lucide-react';

interface MatchOutcomeOverlayProps {
  outcome: MatchOutcome | null;
  isHost: boolean;
  onReturnToLobby: () => void;
}

const WINNER_LABELS: Record<MatchOutcome['winner'], { title: string; color: string }> = {
  protagonists: { title: 'EMPLOYEES WIN', color: 'text-emerald-300' },
  antagonists: { title: 'ANTAGONISTS WIN', color: 'text-rose-300' },
  scapegoat: { title: 'SCAPEGOAT SOLO WIN', color: 'text-amber-300' },
  whistleblower: { title: 'WHISTLEBLOWER SOLO WIN', color: 'text-amber-300' },
  rogue_agent: { title: 'ROGUE AGENT SOLO WIN', color: 'text-violet-300' }
};

export function MatchOutcomeOverlay({
  outcome,
  isHost,
  onReturnToLobby
}: MatchOutcomeOverlayProps) {
  if (!outcome) return null;

  const meta = WINNER_LABELS[outcome.winner];
  const winnerSet = new Set(outcome.winnerIds);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#050810]/85 p-4 backdrop-blur-md">
      <div className="w-full max-w-2xl rounded-2xl border border-night-border bg-night-panel p-6 shadow-2xl">
        <div className="text-center">
          <div className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-night-border bg-night-bg px-3 py-1 font-mono text-[11px] font-bold text-slate-300">
            <Trophy className="h-3.5 w-3.5 text-amber-400" />
            SHIFT CONCLUDED
          </div>
          <h2 className={`font-mono text-2xl font-black tracking-wider ${meta.color}`}>
            {meta.title}
          </h2>
          <p className="mt-1.5 text-sm text-slate-300">{outcome.reason}</p>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {outcome.roleReveal.map(entry => {
            const profile = SHIFT_BOT_MAP[entry.botId];
            const spec = ROLE_SPECS[entry.role];
            const won = winnerSet.has(entry.playerId);
            return (
              <div
                key={entry.playerId}
                className={`flex items-center gap-2.5 rounded-xl border p-2.5 ${
                  won
                    ? 'border-emerald-400/50 bg-emerald-500/10'
                    : 'border-night-border bg-night-bg/80'
                }`}
              >
                <span
                  className="h-5 w-5 shrink-0 rounded-md border border-slate-950"
                  style={{ backgroundColor: profile.chassisColor }}
                />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xs font-bold text-slate-100">{entry.name}</div>
                  <div
                    className={`truncate font-mono text-[10.5px] font-bold ${
                      spec.faction === 'antagonist'
                        ? 'text-rose-300'
                        : spec.faction === 'neutral'
                          ? 'text-amber-300'
                          : 'text-cyan-300'
                    }`}
                  >
                    {spec.name}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-6 flex justify-center">
          {isHost ? (
            <button
              type="button"
              onClick={onReturnToLobby}
              className="inline-flex items-center gap-2 rounded-xl border border-cyan-400/60 bg-cyan-500/20 px-5 py-2.5 font-mono text-xs font-extrabold tracking-wider text-cyan-100 uppercase transition hover:bg-cyan-500/30"
            >
              <ArrowLeft className="h-4 w-4" />
              Return to Elevator Lobby
            </button>
          ) : (
            <span className="font-mono text-xs text-slate-400">
              Waiting for Host to return to lobby...
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
