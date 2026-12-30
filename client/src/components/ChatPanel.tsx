import { useEffect, useRef, useState } from 'react';
import {
  MEETING_CONSTANTS,
  SHIFT_BOT_MAP,
  type ArenaBlueprint,
  type ChatMessage,
  type PlayerPublicState
} from '@ns13/shared';
import { Send } from 'lucide-react';

interface ChatPanelProps {
  messages: ChatMessage[];
  title?: string;
  localAlive: boolean;
  canSend: boolean;
  showQuickCallouts?: boolean;
  /** False when this vote cannot be skipped, so there is no point in calling for it. */
  canSkip?: boolean;
  currentRoomName?: string;
  arena?: ArenaBlueprint;
  players?: PlayerPublicState[];
  onSend: (text: string, quick?: boolean) => void;
}

export function ChatPanel({
  messages,
  title = 'Meeting Comms',
  localAlive,
  canSend,
  showQuickCallouts = false,
  canSkip = true,
  currentRoomName = 'Floor 13',
  arena,
  players = [],
  onSend
}: ChatPanelProps) {
  const [draft, setDraft] = useState('');
  const [sawPlayer, setSawPlayer] = useState(() => players[0]?.name ?? 'Someone');
  const [sawRoom, setSawRoom] = useState(() => arena?.rooms[0]?.name ?? currentRoomName);
  const listRef = useRef<HTMLDivElement | null>(null);

  const visibleMessages = localAlive
    ? messages.filter(m => m.channel === 'living')
    : messages;

  useEffect(() => {
    // Only the log itself: scrollIntoView would also scroll the page around it, away from the scene.
    const list = listRef.current;
    list?.scrollTo({ top: list.scrollHeight, behavior: 'smooth' });
  }, [visibleMessages.length]);

  useEffect(() => {
    if (players.length > 0 && !players.some(p => p.name === sawPlayer)) {
      setSawPlayer(players[0].name);
    }
  }, [players, sawPlayer]);

  useEffect(() => {
    if (arena && arena.rooms.length > 0 && !arena.rooms.some(r => r.name === sawRoom)) {
      setSawRoom(arena.rooms[0].name);
    }
  }, [arena, sawRoom]);

  const submit = () => {
    const trimmed = draft.trim();
    if (!trimmed || !canSend) return;
    onSend(trimmed, false);
    setDraft('');
  };

  return (
    <div className="flex h-full min-h-0 flex-col rounded-xl border border-night-border bg-night-bg/95">
      <div className="flex items-center justify-between border-b border-night-border px-3 py-2">
        <span className="font-mono text-[11px] font-extrabold uppercase tracking-wider text-slate-300">
          {localAlive ? title : 'Ghost Comms (Private)'}
        </span>
        {!localAlive && (
          <span className="rounded bg-cyan-500/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-cyan-300">
            GHOST CHANNEL
          </span>
        )}
      </div>

      {/* Messages */}
      <div ref={listRef} role="log" aria-label="Chat" className="min-h-0 flex-1 space-y-1.5 overflow-y-auto p-2.5">
        {visibleMessages.length === 0 ? (
          <div className="py-6 text-center font-mono text-[11px] text-slate-500">
            No transmissions yet.
          </div>
        ) : (
          visibleMessages.map(msg => {
            const profile = SHIFT_BOT_MAP[msg.senderBotId];
            const isGhost = msg.channel === 'ghost';
            return (
              <div
                key={msg.id}
                className={`rounded-lg border px-2.5 py-1.5 text-xs ${
                  isGhost
                    ? 'border-cyan-500/30 bg-cyan-950/35 text-cyan-100'
                    : 'border-night-border bg-night-panel text-slate-200'
                }`}
              >
                <div className="flex items-center gap-1.5">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-sm border border-black"
                    style={{ backgroundColor: profile.chassisColor }}
                  />
                  <span className="font-bold text-slate-100">{msg.senderName}</span>
                  {isGhost && (
                    <span className="rounded bg-cyan-500/25 px-1 font-mono text-[9px] font-bold text-cyan-300">
                      GHOST
                    </span>
                  )}
                  {msg.quick && (
                    <span className="rounded bg-slate-700/70 px-1 font-mono text-[9px] text-slate-300">
                      QUICK
                    </span>
                  )}
                </div>
                <p className="mt-0.5 break-words text-[12px] leading-snug text-slate-200">
                  {msg.text}
                </p>
              </div>
            );
          })
        )}
      </div>

      {/* Quick-Callout Chips */}
      {showQuickCallouts && canSend && (
        <div className="space-y-1.5 border-t border-night-border bg-night-panel/60 p-2">
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => onSend('Where?', true)}
              className="rounded-md border border-night-border bg-night-panel-2 px-2 py-1 font-mono text-[10.5px] font-bold text-slate-200 transition hover:border-cyan-400"
            >
              Where?
            </button>
            <button
              type="button"
              onClick={() => onSend(`I was in ${currentRoomName}.`, true)}
              className="rounded-md border border-night-border bg-night-panel-2 px-2 py-1 font-mono text-[10.5px] font-bold text-slate-200 transition hover:border-cyan-400"
            >
              I was in {currentRoomName}
            </button>
            {canSkip && (
              <button
                type="button"
                onClick={() => onSend('Skip!', true)}
                className="rounded-md border border-amber-500/40 bg-amber-500/10 px-2 py-1 font-mono text-[10.5px] font-bold text-amber-200 transition hover:bg-amber-500/20"
              >
                Skip!
              </button>
            )}
          </div>
          {players.length > 0 && arena && arena.rooms.length > 0 && (
            <div className="flex flex-wrap items-center gap-1 text-[10.5px]">
              <select
                value={sawPlayer}
                onChange={e => setSawPlayer(e.target.value)}
                className="max-w-[105px] rounded border border-night-border bg-night-bg px-1.5 py-1 font-mono text-[10.5px] text-slate-200"
              >
                {players.map(p => (
                  <option key={p.id} value={p.name}>
                    {p.name}
                  </option>
                ))}
              </select>
              <select
                value={sawRoom}
                onChange={e => setSawRoom(e.target.value)}
                className="max-w-[115px] rounded border border-night-border bg-night-bg px-1.5 py-1 font-mono text-[10.5px] text-slate-200"
              >
                {arena.rooms.map(r => (
                  <option key={r.id} value={r.name}>
                    {r.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => onSend(`Saw ${sawPlayer} near ${sawRoom}!`, true)}
                className="rounded-md border border-cyan-500/40 bg-cyan-500/15 px-2 py-1 font-mono text-[10.5px] font-bold text-cyan-200 hover:bg-cyan-500/25"
              >
                Send Sighting
              </button>
            </div>
          )}
        </div>
      )}

      {/* Text Input */}
      <form
        onSubmit={e => {
          e.preventDefault();
          submit();
        }}
        className="flex items-center gap-1.5 border-t border-night-border p-2"
      >
        <input
          type="text"
          value={draft}
          maxLength={MEETING_CONSTANTS.CHAT_MAX_LEN}
          disabled={!canSend}
          onChange={e => setDraft(e.target.value)}
          placeholder={
            canSend
              ? localAlive
                ? 'Type message...'
                : 'Whisper to ghosts...'
              : 'Comms locked...'
          }
          className="min-w-0 flex-1 rounded-lg border border-night-border bg-night-panel px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none disabled:opacity-50"
        />
        <button
          type="submit"
          disabled={!canSend || draft.trim().length === 0}
          className="rounded-lg border border-cyan-500/50 bg-cyan-500/20 p-1.5 text-cyan-200 transition hover:bg-cyan-500/30 disabled:opacity-40"
        >
          <Send className="h-4 w-4" />
        </button>
      </form>
    </div>
  );
}
