import { useEffect, useState } from 'react';
import { SHIFT_BOTS, type PlayerPublicState, type ShiftBotId } from '@ns13/shared';

interface PlayerCustomizerProps {
  players: PlayerPublicState[];
  localPlayer: PlayerPublicState | undefined;
  onSelectBot: (botId: ShiftBotId) => void;
  onUpdateName: (name: string) => void;
}

export function PlayerCustomizer({ players, localPlayer, onSelectBot, onUpdateName }: PlayerCustomizerProps) {
  const [draftName, setDraftName] = useState(localPlayer?.name ?? '');
  useEffect(() => {
    if (localPlayer?.name) setDraftName(localPlayer.name);
  }, [localPlayer?.name]);

  const humanClaimedColors = new Set(
    players.filter(p => !p.isBot && p.id !== localPlayer?.id).map(p => p.botId)
  );
  const botClaimedColors = new Set(players.filter(p => p.isBot).map(p => p.botId));

  return (
    <section className="space-y-2.5 border-t border-night-border pt-3">
      <h2 className="font-mono text-xs font-bold uppercase tracking-wider text-slate-300">
        Your Name &amp; Color
      </h2>

      <form
        onSubmit={e => {
          e.preventDefault();
          const clean = draftName.trim();
          if (clean && clean !== localPlayer?.name) {
            onUpdateName(clean);
          }
        }}
        className="flex gap-1.5"
      >
        <input
          type="text"
          maxLength={16}
          value={draftName}
          onChange={e => setDraftName(e.target.value)}
          placeholder="Enter your name"
          className="min-w-0 flex-1 rounded-lg border border-night-border bg-night-bg px-2.5 py-1.5 text-xs font-semibold text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
        />
        <button
          type="submit"
          disabled={!draftName.trim() || draftName.trim() === localPlayer?.name}
          className="rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-3 py-1.5 font-mono text-[11px] font-bold text-cyan-200 transition hover:bg-cyan-500/25 disabled:opacity-40"
        >
          Save
        </button>
      </form>

      <div className="grid grid-cols-6 gap-1.5">
        {SHIFT_BOTS.map(bot => {
          const isMine = localPlayer?.botId === bot.id;
          const takenByHuman = humanClaimedColors.has(bot.id);
          const heldByBot = botClaimedColors.has(bot.id);
          return (
            <button
              key={bot.id}
              type="button"
              disabled={takenByHuman}
              onClick={() => onSelectBot(bot.id)}
              title={
                takenByHuman
                  ? `${bot.colorName} (taken by another player)`
                  : heldByBot
                    ? `${bot.colorName} (swap with bot)`
                    : bot.colorName
              }
              className={`flex flex-col items-center gap-1 rounded-lg border p-1 transition ${
                isMine
                  ? 'border-cyan-400 bg-cyan-500/15'
                  : takenByHuman
                    ? 'cursor-not-allowed border-night-border/50 opacity-30'
                    : 'border-night-border bg-night-bg hover:border-slate-500'
              }`}
            >
              <span
                className="h-5 w-5 rounded-full border-2 border-[#0B0F19]"
                style={{ backgroundColor: bot.chassisColor }}
              />
              <span className="truncate text-[9.5px] font-semibold text-slate-300">
                {bot.colorName}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
