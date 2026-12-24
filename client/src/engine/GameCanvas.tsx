import { useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import { Shield } from 'lucide-react';
import {
  MEETING_CONSTANTS,
  ROLE_SPECS,
  SERVER_TICK_MS,
  type ArenaBlueprint,
  type CctvPrivateState,
  type ChatMessage,
  type GameModeOption,
  type MatchOutcome,
  type MeetingView,
  type PlayerInputPacket,
  type PlayerPrivateState,
  type PlayerPublicState,
  type PrivateRolePacket,
  type RoomPhase,
  type SabotageState,
  type SandboxState,
  type Vec2,
  type VisionStyleOption
} from '@ns13/shared';
import { sound } from '../audio/SoundEngine';
import { useGameAudio } from '../audio/useGameAudio';
import { AbilityHud } from '../components/AbilityHud';
import { CctvHud } from '../components/CctvHud';
import { EliminatedCutscene, type EliminatedCutsceneData } from '../components/EliminatedCutscene';
import { EndScreen } from '../components/EndScreen';
import { GhostChatPanel } from '../components/GhostChatPanel';
import { IntelFeed } from '../components/IntelFeed';
import { MeetingModal } from '../components/MeetingModal';
import { Minimap } from '../components/Minimap';
import { MobileTouchControls } from '../components/MobileTouchControls';
import { RoleRevealOverlay } from '../components/RoleRevealOverlay';
import { SabotageBanner } from '../components/SabotageBanner';
import { SabotageMenu } from '../components/SabotageMenu';
import { SandboxPanel } from '../components/SandboxPanel';
import { TaskListPanel } from '../components/TaskListPanel';
import { TaskCompletedToast, type TaskToastData } from '../components/tasks/TaskCompletedToast';
import { TaskModal } from '../components/tasks/TaskModal';
import type { GameActions } from '../net/gameActions';
import type { RenderedPlayer, SnapshotInterpolator } from './Interpolator';
import { computeInteraction, type InteractionTarget } from './interactions';
import { GameRenderer, WORLD_ZOOM, type ActiveFx, type WorldDynamicState } from './Renderer';

export interface HudSnapshotState {
  taskBarPct: number;
  sabotage: SabotageState;
}

interface GameCanvasProps {
  arena: ArenaBlueprint;
  phase: RoomPhase;
  outcome: MatchOutcome | null;
  roomPlayers: PlayerPublicState[];
  isHost: boolean;
  gameMode: GameModeOption;
  sandbox: SandboxState | null;
  visionStyle: VisionStyleOption;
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
  touchControlsEnabled: boolean;
  localPlayerId: string;
  interpolator: SnapshotInterpolator;
  actions: GameActions;
  onSendInput: (packet: PlayerInputPacket) => void;
  onOpenCctvDesk: () => void;
  onSwitchCctvCamera: (cameraId: string) => void;
  onCloseCctv: () => void;
  onDismissRoleReveal: () => void;
  onDismissEliminatedCutscene: () => void;
  onReturnToLobby: () => void;
  onLeaveRoom: () => void;
  onRoomNameChange?: (roomName: string) => void;
}

export function GameCanvas({
  arena,
  phase,
  outcome,
  roomPlayers,
  isHost,
  gameMode,
  sandbox,
  visionStyle,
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
  touchControlsEnabled,
  localPlayerId,
  interpolator,
  actions,
  onSendInput,
  onOpenCctvDesk,
  onSwitchCctvCamera,
  onCloseCctv,
  onDismissRoleReveal,
  onDismissEliminatedCutscene,
  onReturnToLobby,
  onLeaveRoom,
  onRoomNameChange
}: GameCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const renderer = useMemo(() => new GameRenderer(), []);
  const keysRef = useRef<Set<string>>(new Set());
  const mouseWorldRef = useRef<Vec2>({ x: arena.width / 2, y: arena.height / 2 });
  const cameraRef = useRef<Vec2>({ x: arena.width / 2, y: arena.height / 2 });
  const seqRef = useRef(0);
  const localPlayerRef = useRef<RenderedPlayer | undefined>(undefined);
  const aimAngleRef = useRef(0);
  const lastRoomNameRef = useRef(arena.name);
  const repairingKeyRef = useRef(false);
  const lastFootstepMsRef = useRef(0);
  const touchMoveRef = useRef<{ mx: number; my: number }>({ mx: 0, my: 0 });
  const touchAimRef = useRef<number | null>(null);

  const [minimapOpen, setMinimapOpen] = useState(false);
  const [minimapPos, setMinimapPos] = useState<Vec2 | null>(null);
  const [minimapAim, setMinimapAim] = useState(0);
  const [sabotageMenuOpen, setSabotageMenuOpen] = useState(false);
  const [reportAvailable, setReportAvailable] = useState(false);
  const [currentRoomLabel, setCurrentRoomLabel] = useState(arena.name);
  const [interactionUi, setInteractionUi] = useState<InteractionTarget | null>(null);
  const [taskToast, setTaskToast] = useState<TaskToastData | null>(null);
  const taskToastTimerRef = useRef<number | null>(null);
  const localTaskDismissedRef = useRef(false);

  useGameAudio({
    phase,
    powerOutage,
    sabotageKind: hudState.sabotage.kind,
    meetingView,
    outcome,
    privateState,
    localPlayerId
  });

  const activeTaskNodeId = privateState?.activeTaskNodeId ?? null;
  useEffect(() => {
    localTaskDismissedRef.current = false;
  }, [activeTaskNodeId]);

  const activeTask = useMemo(() => {
    if (!privateState || !activeTaskNodeId) return null;
    return privateState.tasks.find(t => !t.completed && t.nextNodeId === activeTaskNodeId) ?? null;
  }, [privateState, activeTaskNodeId]);

  const propsRef = useRef({
    arena,
    phase,
    visionStyle,
    powerOutage,
    cctvCamerasActive,
    cctvState,
    privateState,
    sabotageMenuOpen,
    actions,
    onOpenCctvDesk,
    onSwitchCctvCamera,
    onCloseCctv,
    onRoomNameChange
  });
  propsRef.current = {
    arena,
    phase,
    visionStyle,
    powerOutage,
    cctvCamerasActive,
    cctvState,
    privateState,
    sabotageMenuOpen,
    actions,
    onOpenCctvDesk,
    onSwitchCctvCamera,
    onCloseCctv,
    onRoomNameChange
  };

  useEffect(() => {
    setMinimapOpen(false);
    if (phase !== 'playing') {
      setSabotageMenuOpen(false);
      setReportAvailable(false);
      if (repairingKeyRef.current) {
        repairingKeyRef.current = false;
        actions.sabotageRepair(false);
      }
    }
  }, [phase, actions]);

  const handleTaskComplete = useCallback(
    async (nodeId: string, pin?: string) => {
      const completedTask = propsRef.current.privateState?.tasks.find(
        t => !t.completed && t.nextNodeId === nodeId
      );
      const res = await actions.taskComplete(nodeId, pin);
      if (res.ok && completedTask) {
        const isFinalStep = completedTask.stepIndex + 1 >= completedTask.steps;
        const headline = isFinalStep
          ? 'TASK COMPLETED!'
          : `STEP ${completedTask.stepIndex + 1}/${completedTask.steps} COMPLETE!`;
        const toastId = Date.now();
        setTaskToast({ id: toastId, headline, taskName: completedTask.name });
        if (taskToastTimerRef.current !== null) {
          window.clearTimeout(taskToastTimerRef.current);
        }
        taskToastTimerRef.current = window.setTimeout(() => {
          setTaskToast(prev => (prev?.id === toastId ? null : prev));
        }, 2200);
      }
      return res;
    },
    [actions]
  );

  const handleTaskCancel = useCallback(() => {
    localTaskDismissedRef.current = true;
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    actions.taskCancel();
  }, [actions]);

  const handleTouchMoveChange = useCallback((mx: number, my: number) => {
    touchMoveRef.current = { mx, my };
  }, []);

  const handleTouchAimChange = useCallback((angle: number | null) => {
    touchAimRef.current = angle;
  }, []);

  const handleTouchInteractDown = useCallback(() => {
    const cur = propsRef.current;
    const inter = computeInteraction(
      localPlayerRef.current,
      cur.arena,
      cur.privateState,
      worldRef.current.sabotage,
      cur.cctvState
    );
    if (!inter) return;
    if (inter.kind === 'cctv_close') {
      cur.onCloseCctv();
    } else if (inter.kind === 'repair') {
      repairingKeyRef.current = true;
      cur.actions.sabotageRepair(true);
    } else if (inter.kind === 'task' && inter.nodeId) {
      void cur.actions.taskStart(inter.nodeId);
    } else if (inter.kind === 'emergency') {
      cur.actions.emergency();
    } else if (inter.kind === 'cctv_desk') {
      cur.onOpenCctvDesk();
    }
  }, [worldRef]);

  const handleTouchInteractUp = useCallback(() => {
    if (repairingKeyRef.current) {
      repairingKeyRef.current = false;
      propsRef.current.actions.sabotageRepair(false);
    }
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTextInput =
        target !== null &&
        (target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          (target.tagName === 'INPUT' && (target as HTMLInputElement).type !== 'range'));
      if (isTextInput) {
        return;
      }

      const cur = propsRef.current;

      // Disable all gameplay hotkeys during meetings
      if (cur.phase === 'meeting') return;

      if (e.code === 'Tab' && cur.phase === 'playing') {
        e.preventDefault();
        if (!e.repeat && cur.privateState && ROLE_SPECS[cur.privateState.role].canSabotage && cur.privateState.alive) {
          setSabotageMenuOpen(prev => !prev);
        }
        return;
      }

      keysRef.current.add(e.code);

      if (e.code === 'KeyM' && !e.repeat) {
        setMinimapOpen(prev => !prev);
        return;
      }

      if (e.code === 'Escape') {
        if (cur.sabotageMenuOpen) {
          setSabotageMenuOpen(false);
          return;
        }
        if (cur.cctvState.active) {
          cur.onCloseCctv();
          return;
        }
      }

      if (cur.phase !== 'playing') return;

      if (cur.privateState?.activeTaskNodeId && !localTaskDismissedRef.current) {
        const isMoveKey =
          e.code === 'KeyW' ||
          e.code === 'KeyA' ||
          e.code === 'KeyS' ||
          e.code === 'KeyD' ||
          e.code === 'ArrowUp' ||
          e.code === 'ArrowDown' ||
          e.code === 'ArrowLeft' ||
          e.code === 'ArrowRight';

        // Esc always cancels; fresh E or WASD/Arrows cancels immediately (ignoring OS key-repeat so holding W while pressing E won't cancel)
        if (e.code === 'Escape' || (!e.repeat && (e.code === 'KeyE' || isMoveKey))) {
          if (e.code === 'Escape' || e.code.startsWith('Arrow')) {
            e.preventDefault();
          }
          localTaskDismissedRef.current = true;
          if (document.activeElement instanceof HTMLElement) {
            document.activeElement.blur();
          }
          cur.actions.taskCancel();
        }
        return;
      }

      // Number keys: CCTV cameras (1-4) OR Shaft links (1-3)
      if (!e.repeat) {
        const idx =
          e.code === 'Digit1' ? 0 : e.code === 'Digit2' ? 1 : e.code === 'Digit3' ? 2 : e.code === 'Digit4' ? 3 : -1;
        if (idx >= 0) {
          if (cur.cctvState.active && cur.arena.cctvCameras[idx]) {
            cur.onSwitchCctvCamera(cur.arena.cctvCameras[idx].id);
            return;
          }
          if (cur.privateState?.inShaftId && cur.privateState.shaftLinks[idx]) {
            cur.actions.shaftMove(cur.privateState.shaftLinks[idx]);
            return;
          }
        }
      }

      if (e.code === 'KeyE' && !e.repeat) {
        const inter = computeInteraction(
          localPlayerRef.current,
          cur.arena,
          cur.privateState,
          worldRef.current.sabotage,
          cur.cctvState
        );
        if (!inter) return;
        if (inter.kind === 'cctv_close') {
          cur.onCloseCctv();
        } else if (inter.kind === 'repair') {
          repairingKeyRef.current = true;
          cur.actions.sabotageRepair(true);
        } else if (inter.kind === 'task' && inter.nodeId) {
          void cur.actions.taskStart(inter.nodeId);
        } else if (inter.kind === 'emergency') {
          cur.actions.emergency();
        } else if (inter.kind === 'cctv_desk') {
          cur.onOpenCctvDesk();
        }
        return;
      }

      if (e.repeat) return;

      if (e.code === 'KeyR') {
        cur.actions.report();
      } else if (e.code === 'KeyQ') {
        cur.actions.q();
      } else if (e.code === 'KeyF') {
        cur.actions.primary();
      } else if (e.code === 'KeyG') {
        cur.actions.secondary();
      } else if (e.code === 'KeyV') {
        cur.actions.shaftToggle();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.code);
      if (e.code === 'KeyE' && repairingKeyRef.current) {
        repairingKeyRef.current = false;
        propsRef.current.actions.sabotageRepair(false);
      }
    };

    const onBlur = () => {
      keysRef.current.clear();
      if (repairingKeyRef.current) {
        repairingKeyRef.current = false;
        propsRef.current.actions.sabotageRepair(false);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [worldRef]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const getMoveVec = () => {
      const cur = propsRef.current;
      if (
        cur.cctvState.active ||
        Boolean(cur.privateState?.inShaftId) ||
        (Boolean(cur.privateState?.activeTaskNodeId) && !localTaskDismissedRef.current) ||
        cur.sabotageMenuOpen ||
        cur.phase === 'meeting' ||
        cur.phase === 'ended'
      ) {
        return { mx: 0, my: 0 };
      }
      const k = keysRef.current;
      let mx = 0;
      let my = 0;
      if (k.has('KeyW') || k.has('ArrowUp')) my -= 1;
      if (k.has('KeyS') || k.has('ArrowDown')) my += 1;
      if (k.has('KeyA') || k.has('ArrowLeft')) mx -= 1;
      if (k.has('KeyD') || k.has('ArrowRight')) mx += 1;
      if (mx === 0 && my === 0) {
        mx = touchMoveRef.current.mx;
        my = touchMoveRef.current.my;
      }
      return { mx, my };
    };

    const getAimAngle = (localPlayer?: RenderedPlayer): number => {
      if (touchAimRef.current !== null) return touchAimRef.current;
      const tm = touchMoveRef.current;
      if (Math.hypot(tm.mx, tm.my) > 0.2) {
        return Math.atan2(tm.my, tm.mx);
      }
      if (!localPlayer) return aimAngleRef.current;
      return Math.atan2(mouseWorldRef.current.y - localPlayer.y, mouseWorldRef.current.x - localPlayer.x);
    };

    const inputTimer = window.setInterval(() => {
      const { mx, my } = getMoveVec();
      seqRef.current += 1;
      onSendInput({
        seq: seqRef.current,
        moveX: mx,
        moveY: my,
        aimAngle: aimAngleRef.current
      });
    }, SERVER_TICK_MS);

    const hudPollTimer = window.setInterval(() => {
      const local = localPlayerRef.current;
      const cur = propsRef.current;
      if (local) {
        setMinimapPos({ x: local.x, y: local.y });
        setMinimapAim(aimAngleRef.current);

        if (cur.phase === 'playing' && local.alive && !cur.privateState?.inShaftId && !cur.cctvState.active) {
          const canRep =
            worldRef.current.sabotage.kind !== 'meltdown' &&
            worldRef.current.bodies.some(
              b => Math.hypot(b.x - local.x, b.y - local.y) <= MEETING_CONSTANTS.REPORT_RANGE
            );
          setReportAvailable(canRep);
        } else {
          setReportAvailable(false);
        }

        const inter =
          cur.phase === 'playing'
            ? computeInteraction(local, cur.arena, cur.privateState, worldRef.current.sabotage, cur.cctvState)
            : null;
        setInteractionUi(inter);
      }
    }, 100);

    let rafId = 0;
    let lastFrameMs = performance.now();

    const frame = (nowMs: number) => {
      const cur = propsRef.current;
      const dtSec = Math.min((nowMs - lastFrameMs) / 1000, 0.05);
      lastFrameMs = nowMs;

      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.max(1, Math.round(rect.width * dpr));
      const targetH = Math.max(1, Math.round(rect.height * dpr));
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      const { mx, my } = getMoveVec();
      const sampledBefore = interpolator.samplePlayers(localPlayerId, nowMs);
      const localBefore = sampledBefore.find(p => p.isLocal);
      aimAngleRef.current = getAimAngle(localBefore);

      const isGhostNoClip = Boolean(localBefore && !localBefore.alive);
      interpolator.predictLocal(
        mx,
        my,
        aimAngleRef.current,
        dtSec,
        cur.arena,
        worldRef.current.lockdownWalls,
        isGhostNoClip
      );
      const players = interpolator.samplePlayers(localPlayerId, nowMs);
      const local = players.find(p => p.isLocal);
      localPlayerRef.current = local;

      // Procedural footstep cadence every 0.3s while living local player moves in playing
      if (
        cur.phase === 'playing' &&
        local &&
        local.alive &&
        (mx !== 0 || my !== 0) &&
        nowMs - lastFootstepMsRef.current >= 300
      ) {
        lastFootstepMsRef.current = nowMs;
        sound.play('footstep');
      }

      if (local) {
        const foundRoom = cur.arena.rooms.find(
          r => local.x >= r.x && local.x <= r.x + r.width && local.y >= r.y && local.y <= r.y + r.height
        );
        const nextRoomName = foundRoom ? foundRoom.name : cur.arena.name;
        if (nextRoomName !== lastRoomNameRef.current) {
          lastRoomNameRef.current = nextRoomName;
          setCurrentRoomLabel(nextRoomName);
          cur.onRoomNameChange?.(nextRoomName);
        }
      }

      const watchedCam =
        cur.cctvState.active && cur.cctvState.activeCameraId
          ? cur.arena.cctvCameras.find(c => c.id === cur.cctvState.activeCameraId)
          : undefined;

      const camTargetX = watchedCam ? watchedCam.x : local ? local.x : cur.arena.width / 2;
      const camTargetY = watchedCam ? watchedCam.y : local ? local.y : cur.arena.height / 2;

      cameraRef.current.x += (camTargetX - cameraRef.current.x) * Math.min(1, dtSec * 11);
      cameraRef.current.y += (camTargetY - cameraRef.current.y) * Math.min(1, dtSec * 11);

      const interaction =
        cur.phase === 'playing'
          ? computeInteraction(local, cur.arena, cur.privateState, worldRef.current.sabotage, cur.cctvState)
          : null;

      if (fxRef.current.length > 0) {
        fxRef.current = fxRef.current.filter(item => nowMs - item.startedAtMs <= 1000);
      }

      // Compute decaying tactile camera micro-shake from recent takedown / stun / clang / vent FX
      let shakeMag = 0;
      for (const item of fxRef.current) {
        const age = nowMs - item.startedAtMs;
        if (age < 0) continue;
        if (item.fx.kind === 'takedown' && age < 320) {
          shakeMag = Math.max(shakeMag, 9.5 * (1 - age / 320));
        } else if (item.fx.kind === 'stun' && age < 260) {
          shakeMag = Math.max(shakeMag, 7.0 * (1 - age / 260));
        } else if (item.fx.kind === 'clang' && age < 220) {
          shakeMag = Math.max(shakeMag, 5.5 * (1 - age / 220));
        } else if (
          (item.fx.kind === 'vent_enter' || item.fx.kind === 'vent_exit') &&
          age < 150 &&
          local &&
          Math.hypot(item.fx.x - local.x, item.fx.y - local.y) < 120
        ) {
          shakeMag = Math.max(shakeMag, 2.4 * (1 - age / 150));
        }
      }
      const shakeX = shakeMag > 0.1 ? Math.sin(nowMs * 0.095) * shakeMag : 0;
      const shakeY = shakeMag > 0.1 ? Math.cos(nowMs * 0.123) * shakeMag : 0;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      renderer.render({
        ctx,
        viewWidth: rect.width,
        viewHeight: rect.height,
        cameraX: cameraRef.current.x + shakeX,
        cameraY: cameraRef.current.y + shakeY,
        timeSec: nowMs / 1000,
        nowMs,
        arena: cur.arena,
        phase: cur.phase,
        players,
        localPlayer: local,
        privateState: cur.privateState,
        world: worldRef.current,
        interaction,
        fxList: fxRef.current,
        visionStyle: cur.visionStyle,
        powerOutage: cur.powerOutage,
        cctvCamerasActive: cur.cctvCamerasActive,
        cctvState: cur.cctvState
      });

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);

    const onPointerMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      const zoom = propsRef.current.phase === 'lobby' ? 1.12 : WORLD_ZOOM;
      mouseWorldRef.current = {
        x: (sx - rect.width / 2) / zoom + cameraRef.current.x,
        y: (sy - rect.height / 2) / zoom + cameraRef.current.y
      };
    };

    canvas.addEventListener('pointermove', onPointerMove);
    return () => {
      window.clearInterval(inputTimer);
      window.clearInterval(hudPollTimer);
      cancelAnimationFrame(rafId);
      canvas.removeEventListener('pointermove', onPointerMove);
    };
  }, [localPlayerId, interpolator, renderer, onSendInput, worldRef, fxRef]);

  const localAlive = privateState?.alive ?? true;

  return (
    <div className="relative h-full w-full overflow-hidden rounded-xl">
      <canvas
        ref={canvasRef}
        className="h-full w-full touch-none cursor-crosshair rounded-xl border border-night-border bg-[#070A12]"
      />

      <MobileTouchControls
        visible={
          touchControlsEnabled &&
          (phase === 'lobby' || phase === 'playing') &&
          !cctvState.active &&
          !activeTaskNodeId &&
          !sabotageMenuOpen
        }
        isPlaying={phase === 'playing'}
        interaction={interactionUi}
        onMoveChange={handleTouchMoveChange}
        onAimChange={handleTouchAimChange}
        onInteractDown={handleTouchInteractDown}
        onInteractUp={handleTouchInteractUp}
      />

      {phase === 'playing' && (
        <>
          <TaskListPanel
            arena={arena}
            privateState={privateState}
            taskBarPct={hudState.taskBarPct}
          />

          <SabotageBanner arena={arena} sabotage={hudState.sabotage} />

          <Minimap
            open={minimapOpen}
            arena={arena}
            playerPos={minimapPos}
            aimAngle={minimapAim}
            cctvCamerasActive={cctvCamerasActive}
            privateState={privateState}
            sabotage={hudState.sabotage}
            onToggle={() => setMinimapOpen(prev => !prev)}
          />

          <IntelFeed intel={privateState?.intel ?? []} />

          <AbilityHud
            arena={arena}
            privateState={privateState}
            cctvState={cctvState}
            interaction={interactionUi}
            reportAvailable={reportAvailable}
            actions={actions}
            onInteractDown={handleTouchInteractDown}
            onInteractUp={handleTouchInteractUp}
            onToggleSabotageMenu={() => setSabotageMenuOpen(prev => !prev)}
          />

          {!localAlive && (
            <GhostChatPanel messages={chatLog} onSend={actions.sendChat} />
          )}

          <SabotageMenu
            open={sabotageMenuOpen}
            arena={arena}
            cooldownSec={privateState?.sabotageCooldownSec ?? 0}
            activeSabotage={hudState.sabotage.kind}
            onTrigger={actions.sabotageTrigger}
            onClose={() => setSabotageMenuOpen(false)}
          />

          <TaskModal
            task={activeTask}
            nodeId={activeTaskNodeId}
            onComplete={handleTaskComplete}
            onCancel={handleTaskCancel}
          />

          <TaskCompletedToast toast={taskToast} />

          {isHost && gameMode === 'sandbox' && (
            <SandboxPanel
              arena={arena}
              sandbox={sandbox}
              privateState={privateState}
              sabotage={hudState.sabotage}
              onCommand={actions.sandboxCmd}
            />
          )}

          {localAlive && (privateState?.spawnProtectionSec ?? 0) > 0 && (
            <div className="pointer-events-none fixed top-16 left-1/2 z-30 flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-sky-400/60 bg-sky-950/90 px-3.5 py-1 font-mono text-[11px] font-black tracking-wider text-sky-200 shadow-[0_0_20px_rgba(56,189,248,0.35)]">
              <Shield className="h-3.5 w-3.5 text-sky-300" />
              SPAWN PROTECTION · {Math.ceil(privateState?.spawnProtectionSec ?? 0)}s
            </div>
          )}
        </>
      )}

      <CctvHud
        cameras={arena.cctvCameras}
        cctvState={cctvState}
        onSwitchCamera={onSwitchCctvCamera}
        onClose={onCloseCctv}
      />

      {phase === 'meeting' && meetingView && (
        <MeetingModal
          view={meetingView}
          arena={arena}
          roomPlayers={roomPlayers}
          localPlayerId={localPlayerId}
          localAlive={localAlive}
          currentRoomName={currentRoomLabel}
          chatLog={chatLog}
          onVote={actions.vote}
          onSendChat={actions.sendChat}
        />
      )}

      <RoleRevealOverlay
        rolePacket={rolePacket}
        players={roomPlayers}
        localPlayerId={localPlayerId}
        visible={phase === 'playing' && roleRevealOpen}
        onDismiss={onDismissRoleReveal}
      />

      <EliminatedCutscene
        data={phase === 'playing' ? eliminatedCutscene : null}
        onDismiss={onDismissEliminatedCutscene}
      />

      {phase === 'ended' && (
        <EndScreen
          outcome={outcome}
          localPlayerId={localPlayerId}
          isHost={isHost}
          onReturnToLobby={onReturnToLobby}
          onLeaveRoom={onLeaveRoom}
        />
      )}

      {glitchActive && (
        <div className="ns13-glitch-overlay pointer-events-none fixed inset-0 z-50" />
      )}

      <div className="pointer-events-none absolute bottom-3 left-3 z-10 rounded-lg bg-[#0B0F19]/80 px-2.5 py-1 font-mono text-[10.5px] text-slate-400">
        WASD: Move · Mouse: Aim
        {phase === 'playing'
          ? ' · E: Interact · R: Report · Q/F/G/V: Powers · Tab: Sabotage · M: Map'
          : ''}
      </div>
    </div>
  );
}
