import { ArrowRight, BookOpen, Building2, FlaskConical, GraduationCap, IdCard, PlusCircle, Settings, Wifi, WifiOff } from 'lucide-react';
import { useCallback, useState } from 'react';
import { MAP_CATALOG, ROLE_SPECS, TASK_DEFS, SHIFT_BOTS, SHIFT_BOT_MAP, type PublicRoomInfo, type ShiftBotId } from '@ns13/shared';
import { BotAvatar } from './BotAvatar';
import { HowToPlayModal } from './HowToPlayModal';
import { ProfileModal } from './ProfileModal';
import { PublicRooms } from './PublicRooms';
import { SettingsModal } from './SettingsModal';

interface LandingScreenProps {
  connected: boolean;
  initialRoomCode: string;
  errorMessage: string | null;
  busy: boolean;
  onCreateRoom: (name: string, botId: ShiftBotId) => void;
  onJoinRoom: (code: string, name: string, botId: ShiftBotId) => void;
  onQuickSandbox: (name: string, botId: ShiftBotId) => void;
  onGuidedShift: (name: string, botId: ShiftBotId) => void;
  onListPublic: () => Promise<PublicRoomInfo[] | null>;
}

function loadSavedName(): string {
  try {
    return window.localStorage.getItem('ns13.playerName') ?? '';
  } catch {
    return '';
  }
}

function loadSavedColor(): ShiftBotId {
  try {
    const saved = window.localStorage.getItem('ns13.playerColor') as ShiftBotId | null;
    if (saved && saved in SHIFT_BOT_MAP) return saved;
  } catch {
    // ignore storage errors
  }
  return 'elena';
}

export function LandingScreen({
  connected,
  initialRoomCode,
  errorMessage,
  busy,
  onCreateRoom,
  onJoinRoom,
  onQuickSandbox,
  onGuidedShift,
  onListPublic
}: LandingScreenProps) {
  const [name, setName] = useState<string>(loadSavedName);
  const [roomCode, setRoomCode] = useState(initialRoomCode);
  const [selectedBot, setSelectedBot] = useState<ShiftBotId>(loadSavedColor);
  const [dialog, setDialog] = useState<'guide' | 'settings' | 'profile' | null>(null);
  const closeDialog = useCallback(() => setDialog(null), []);

  const trimmedName = name.trim();
  const activeColor = SHIFT_BOT_MAP[selectedBot];

  const persistChoice = (playerName: string, colorId: ShiftBotId) => {
    try {
      window.localStorage.setItem('ns13.playerName', playerName);
      window.localStorage.setItem('ns13.playerColor', colorId);
    } catch {
      // ignore storage errors
    }
  };

  return (
    <div className="flex min-h-dvh w-full items-center justify-center bg-[radial-gradient(circle_at_50%_0%,#16233b_0%,#0B0F19_60%)] p-4">
      <div className="w-full max-w-lg rounded-2xl border border-night-border bg-night-panel/95 p-6 shadow-2xl">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center gap-2 rounded-full border border-cyan-500/30 bg-cyan-500/10 px-3 py-1 font-mono text-xs font-bold text-cyan-300">
            <Building2 className="h-3.5 w-3.5" />
            FLOOR 13 · 6–12 PLAYERS
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setDialog('guide')}
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-700 bg-night-bg px-2.5 py-1 font-mono text-[11px] font-bold text-slate-200 transition hover:border-cyan-400 hover:text-cyan-200"
            >
              <BookOpen className="h-3.5 w-3.5 text-cyan-300" />
              How to Play
            </button>
            <button
              type="button"
              onClick={() => setDialog('profile')}
              title="Staff Record & Achievements"
              aria-label="Staff Record & Achievements"
              className="rounded-full border border-slate-700 bg-night-bg p-1.5 text-amber-300 transition hover:border-cyan-400"
            >
              <IdCard className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setDialog('settings')}
              title="Settings"
              aria-label="Settings"
              className="rounded-full border border-slate-700 bg-night-bg p-1.5 text-slate-200 transition hover:border-cyan-400"
            >
              <Settings className="h-3.5 w-3.5" />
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
          Enter your name, pick your color, and create or join an Elevator Lobby.
        </p>

        <div className="mt-5 space-y-4">
          {/* Live Character Preview + Name Input */}
          <div className="flex items-center gap-3.5 rounded-xl border border-night-border bg-night-bg/60 p-3">
            <div className="flex flex-col items-center">
              <BotAvatar botId={selectedBot} size={56} />
              <span className="mt-0.5 font-mono text-[10px] font-bold text-slate-400">
                {activeColor.colorName}
              </span>
            </div>
            <div className="min-w-0 flex-1">
              <label
                htmlFor="player-name"
                className="block font-mono text-xs font-bold uppercase tracking-wider text-slate-300"
              >
                Your Name
              </label>
              <input
                id="player-name"
                type="text"
                maxLength={16}
                value={name}
                onChange={e => setName(e.target.value)}
                placeholder="Enter your name"
                className="mt-1.5 w-full rounded-xl border border-night-border bg-night-bg px-3.5 py-2.5 text-sm font-semibold text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
              />
            </div>
          </div>

          {/* Pure 12-Color Swatch Picker */}
          <div>
            <span className="block font-mono text-xs font-bold uppercase tracking-wider text-slate-300">
              Choose Color
            </span>
            <div className="mt-2 grid grid-cols-6 gap-2">
              {SHIFT_BOTS.map(bot => {
                const active = bot.id === selectedBot;
                return (
                  <button
                    key={bot.id}
                    type="button"
                    onClick={() => {
                      setSelectedBot(bot.id);
                      try {
                        window.localStorage.setItem('ns13.playerColor', bot.id);
                      } catch {
                        // ignore storage errors
                      }
                    }}
                    title={bot.colorName}
                    className={`flex flex-col items-center gap-1.5 rounded-xl border p-2 transition ${
                      active
                        ? 'border-cyan-400 bg-cyan-500/15 shadow-[0_0_12px_rgba(6,182,212,0.25)]'
                        : 'border-night-border bg-night-bg/80 hover:border-slate-600'
                    }`}
                  >
                    <span
                      className="h-7 w-7 rounded-full border-2 border-[#0B0F19] shadow-md"
                      style={{ backgroundColor: bot.chassisColor }}
                    />
                    <span className="truncate text-[10px] font-semibold text-slate-300">
                      {bot.colorName}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            disabled={!connected || busy}
            onClick={() => {
              if (trimmedName) persistChoice(trimmedName, selectedBot);
              onGuidedShift(trimmedName, selectedBot);
            }}
            className="flex w-full items-center gap-3 rounded-xl border border-emerald-400/50 bg-emerald-500/12 px-4 py-2.5 text-left transition hover:border-emerald-300 hover:bg-emerald-500/20 disabled:opacity-50"
          >
            <GraduationCap className="h-5 w-5 shrink-0 text-emerald-300" />
            <span>
              <span className="block text-sm font-bold text-white">New here? Play a guided shift</span>
              <span className="block text-xs text-slate-300">Learn by doing, on your own with bots</span>
            </span>
          </button>

          {errorMessage && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/15 px-3.5 py-2.5 text-xs font-semibold text-rose-200">
              {errorMessage}
            </div>
          )}

          <div className="grid gap-3 pt-1 sm:grid-cols-2">
            <button
              type="button"
              disabled={!connected || busy || !trimmedName}
              onClick={() => {
                if (!trimmedName) return;
                persistChoice(trimmedName, selectedBot);
                onCreateRoom(trimmedName, selectedBot);
              }}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-cyan-400 px-4 py-3 font-mono text-xs font-extrabold tracking-wider text-slate-950 transition hover:bg-cyan-300 disabled:opacity-50"
            >
              <PlusCircle className="h-4 w-4" />
              CREATE LOBBY
            </button>

            <form
              onSubmit={e => {
                e.preventDefault();
                if (roomCode.trim() && trimmedName) {
                  persistChoice(trimmedName, selectedBot);
                  onJoinRoom(roomCode.trim(), trimmedName, selectedBot);
                }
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
                disabled={!connected || busy || !roomCode.trim() || !trimmedName}
                className="inline-flex items-center gap-1 rounded-xl border border-night-border bg-night-panel-2 px-3.5 py-2.5 font-mono text-xs font-bold text-white transition hover:border-cyan-400 disabled:opacity-50"
              >
                JOIN
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </form>
          </div>

          <PublicRooms
            connected={connected}
            canJoin={trimmedName.length > 0}
            busy={busy}
            onList={onListPublic}
            onJoin={code => {
              persistChoice(trimmedName, selectedBot);
              onJoinRoom(code, trimmedName, selectedBot);
            }}
          />

          <button
            type="button"
            disabled={!connected || busy}
            onClick={() => {
              const testerName = trimmedName || 'Tester';
              persistChoice(testerName, selectedBot);
              onQuickSandbox(testerName, selectedBot);
            }}
            className="flex w-full items-center justify-between gap-2 rounded-xl border border-amber-400/45 bg-amber-500/12 px-4 py-2.5 text-left transition hover:border-amber-300 hover:bg-amber-500/20 disabled:opacity-50"
          >
            <span className="inline-flex items-center gap-2 font-mono text-xs font-extrabold tracking-wider text-amber-200">
              <FlaskConical className="h-4 w-4 text-amber-400" />
              TESTER SANDBOX (1-CLICK)
            </span>
            <span className="font-mono text-[10px] font-semibold text-amber-300/80">
              All {Object.keys(ROLE_SPECS).length} Roles · All {Object.keys(TASK_DEFS).length} Tasks · Dummies · {MAP_CATALOG.length} Maps
            </span>
          </button>
        </div>
      </div>

      <HowToPlayModal open={dialog === 'guide'} onClose={closeDialog} />
      {dialog === 'settings' && <SettingsModal onClose={closeDialog} />}
      {dialog === 'profile' && <ProfileModal onClose={closeDialog} />}
    </div>
  );
}
