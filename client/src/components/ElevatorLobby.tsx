import { Play } from 'lucide-react';
import { useCallback, useState, type MutableRefObject } from 'react';
import type {
  CctvPrivateState,
  ChatMessage,
  HostSettings,
  MeetingView,
  PlayerInputPacket,
  PlayerPrivateState,
  PrivateRolePacket,
  RoomSummaryState,
  ShiftBotId
} from '@ns13/shared';
import { GameCanvas, type HudSnapshotState } from '../engine/GameCanvas';
import type { SnapshotInterpolator } from '../engine/Interpolator';
import type { ActiveFx, WorldDynamicState } from '../engine/Renderer';
import type { GameActions } from '../net/gameActions';
import type { EliminatedCutsceneData } from './EliminatedCutscene';
import { HowToPlayModal } from './HowToPlayModal';
import { ProfileModal } from './ProfileModal';
import { SettingsModal } from './SettingsModal';
import { CrewManifest } from './lobby/CrewManifest';
import { LobbyHeader, type DialogId } from './lobby/LobbyHeader';
import { MatchBar } from './lobby/MatchBar';
import { PlayerCustomizer } from './lobby/PlayerCustomizer';
import { ShiftSettings } from './lobby/ShiftSettings';

interface ElevatorLobbyProps {
  room: RoomSummaryState;
  guided: boolean;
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
  onKick: (playerId: string) => void;
  onMakeHost: (playerId: string) => void;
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
  guided,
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
  onKick,
  onMakeHost,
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
  const [dialog, setDialog] = useState<DialogId | null>(null);
  const closeDialog = useCallback(() => setDialog(null), []);
  const [currentRoomName, setCurrentRoomName] = useState(room.arena.name);
  const [touchControlsEnabled, setTouchControlsEnabled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return (
      window.matchMedia('(pointer: coarse)').matches ||
      'ontouchstart' in window
    );
  });
  const toggleTouch = () => setTouchControlsEnabled(prev => !prev);

  const isHost = room.hostId === localPlayerId;
  const localPlayer = room.players.find(p => p.id === localPlayerId);
  const inLobby = room.phase === 'lobby';
  const effectivePlayers = room.settings.autoFillBots
    ? Math.max(6, room.players.length)
    : room.players.length;

  return (
    <div className="relative flex h-dvh w-full flex-col bg-night-bg text-slate-100">
      {inLobby ? (
        <LobbyHeader
          roomCode={room.code}
          playerCount={room.players.length}
          touchControlsEnabled={touchControlsEnabled}
          onOpen={setDialog}
          onToggleTouch={toggleTouch}
          onLeaveRoom={onLeaveRoom}
        />
      ) : (
        <MatchBar
          roomCode={room.code}
          currentRoomName={currentRoomName}
          deskCooldownSec={cctvState.active ? 0 : cctvState.deskCooldownSec}
          isHost={isHost}
          touchControlsEnabled={touchControlsEnabled}
          onOpen={setDialog}
          onToggleTouch={toggleTouch}
          onReturnToLobby={onReturnToLobby}
          onLeaveRoom={onLeaveRoom}
        />
      )}

      {/* Full-bleed canvas during a match, split view in the lobby */}
      <div
        className={`grid min-h-0 flex-1 ${
          inLobby
            ? 'grid-cols-1 grid-rows-[minmax(220px,38dvh)_1fr] gap-3 p-3 lg:grid-cols-[1fr_370px] lg:grid-rows-1'
            : 'grid-cols-1 p-0'
        }`}
      >
        <div className={`relative ${inLobby ? 'min-h-0' : 'min-h-[320px]'}`}>
          <GameCanvas
            arena={room.arena}
            floorChange={room.floorChange}
            phase={room.phase}
            outcome={room.outcome}
            roomPlayers={room.players}
            isHost={isHost}
            gameMode={room.settings.gameMode}
            sandbox={room.sandbox}
            guided={guided}
            visionStyle={room.settings.visionStyle}
            nightManager={room.settings.nightManager}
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
            inputBlocked={dialog !== null}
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

        {inLobby && (
          <aside className="ns13-ui flex min-h-0 flex-col gap-3 overflow-y-auto rounded-xl border border-night-border bg-night-panel p-3.5">
            <CrewManifest
              players={room.players}
              localPlayerId={localPlayerId}
              isHost={isHost}
              onAddBot={onAddBot}
              onRemoveBot={onRemoveBot}
              onKick={onKick}
              onMakeHost={onMakeHost}
            />
            <PlayerCustomizer
              players={room.players}
              localPlayer={localPlayer}
              onSelectBot={onSelectBot}
              onUpdateName={onUpdateName}
            />
            <ShiftSettings
              settings={room.settings}
              isHost={isHost}
              effectivePlayers={effectivePlayers}
              onUpdateSettings={onUpdateSettings}
            />

            <div className="mt-auto pt-2">
              {isHost ? (
                <button
                  type="button"
                  onClick={onStartMatch}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-400 py-3 font-mono text-xs font-extrabold tracking-wider text-slate-950 transition hover:bg-emerald-300 active:scale-[0.98]"
                >
                  <Play className="h-4 w-4 fill-current" />
                  START SHIFT ({effectivePlayers} BOTS/PLAYERS)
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

      <HowToPlayModal open={dialog === 'guide'} onClose={closeDialog} />
      {dialog === 'settings' && <SettingsModal onClose={closeDialog} />}
      {dialog === 'profile' && <ProfileModal onClose={closeDialog} />}
    </div>
  );
}
