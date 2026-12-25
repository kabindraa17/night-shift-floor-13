import { ArrowLeft, BookOpen, Camera, Gamepad2, LogOut, Settings } from 'lucide-react';
import { VolumeControl } from '../VolumeControl';
import type { DialogId } from './LobbyHeader';

interface MatchBarProps {
  roomCode: string;
  currentRoomName: string;
  /** Seconds until the CCTV desk works again, or 0. */
  deskCooldownSec: number;
  isHost: boolean;
  touchControlsEnabled: boolean;
  onOpen: (dialog: DialogId) => void;
  onToggleTouch: () => void;
  onReturnToLobby: () => void;
  onLeaveRoom: () => void;
}

/** Floating top-right bar shown while a match is running. */
export function MatchBar({
  roomCode,
  currentRoomName,
  deskCooldownSec,
  isHost,
  touchControlsEnabled,
  onOpen,
  onToggleTouch,
  onReturnToLobby,
  onLeaveRoom
}: MatchBarProps) {
  return (
    <div className="pointer-events-auto fixed top-2.5 right-3 z-30 flex items-center gap-1.5 rounded-xl border border-slate-700/75 bg-[#090E1A]/85 px-2 py-1 shadow-2xl backdrop-blur-md">
      <span className="hidden font-mono text-[10.5px] font-bold text-slate-300 md:inline">
        {currentRoomName}
      </span>
      <span className="rounded-md border border-cyan-500/35 bg-cyan-500/10 px-1.5 py-0.5 font-mono text-[10px] font-extrabold text-cyan-300">
        {roomCode}
      </span>
      {deskCooldownSec > 0 && (
        <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/40 bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-200">
          <Camera className="h-3 w-3" />
          {Math.ceil(deskCooldownSec)}s
        </span>
      )}
      <button
        type="button"
        onClick={e => {
          e.currentTarget.blur();
          onOpen('guide');
        }}
        title="Shift Handbook & Role Guide"
        className="rounded-lg border border-slate-700/80 bg-night-bg/80 p-1 text-slate-300 transition hover:border-cyan-400 hover:text-cyan-200"
      >
        <BookOpen className="h-3.5 w-3.5 text-cyan-300" />
      </button>
      <button
        type="button"
        onClick={e => {
          e.currentTarget.blur();
          onToggleTouch();
        }}
        title={touchControlsEnabled ? 'Hide Touch Controls' : 'Show Mobile Touch Controls'}
        className={`rounded-lg border p-1 transition ${
          touchControlsEnabled
            ? 'border-cyan-400/60 bg-cyan-500/20 text-cyan-200'
            : 'border-slate-700/80 bg-night-bg/80 text-slate-400 hover:text-slate-200'
        }`}
      >
        <Gamepad2 className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        onClick={e => {
          e.currentTarget.blur();
          onOpen('settings');
        }}
        title="Settings"
        aria-label="Settings"
        className="rounded-lg border border-slate-700/80 bg-night-bg/80 p-1 text-slate-300 transition hover:border-cyan-400 hover:text-cyan-200"
      >
        <Settings className="h-3.5 w-3.5" />
      </button>
      <span className="hidden sm:inline-flex">
        <VolumeControl />
      </span>
      {isHost && (
        <button
          type="button"
          onClick={e => {
            e.currentTarget.blur();
            onReturnToLobby();
          }}
          title="Return to Elevator Lobby"
          className="inline-flex items-center gap-1 rounded-lg border border-slate-700/80 bg-night-panel-2 px-2 py-1 font-mono text-[10px] font-bold text-slate-200 transition hover:border-cyan-400"
        >
          <ArrowLeft className="h-3 w-3" />
          Lobby
        </button>
      )}
      <button
        type="button"
        onClick={e => {
          e.currentTarget.blur();
          onLeaveRoom();
        }}
        title="Leave Room"
        className="rounded-lg border border-rose-500/35 bg-rose-500/10 p-1 text-rose-200 transition hover:bg-rose-500/25"
      >
        <LogOut className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
