import { Bot, Crown, UserMinus, UserPlus, X } from 'lucide-react';
import { useState } from 'react';
import { SHIFT_BOT_MAP, type PlayerPublicState } from '@ns13/shared';

interface CrewManifestProps {
  players: PlayerPublicState[];
  localPlayerId: string;
  isHost: boolean;
  onAddBot: () => void;
  onRemoveBot: () => void;
  onKick: (playerId: string) => void;
  onMakeHost: (playerId: string) => void;
}

const CONFIRM_BTN = 'rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold transition';

export function CrewManifest({
  players,
  localPlayerId,
  isHost,
  onAddBot,
  onRemoveBot,
  onKick,
  onMakeHost
}: CrewManifestProps) {
  const [confirm, setConfirm] = useState<{ playerId: string; action: 'kick' | 'host' } | null>(null);
  const botCount = players.filter(p => p.isBot).length;

  return (
    <section>
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-mono text-xs font-bold uppercase tracking-wider text-slate-300">
          Crew Manifest ({players.length}/12)
        </h2>
        {isHost && (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onAddBot}
              disabled={players.length >= 12}
              className="inline-flex items-center gap-1 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-2 py-1 font-mono text-[11px] font-bold text-cyan-200 transition hover:bg-cyan-500/20 disabled:opacity-40"
            >
              <UserPlus className="h-3 w-3" />
              Add Bot
            </button>
            <button
              type="button"
              onClick={onRemoveBot}
              disabled={botCount === 0}
              aria-label="Remove a bot"
              className="inline-flex items-center gap-1 rounded-lg border border-night-border bg-night-panel-2 px-2 py-1 font-mono text-[11px] font-bold text-slate-300 transition hover:border-rose-400 disabled:opacity-40"
            >
              <UserMinus className="h-3 w-3" />
              Bot
            </button>
          </div>
        )}
      </div>

      <ul className="mt-2 grid grid-cols-2 gap-1.5">
        {players.map(p => {
          const profile = SHIFT_BOT_MAP[p.botId];
          const manageable = isHost && p.id !== localPlayerId && !p.isBot;
          const asking = manageable && confirm?.playerId === p.id ? confirm.action : null;
          return (
            <li
              key={p.id}
              className={`flex min-h-8 items-center gap-2 rounded-lg border px-2 py-1.5 text-xs ${
                p.id === localPlayerId ? 'border-cyan-400/60 bg-cyan-500/10' : 'border-night-border bg-night-bg/70'
              } ${asking ? 'col-span-2' : ''}`}
            >
              <span
                title={profile.colorName}
                className="h-4 w-4 shrink-0 rounded border border-slate-950"
                style={{ backgroundColor: profile.chassisColor }}
              />
              {asking ? (
                <>
                  <span className="min-w-0 flex-1 truncate text-slate-200">
                    {asking === 'kick' ? p.isBot ? `Remove ${p.name}?` : `Remove ${p.name}? They can't rejoin.` : `Make ${p.name} the host?`}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setConfirm(null);
                      if (asking === 'kick') onKick(p.id);
                      else onMakeHost(p.id);
                    }}
                    className={`${CONFIRM_BTN} ${
                      asking === 'kick'
                        ? 'border-rose-400/60 bg-rose-500/25 text-rose-100'
                        : 'border-amber-400/60 bg-amber-500/25 text-amber-100'
                    }`}
                  >
                    {asking === 'kick' ? 'Remove' : 'Make host'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirm(null)}
                    className={`${CONFIRM_BTN} border-night-border bg-night-panel-2 text-slate-300`}
                  >
                    Cancel
                  </button>
                </>
              ) : (
                <>
                  <span className="min-w-0 flex-1 truncate font-semibold text-slate-200">{p.name}</span>
                  {p.isHost && <Crown className="h-3.5 w-3.5 shrink-0 text-amber-400" />}
                  {p.isBot && <Bot className="h-3.5 w-3.5 shrink-0 text-cyan-400" />}
                  {!p.connected && (
                    <span className="rounded bg-amber-500/20 px-1 font-mono text-[9px] text-amber-300">30s</span>
                  )}
                  {manageable && (
                    <span className="flex shrink-0 gap-0.5">
                      {p.connected && (
                        <button
                          type="button"
                          onClick={() => setConfirm({ playerId: p.id, action: 'host' })}
                          title={`Make ${p.name} the host`}
                          aria-label={`Make ${p.name} the host`}
                          className="rounded p-1 text-slate-500 transition hover:bg-amber-500/20 hover:text-amber-300"
                        >
                          <Crown className="h-3.5 w-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setConfirm({ playerId: p.id, action: 'kick' })}
                        title={`Remove ${p.name}`}
                        aria-label={`Remove ${p.name}`}
                        className="rounded p-1 text-slate-500 transition hover:bg-rose-500/20 hover:text-rose-300"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </span>
                  )}
                </>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
