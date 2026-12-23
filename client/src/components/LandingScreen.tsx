import { ArrowRight, BookOpen, Building2, PlusCircle, Wifi, WifiOff } from 'lucide-react';
import { useState } from 'react';
import { SHIFT_BOTS, type ShiftBotId } from '@ns13/shared';
import { BotAvatar } from './BotAvatar';
import { HowToPlayModal } from './HowToPlayModal';

interface LandingScreenProps {
  connected: boolean;
  initialRoomCode: string;
  errorMessage: string | null;
  busy: boolean;
  onCreateRoom: (name: string, botId: ShiftBotId) => void;
  onJoinRoom: (code: string, name: string, botId: ShiftBotId) => void;
}

export function LandingScreen({
  connected,
  initialRoomCode,
  errorMessage,
  busy,
  onCreateRoom,
  onJoinRoom
}: LandingScreenProps) {
  const [name, setName] = useState('Elena');
  const [roomCode, setRoomCode] = useState(initialRoomCode);
  const [selectedBot, setSelectedBot] = useState<ShiftBotId>('elena');
  const [guideOpen, setGuideOpen] = useState(false);

  return (
    <div className="flex min-h-dvh w-full items-center justify-center bg-[radial-gradient(circle_at_50%_0%,#16233b_0%,#0B0F19_60%)] p-4">
      <div className="w-full max-w-lg rounded-2xl border border-night-border bg-night-panel/95 p-6 shadow-2xl">
        <div className="flex items-center justify-between gap-2">
          <div className="inline-flex items-center gap-2 rounded-full border border-cyan-500/30 bg-cyan-500/10 px-3 py-1 font-mono text-xs font-bold text-cyan-300">
            <Building2 className="h-3.5 w-3.5" />
            FLOOR 13 · 6–12 PLAYERS
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setGuideOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-700 bg-night-bg px-2.5 py-1 font-mono text-[11px] font-bold text-slate-200 transition hover:border-cyan-400 hover:text-cyan-200"
            >
              <BookOpen className="h-3.5 w-3.5 text-cyan-300" />
              How to Play
            </button>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-mono text-[11px] font-bold ${
                connected
                  ? 'bg-emerald-500/15 text-emerald-300'
                  : 'bg-rose-500/15 text-rose-300'
              }`}
            >
              {connected ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
              {connected ? '20Hz Online' : 'Connecting…'}
            </span>
          </div>
        </div>

        <h1 className="mt-4 text-3xl font-black tracking-tight text-white">
          Night Shift at Floor 13
        </h1>
        <p className="mt-1.5 text-sm text-slate-400">
          6–12 player real-time top-down social deduction. Create an Elevator Lobby or join with a room code.
        </p>

        <div className="mt-5 space-y-4">
          <div>
            <label htmlFor="player-name" className="block font-mono text-xs font-bold uppercase tracking-wider text-slate-300">
              Your Callsign
            </label>
            <input
              id="player-name"
              type="text"
              maxLength={16}
              value={name}
              onChange={e => setName(e.target.value)}
              placeholder="Enter display name"
              className="mt-1.5 w-full rounded-xl border border-night-border bg-night-bg px-3.5 py-2.5 text-sm font-semibold text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
            />
          </div>

          <div>
            <span className="block font-mono text-xs font-bold uppercase tracking-wider text-slate-300">
              Preferred Shift-Bot
            </span>
            <div className="mt-2 grid grid-cols-6 gap-2">
              {SHIFT_BOTS.map(bot => {
                const active = bot.id === selectedBot;
                return (
                  <button
                    key={bot.id}
                    type="button"
                    onClick={() => setSelectedBot(bot.id)}
                    title={bot.name}
                    className={`flex flex-col items-center gap-1 rounded-xl border p-1.5 transition ${
                      active
                        ? 'border-cyan-400 bg-cyan-500/15 shadow-[0_0_12px_rgba(6,182,212,0.25)]'
                        : 'border-night-border bg-night-bg/80 hover:border-slate-600'
                    }`}
                  >
                    <BotAvatar botId={bot.id} size={36} />
                    <span className="truncate text-[10px] font-semibold text-slate-300">
                      {bot.name}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {errorMessage && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/15 px-3.5 py-2.5 text-xs font-semibold text-rose-200">
              {errorMessage}
            </div>
          )}

          <div className="grid gap-3 pt-1 sm:grid-cols-2">
            <button
              type="button"
              disabled={!connected || busy}
              onClick={() => onCreateRoom(name, selectedBot)}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-cyan-400 px-4 py-3 font-mono text-xs font-extrabold tracking-wider text-slate-950 transition hover:bg-cyan-300 disabled:opacity-50"
            >
              <PlusCircle className="h-4 w-4" />
              CREATE LOBBY
            </button>

            <form
              onSubmit={e => {
                e.preventDefault();
                if (roomCode.trim()) onJoinRoom(roomCode.trim(), name, selectedBot);
              }}
              className="flex gap-1.5"
            >
              <input
                type="text"
                value={roomCode}
                onChange={e => setRoomCode(e.target.value.toUpperCase())}
                placeholder="FL13-9K"
                maxLength={8}
                className="min-w-0 flex-1 rounded-xl border border-night-border bg-night-bg px-3 py-2.5 font-mono text-xs font-bold tracking-wider text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
              />
              <button
                type="submit"
                disabled={!connected || busy || !roomCode.trim()}
                className="inline-flex items-center gap-1 rounded-xl border border-night-border bg-night-panel-2 px-3.5 py-2.5 font-mono text-xs font-bold text-white transition hover:border-cyan-400 disabled:opacity-50"
              >
                JOIN
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </form>
          </div>
        </div>
      </div>

      <HowToPlayModal open={guideOpen} onClose={() => setGuideOpen(false)} />
    </div>
  );
}
