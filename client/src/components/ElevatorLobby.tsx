import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  Bot,
  Camera,
  Check,
  Copy,
  Crown,
  Gamepad2,
  LogOut,
  Play,
  SlidersHorizontal,
  Star,
  UserMinus,
  UserPlus,
  Users
} from 'lucide-react';
import { useEffect, useState, type MutableRefObject } from 'react';
import {
  MAP_CATALOG,
  SHIFT_BOTS,
  SHIFT_CLOCK_CONSTANTS,
  getMapRecommendation,
  type CctvPrivateState,
  type ChatMessage,
  type HostSettings,
  type MapId,
  type MeetingView,
  type PlayerInputPacket,
  type PlayerPrivateState,
  type PrivateRolePacket,
  type RoomSummaryState,
  type ShiftBotId
} from '@ns13/shared';
import { GameCanvas, type HudSnapshotState } from '../engine/GameCanvas';
import type { SnapshotInterpolator } from '../engine/Interpolator';
import type { ActiveFx, WorldDynamicState } from '../engine/Renderer';
import type { GameActions } from '../net/gameActions';
import type { EliminatedCutsceneData } from './EliminatedCutscene';
import { HowToPlayModal } from './HowToPlayModal';
import { VolumeControl } from './VolumeControl';

interface ElevatorLobbyProps {
  room: RoomSummaryState;
  localPlayerId: string;
  interpolator: SnapshotInterpolator;
  powerOutage: boolean;
  cctvCamerasActive: boolean;
  cctvState: CctvPrivateState;
  rolePacket: PrivateRolePacket | null;
  roleRevealOpen: boolean;
  privateState: PlayerPrivateState | null;
  meetingView: MeetingView | null;
  chatLog: ChatMessage[];
  hudState: HudSnapshotState;
  worldRef: MutableRefObject<WorldDynamicState>;
  fxRef: MutableRefObject<ActiveFx[]>;
  glitchActive: boolean;
  eliminatedCutscene: EliminatedCutsceneData | null;
  actions: GameActions;
  onSelectBot: (botId: ShiftBotId) => void;
  onUpdateName: (name: string) => void;
  onUpdateSettings: (patch: Partial<HostSettings>) => void;
  onAddBot: () => void;
  onRemoveBot: () => void;
  onStartMatch: () => void;
  onReturnToLobby: () => void;
  onLeaveRoom: () => void;
  onSendInput: (packet: PlayerInputPacket) => void;
  onOpenCctvDesk: () => void;
  onSwitchCctvCamera: (cameraId: string) => void;
  onCloseCctv: () => void;
  onDismissRoleReveal: () => void;
  onDismissEliminatedCutscene: () => void;
}

export function ElevatorLobby({
  room,
  localPlayerId,
  interpolator,
  powerOutage,
  cctvCamerasActive,
  cctvState,
  rolePacket,
  roleRevealOpen,
  privateState,
  meetingView,
  chatLog,
  hudState,
  worldRef,
  fxRef,
  glitchActive,
  eliminatedCutscene,
  actions,
  onSelectBot,
  onUpdateName,
  onUpdateSettings,
  onAddBot,
  onRemoveBot,
  onStartMatch,
  onReturnToLobby,
  onLeaveRoom,
  onSendInput,
  onOpenCctvDesk,
  onSwitchCctvCamera,
  onCloseCctv,
  onDismissRoleReveal,
  onDismissEliminatedCutscene
}: ElevatorLobbyProps) {
  const [copied, setCopied] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [currentRoomName, setCurrentRoomName] = useState(room.arena.name);
  const [touchControlsEnabled, setTouchControlsEnabled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return (
      window.matchMedia('(pointer: coarse)').matches ||
      'ontouchstart' in window
    );
  });

  const isHost = room.hostId === localPlayerId;
  const localPlayer = room.players.find(p => p.id === localPlayerId);
  const [draftName, setDraftName] = useState(localPlayer?.name ?? '');
  useEffect(() => {
    if (localPlayer?.name) {
      setDraftName(localPlayer.name);
    }
  }, [localPlayer?.name]);

  const humanClaimedColors = new Set(
    room.players.filter(p => !p.isBot && p.id !== localPlayerId).map(p => p.botId)
  );
  const botClaimedColors = new Set(
    room.players.filter(p => p.isBot).map(p => p.botId)
  );
  const botCount = room.players.filter(p => p.isBot).length;
  const effectivePlayers = room.settings.autoFillBots
    ? Math.max(6, room.players.length)
    : room.players.length;
  const mapRec = getMapRecommendation(room.settings.mapId, effectivePlayers);

  const handleCopyInvite = async () => {
    const url = `${window.location.origin}${window.location.pathname}?room=${encodeURIComponent(room.code)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="relative flex h-dvh w-full flex-col bg-night-bg text-slate-100">
      {/* Lobby Top Bar (full-bleed game viewport hides the heavy web header during playing!) */}
      {room.phase === 'lobby' ? (
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-night-border bg-night-panel px-3 py-2.5">
          <div className="flex items-center gap-3">
            <div>
              <h1 className="font-mono text-sm font-extrabold tracking-widest text-white">
                NIGHT SHIFT · FLOOR 13
              </h1>
              <p className="text-[11px] text-slate-400">
                Elevator Lobby · Live 20Hz Arena
              </p>
            </div>
            <span className="rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-2.5 py-1 font-mono text-xs font-extrabold tracking-widest text-cyan-300">
              {room.code}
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

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setGuideOpen(true)}
              title="Shift Handbook & Role Guide"
              className="inline-flex items-center gap-1 rounded-lg border border-night-border bg-night-bg px-2 py-1 font-mono text-[11px] font-bold text-slate-300 transition hover:border-cyan-400 hover:text-cyan-200"
            >
              <BookOpen className="h-3.5 w-3.5 text-cyan-300" />
              <span className="hidden sm:inline">Guide</span>
            </button>
            <button
              type="button"
              onClick={() => setTouchControlsEnabled(prev => !prev)}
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
            <VolumeControl />
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-night-border bg-night-bg px-2.5 py-1 font-mono text-xs font-bold text-slate-200">
              <Users className="h-3.5 w-3.5 text-cyan-400" />
              {room.players.length}/12
            </span>
            <button
              type="button"
              onClick={onLeaveRoom}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/35 bg-rose-500/10 px-2.5 py-1 font-mono text-xs font-bold text-rose-200 transition hover:bg-rose-500/20"
            >
              <LogOut className="h-3.5 w-3.5" />
              Leave
            </button>
          </div>
        </header>
      ) : (
        /* Sleek Floating Translucent Top-Right Game Pill Bar during Playing/Meeting/Ended */
        <div className="pointer-events-auto fixed top-2.5 right-3 z-30 flex items-center gap-1.5 rounded-xl border border-slate-700/75 bg-[#090E1A]/85 px-2 py-1 shadow-2xl backdrop-blur-md">
          <span className="hidden font-mono text-[10.5px] font-bold text-slate-300 md:inline">
            {currentRoomName}
          </span>
          <span className="rounded-md border border-cyan-500/35 bg-cyan-500/10 px-1.5 py-0.5 font-mono text-[10px] font-extrabold text-cyan-300">
            {room.code}
          </span>
          {cctvState.deskCooldownSec > 0 && !cctvState.active && (
            <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/40 bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-200">
              <Camera className="h-3 w-3" />
              {Math.ceil(cctvState.deskCooldownSec)}s
            </span>
          )}
          <button
            type="button"
            onClick={e => {
              e.currentTarget.blur();
              setGuideOpen(true);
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
              setTouchControlsEnabled(prev => !prev);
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
          <VolumeControl />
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
      )}

      {/* Main Layout: Full-bleed Canvas in Playing phase, Split Lobby in Lobby phase */}
      <div
        className={`grid min-h-0 flex-1 ${
          room.phase === 'lobby' ? 'grid-cols-1 gap-3 p-3 lg:grid-cols-[1fr_370px]' : 'grid-cols-1 p-0'
        }`}
      >
        {/* Interactive 4-Layer Canvas */}
        <div className="relative min-h-[320px]">
          <GameCanvas
            arena={room.arena}
            phase={room.phase}
            outcome={room.outcome}
            roomPlayers={room.players}
            isHost={isHost}
            gameMode={room.settings.gameMode}
            sandbox={room.sandbox}
            visionStyle={room.settings.visionStyle}
            powerOutage={powerOutage}
            cctvCamerasActive={cctvCamerasActive}
            cctvState={cctvState}
            rolePacket={rolePacket}
            roleRevealOpen={roleRevealOpen}
            privateState={privateState}
            meetingView={meetingView}
            chatLog={chatLog}
            hudState={hudState}
            worldRef={worldRef}
            fxRef={fxRef}
            glitchActive={glitchActive}
            eliminatedCutscene={eliminatedCutscene}
            touchControlsEnabled={touchControlsEnabled}
            localPlayerId={localPlayerId}
            interpolator={interpolator}
            actions={actions}
            onSendInput={onSendInput}
            onOpenCctvDesk={onOpenCctvDesk}
            onSwitchCctvCamera={onSwitchCctvCamera}
            onCloseCctv={onCloseCctv}
            onDismissRoleReveal={onDismissRoleReveal}
            onDismissEliminatedCutscene={onDismissEliminatedCutscene}
            onReturnToLobby={onReturnToLobby}
            onLeaveRoom={onLeaveRoom}
            onRoomNameChange={setCurrentRoomName}
          />
        </div>

        {/* Right Sidebar (Lobby only) */}
        {room.phase === 'lobby' && (
        <aside className="flex min-h-0 flex-col gap-3 overflow-y-auto rounded-xl border border-night-border bg-night-panel p-3.5">
          {/* Participants + Manual Bot Controls */}
          <section>
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-mono text-xs font-bold uppercase tracking-wider text-slate-300">
                Crew Manifest ({room.players.length}/12)
              </h2>
              {isHost && room.phase === 'lobby' && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={onAddBot}
                    disabled={room.players.length >= 12}
                    className="inline-flex items-center gap-1 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-2 py-1 font-mono text-[11px] font-bold text-cyan-200 transition hover:bg-cyan-500/20 disabled:opacity-40"
                  >
                    <UserPlus className="h-3 w-3" />
                    Add Bot
                  </button>
                  <button
                    type="button"
                    onClick={onRemoveBot}
                    disabled={botCount === 0}
                    className="inline-flex items-center gap-1 rounded-lg border border-night-border bg-night-panel-2 px-2 py-1 font-mono text-[11px] font-bold text-slate-300 transition hover:border-rose-400 disabled:opacity-40"
                  >
                    <UserMinus className="h-3 w-3" />
                    Bot
                  </button>
                </div>
              )}
            </div>

            <ul className="mt-2 grid grid-cols-2 gap-1.5">
              {room.players.map(p => {
                const profile = SHIFT_BOTS.find(b => b.id === p.botId) ?? SHIFT_BOTS[0];
                return (
                  <li
                    key={p.id}
                    className={`flex items-center gap-2 rounded-lg border px-2 py-1.5 text-xs ${
                      p.id === localPlayerId
                        ? 'border-cyan-400/60 bg-cyan-500/10'
                        : 'border-night-border bg-night-bg/70'
                    }`}
                  >
                    <span
                      className="h-4 w-4 shrink-0 rounded border border-slate-950"
                      style={{ backgroundColor: profile.chassisColor }}
                    />
                    <span className="min-w-0 flex-1 truncate font-semibold text-slate-200">
                      {p.name}
                    </span>
                    {p.isHost && <Crown className="h-3.5 w-3.5 shrink-0 text-amber-400" />}
                    {p.isBot && <Bot className="h-3.5 w-3.5 shrink-0 text-cyan-400" />}
                    {!p.connected && (
                      <span className="rounded bg-amber-500/20 px-1 font-mono text-[9px] text-amber-300">
                        30s
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>

          {/* Player Name & Color Customizer */}
          {room.phase === 'lobby' && (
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
          )}

          {/* Host Settings Panel */}
          <section className="border-t border-night-border pt-3">
            <div className="flex items-center justify-between">
              <h2 className="inline-flex items-center gap-1.5 font-mono text-xs font-bold uppercase tracking-wider text-slate-300">
                <SlidersHorizontal className="h-3.5 w-3.5 text-cyan-400" />
                Shift Settings
              </h2>
              {!isHost && (
                <span className="font-mono text-[10px] text-slate-500">Host controls</span>
              )}
            </div>

            <div className="mt-2.5 space-y-2.5 text-xs">
              {/* Game Mode + Vision Style */}
              <div className="grid grid-cols-2 gap-2">
                <label className="block">
                  <span className="text-[11px] text-slate-400">Game Mode</span>
                  <select
                    disabled={!isHost || room.phase !== 'lobby'}
                    value={room.settings.gameMode}
                    onChange={e =>
                      onUpdateSettings({ gameMode: e.target.value as HostSettings['gameMode'] })
                    }
                    className="mt-1 w-full rounded-lg border border-night-border bg-night-bg px-2 py-1.5 font-semibold text-white disabled:opacity-60"
                  >
                    <option value="power">Power Mode (3 Factions)</option>
                    <option value="vanilla">Vanilla Mode</option>
                    <option value="sandbox">Tester Sandbox (All Roles &amp; Tasks)</option>
                  </select>
                </label>

                <label className="block">
                  <span className="text-[11px] text-slate-400">Vision Style</span>
                  <select
                    disabled={!isHost || room.phase !== 'lobby'}
                    value={room.settings.visionStyle}
                    onChange={e =>
                      onUpdateSettings({ visionStyle: e.target.value as HostSettings['visionStyle'] })
                    }
                    className="mt-1 w-full rounded-lg border border-night-border bg-night-bg px-2 py-1.5 font-semibold text-white disabled:opacity-60"
                  >
                    <option value="hybrid_flashlight">Hybrid Flashlight</option>
                    <option value="classic_360">Classic 360°</option>
                  </select>
                </label>
              </div>

              <label className="block">
                <span className="text-[11px] text-slate-400">Spawn Mode</span>
                <select
                  disabled={!isHost || room.phase !== 'lobby'}
                  value={room.settings.spawnMode}
                  onChange={e =>
                    onUpdateSettings({ spawnMode: e.target.value as HostSettings['spawnMode'] })
                  }
                  className="mt-1 w-full rounded-lg border border-night-border bg-night-bg px-2 py-1.5 font-semibold text-white disabled:opacity-60"
                >
                  <option value="hybrid">Hybrid (Hub R1 → Return After Meetings)</option>
                  <option value="classic_hub">Classic Hub (Central Bell Ring)</option>
                  <option value="scattered">Scattered (Random Safe Rooms)</option>
                </select>
                <p className="mt-1 text-[10.5px] text-slate-400">
                  {room.settings.spawnMode === 'hybrid'
                    ? 'Round 1 begins together at the hub; after meetings players return safely to their prior rooms (3s spawn shield).'
                    : room.settings.spawnMode === 'scattered'
                      ? 'All Shift-Bots scatter across safe rooms with anti-1v1 trap protection (3s spawn shield).'
                      : 'Everyone starts together around the central bell ring every round (3s spawn shield).'}
                </p>
              </label>

              {/* Map Selector with Dynamic Recommendation & Chaos Banner */}
              <div>
                <span className="text-[11px] text-slate-400">
                  Map Selection (evaluated for {effectivePlayers} players)
                </span>
                <div className="mt-1 grid gap-1.5">
                  {MAP_CATALOG.map(m => {
                    const rec = getMapRecommendation(m.id, effectivePlayers);
                    const selected = room.settings.mapId === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        disabled={!isHost || room.phase !== 'lobby'}
                        onClick={() => onUpdateSettings({ mapId: m.id as MapId })}
                        className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-left transition ${
                          selected
                            ? 'border-cyan-400 bg-cyan-500/10'
                            : 'border-night-border bg-night-bg/80 hover:border-slate-600'
                        } disabled:cursor-default`}
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="truncate font-bold text-white">{m.name}</p>
                            <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-slate-300 uppercase">
                              {m.sizeClass} · {m.roomCount}R · {m.cctvCount} Cam
                            </span>
                            {m.hasGlassWalls && (
                              <span className="rounded bg-sky-500/20 px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-sky-300">
                                GLASS
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 truncate text-[10.5px] text-slate-400">{m.subtitle}</p>
                        </div>
                        <div className="flex shrink-0 flex-col items-end gap-1">
                          {rec.recommended && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-300">
                              <Star className="h-2.5 w-2.5 fill-current" />
                              Recommended
                            </span>
                          )}
                          {rec.crowdedWarning && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-300">
                              <AlertTriangle className="h-2.5 w-2.5" />
                              Chaos Mode
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {mapRec.crowdedWarning && (
                  <div className="mt-2 flex items-start gap-2 rounded-lg border border-amber-400/45 bg-amber-500/15 px-2.5 py-2 text-[11px] font-semibold text-amber-200">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                    <span>Crowded / Chaos Mode — Small map selected with {effectivePlayers} players!</span>
                  </div>
                )}
              </div>

              {/* Numeric Timers & Tasks */}
              <div className="grid grid-cols-2 gap-2">
                <label className="block">
                  <span className="text-[11px] text-slate-400">
                    Takedown CD ({room.settings.takedownCooldownSec}s)
                  </span>
                  <input
                    type="range"
                    min={15}
                    max={45}
                    step={5}
                    disabled={!isHost || room.phase !== 'lobby'}
                    value={room.settings.takedownCooldownSec}
                    onChange={e => onUpdateSettings({ takedownCooldownSec: Number(e.target.value) })}
                    className="mt-1 w-full accent-cyan-400"
                  />
                </label>

                <label className="block">
                  <span className="text-[11px] text-slate-400">
                    Tasks / Staff ({room.settings.tasksPerEmployee})
                  </span>
                  <input
                    type="range"
                    min={4}
                    max={9}
                    step={1}
                    disabled={!isHost || room.phase !== 'lobby'}
                    value={room.settings.tasksPerEmployee}
                    onChange={e => onUpdateSettings({ tasksPerEmployee: Number(e.target.value) })}
                    className="mt-1 w-full accent-cyan-400"
                  />
                </label>

                <label className="block">
                  <span className="text-[11px] text-slate-400">
                    Discussion ({room.settings.discussionSec}s)
                  </span>
                  <input
                    type="range"
                    min={15}
                    max={60}
                    step={5}
                    disabled={!isHost || room.phase !== 'lobby'}
                    value={room.settings.discussionSec}
                    onChange={e => onUpdateSettings({ discussionSec: Number(e.target.value) })}
                    className="mt-1 w-full accent-cyan-400"
                  />
                </label>

                <label className="block">
                  <span className="text-[11px] text-slate-400">
                    Voting ({room.settings.votingSec}s)
                  </span>
                  <input
                    type="range"
                    min={30}
                    max={120}
                    step={15}
                    disabled={!isHost || room.phase !== 'lobby'}
                    value={room.settings.votingSec}
                    onChange={e => onUpdateSettings({ votingSec: Number(e.target.value) })}
                    className="mt-1 w-full accent-cyan-400"
                  />
                </label>

                {room.settings.shiftClock && (
                  <label className="col-span-2 block">
                    <span className="text-[11px] text-slate-400">
                      Shift Clock: 1 hour = {room.settings.shiftHourSec}s of play
                    </span>
                    <input
                      type="range"
                      min={SHIFT_CLOCK_CONSTANTS.MIN_HOUR_SEC}
                      max={SHIFT_CLOCK_CONSTANTS.MAX_HOUR_SEC}
                      step={5}
                      disabled={!isHost || room.phase !== 'lobby'}
                      value={room.settings.shiftHourSec}
                      onChange={e => onUpdateSettings({ shiftHourSec: Number(e.target.value) })}
                      className="mt-1 w-full accent-cyan-400"
                    />
                  </label>
                )}
              </div>

              {/* Toggles */}
              <div className="grid grid-cols-2 gap-2 pt-1">
                <label className="flex items-center gap-2 rounded-lg border border-night-border bg-night-bg/70 px-2.5 py-1.5">
                  <input
                    type="checkbox"
                    disabled={!isHost || room.phase !== 'lobby'}
                    checked={room.settings.autoFillBots}
                    onChange={e => onUpdateSettings({ autoFillBots: e.target.checked })}
                    className="accent-cyan-400"
                  />
                  <span>Auto-Fill to 6</span>
                </label>
                <label className="flex items-center gap-2 rounded-lg border border-night-border bg-night-bg/70 px-2.5 py-1.5">
                  <input
                    type="checkbox"
                    disabled={!isHost || room.phase !== 'lobby'}
                    checked={room.settings.visualTaskProof}
                    onChange={e => onUpdateSettings({ visualTaskProof: e.target.checked })}
                    className="accent-cyan-400"
                  />
                  <span>Visual Proof</span>
                </label>
                <label className="flex items-center gap-2 rounded-lg border border-night-border bg-night-bg/70 px-2.5 py-1.5">
                  <input
                    type="checkbox"
                    disabled={!isHost || room.phase !== 'lobby'}
                    checked={room.settings.confirmEjects}
                    onChange={e => onUpdateSettings({ confirmEjects: e.target.checked })}
                    className="accent-cyan-400"
                  />
                  <span>Confirm Ejects</span>
                </label>
                <label className="flex items-center gap-2 rounded-lg border border-night-border bg-night-bg/70 px-2.5 py-1.5">
                  <input
                    type="checkbox"
                    disabled={!isHost || room.phase !== 'lobby'}
                    checked={room.settings.anonymousVoting}
                    onChange={e => onUpdateSettings({ anonymousVoting: e.target.checked })}
                    className="accent-cyan-400"
                  />
                  <span>Anon Votes</span>
                </label>
                <label className="col-span-2 flex items-center gap-2 rounded-lg border border-night-border bg-night-bg/70 px-2.5 py-1.5">
                  <input
                    type="checkbox"
                    disabled={!isHost || room.phase !== 'lobby'}
                    checked={room.settings.shiftClock}
                    onChange={e => onUpdateSettings({ shiftClock: e.target.checked })}
                    className="accent-cyan-400"
                  />
                  <span>Shift Clock &amp; The 13th Hour</span>
                </label>
              </div>
            </div>
          </section>

          {/* Start Shift CTA */}
          <div className="mt-auto pt-2">
            {isHost ? (
              <button
                type="button"
                onClick={onStartMatch}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-400 py-3 font-mono text-xs font-extrabold tracking-wider text-slate-950 transition hover:bg-emerald-300 active:scale-[0.98]"
              >
                <Play className="h-4 w-4 fill-current" />
                START SHIFT ({room.settings.autoFillBots ? Math.max(6, room.players.length) : room.players.length} BOTS/PLAYERS)
              </button>
            ) : (
              <p className="rounded-xl border border-night-border bg-night-bg py-2.5 text-center font-mono text-xs text-slate-400">
                Waiting for Host to start the shift…
              </p>
            )}
          </div>
        </aside>
        )}
      </div>

      <HowToPlayModal open={guideOpen} onClose={() => setGuideOpen(false)} />
    </div>
  );
}
