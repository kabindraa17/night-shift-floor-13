import { BookOpen, Check, Copy, Gamepad2, IdCard, LogOut, Settings, Users } from 'lucide-react';
import { useState } from 'react';
import { VolumeControl } from '../VolumeControl';

export type DialogId = 'guide' | 'settings' | 'profile';

interface LobbyHeaderProps {
  roomCode: string;
  playerCount: number;
  touchControlsEnabled: boolean;
  onOpen: (dialog: DialogId) => void;
  onToggleTouch: () => void;
  onLeaveRoom: () => void;
}

export function LobbyHeader({
  roomCode,
  playerCount,
  touchControlsEnabled,
  onOpen,
  onToggleTouch,
  onLeaveRoom
}: LobbyHeaderProps) {
  const [copied, setCopied] = useState(false);

  const handleCopyInvite = async () => {
    const url = `${window.location.origin}${window.location.pathname}?room=${encodeURIComponent(roomCode)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <header className="flex flex-wrap items-center justify-between gap-2 border-b border-night-border bg-night-panel px-3 py-2.5">
      <div className="flex items-center gap-3">
        <div>
          <h1 className="font-mono text-sm font-extrabold tracking-widest text-white">
            NIGHT SHIFT · FLOOR 13
          </h1>
          <p className="hidden text-[11px] text-slate-400 sm:block">
            Elevator Lobby · Live 20Hz Arena
          </p>
        </div>
        <span className="rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-2.5 py-1 font-mono text-xs font-extrabold tracking-widest text-cyan-300">
          {roomCode}
        </span>
        <button
          type="button"
          onClick={handleCopyInvite}
          className="inline-flex items-center gap-1.5 rounded-lg border border-night-border bg-night-panel-2 px-2.5 py-1 font-mono text-xs font-semibold text-slate-200 transition hover:border-cyan-400"
        >
          {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
          {copied ? 'Invite Copied' : 'Copy Invite Link'}
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
        <button
          type="button"
          onClick={() => onOpen('guide')}
          title="Shift Handbook & Role Guide"
          className="inline-flex items-center gap-1 rounded-lg border border-night-border bg-night-bg px-2 py-1 font-mono text-[11px] font-bold text-slate-300 transition hover:border-cyan-400 hover:text-cyan-200"
        >
          <BookOpen className="h-3.5 w-3.5 text-cyan-300" />
          <span className="hidden sm:inline">Guide</span>
        </button>
        <button
          type="button"
          onClick={onToggleTouch}
          title={touchControlsEnabled ? 'Hide Touch Controls' : 'Show Mobile Touch Controls'}
          className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 font-mono text-[11px] font-bold transition ${
            touchControlsEnabled
              ? 'border-cyan-400/60 bg-cyan-500/20 text-cyan-200'
              : 'border-night-border bg-night-bg text-slate-400 hover:text-slate-200'
          }`}
        >
          <Gamepad2 className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Touch</span>
        </button>
        <button
          type="button"
          onClick={() => onOpen('profile')}
          title="Staff Record & Achievements"
          className="inline-flex items-center gap-1 rounded-lg border border-night-border bg-night-bg px-2 py-1 font-mono text-[11px] font-bold text-slate-300 transition hover:border-cyan-400 hover:text-cyan-200"
        >
          <IdCard className="h-3.5 w-3.5 text-amber-300" />
          <span className="hidden sm:inline">Record</span>
        </button>
        <button
          type="button"
          onClick={() => onOpen('settings')}
          title="Settings"
          aria-label="Settings"
          className="inline-flex items-center rounded-lg border border-night-border bg-night-bg px-2 py-1 text-slate-300 transition hover:border-cyan-400 hover:text-cyan-200"
        >
          <Settings className="h-3.5 w-3.5" />
        </button>
        <span className="hidden sm:inline-flex">
          <VolumeControl />
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-lg border border-night-border bg-night-bg px-2.5 py-1 font-mono text-xs font-bold text-slate-200">
          <Users className="h-3.5 w-3.5 text-cyan-400" />
          {playerCount}/12
        </span>
        <button
          type="button"
          onClick={onLeaveRoom}
          className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/35 bg-rose-500/10 px-2.5 py-1 font-mono text-xs font-bold text-rose-200 transition hover:bg-rose-500/20"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span className="max-sm:sr-only">Leave</span>
        </button>
      </div>
    </header>
  );
}
