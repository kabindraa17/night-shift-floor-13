import { useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import {
  ROLE_SPECS,
  SERVER_TICK_MS,
  type ArenaBlueprint,
  type CctvPrivateState,
  type MatchOutcome,
  type PlayerInputPacket,
  type PlayerPrivateState,
  type PlayerPublicState,
  type PrivateRolePacket,
  type RoomPhase,
  type SabotageState,
  type Vec2,
  type VisionStyleOption
} from '@ns13/shared';
import { AbilityHud } from '../components/AbilityHud';
import { CctvHud } from '../components/CctvHud';
import { IntelFeed } from '../components/IntelFeed';
import { MatchOutcomeOverlay } from '../components/MatchOutcomeOverlay';
import { Minimap } from '../components/Minimap';
import { RoleRevealOverlay } from '../components/RoleRevealOverlay';
import { SabotageBanner } from '../components/SabotageBanner';
import { SabotageMenu } from '../components/SabotageMenu';
import { TaskListPanel } from '../components/TaskListPanel';
import { TaskModal } from '../components/tasks/TaskModal';
import type { GameActions } from '../net/gameActions';
import type { RenderedPlayer, SnapshotInterpolator } from './Interpolator';
import { computeInteraction } from './interactions';
import { GameRenderer, type ActiveFx, type WorldDynamicState } from './Renderer';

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
  visionStyle: VisionStyleOption;
  powerOutage: boolean;
  cctvCamerasActive: boolean;
  cctvState: CctvPrivateState;
  rolePacket: PrivateRolePacket | null;
  roleRevealOpen: boolean;
  privateState: PlayerPrivateState | null;
  hudState: HudSnapshotState;
  worldRef: MutableRefObject<WorldDynamicState>;
  fxRef: MutableRefObject<ActiveFx[]>;
  glitchActive: boolean;
  localPlayerId: string;
  interpolator: SnapshotInterpolator;
  actions: GameActions;
  onSendInput: (packet: PlayerInputPacket) => void;
  onOpenCctvDesk: () => void;
  onSwitchCctvCamera: (cameraId: string) => void;
  onCloseCctv: () => void;
  onDismissRoleReveal: () => void;
  onReturnToLobby: () => void;
  onRoomNameChange?: (roomName: string) => void;
}

export function GameCanvas({
  arena,
  phase,
  outcome,
  roomPlayers,
  isHost,
  visionStyle,
  powerOutage,
  cctvCamerasActive,
  cctvState,
  rolePacket,
  roleRevealOpen,
  privateState,
  hudState,
  worldRef,
  fxRef,
  glitchActive,
  localPlayerId,
  interpolator,
  actions,
  onSendInput,
  onOpenCctvDesk,
  onSwitchCctvCamera,
  onCloseCctv,
  onDismissRoleReveal,
  onReturnToLobby,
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
  const lastRoomNameRef = useRef('');
  const repairingKeyRef = useRef(false);

  const [minimapOpen, setMinimapOpen] = useState(phase === 'playing');
  const [minimapPos, setMinimapPos] = useState<Vec2 | null>(null);
  const [minimapAim, setMinimapAim] = useState(0);
  const [sabotageMenuOpen, setSabotageMenuOpen] = useState(false);

  const activeTaskNodeId = privateState?.activeTaskNodeId ?? null;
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
    setMinimapOpen(phase === 'playing');
    if (phase !== 'playing') {
      setSabotageMenuOpen(false);
      if (repairingKeyRef.current) {
        repairingKeyRef.current = false;
        actions.sabotageRepair(false);
      }
    }
  }, [phase, actions]);

  const handleTaskComplete = useCallback(
    (nodeId: string, pin?: string) => actions.taskComplete(nodeId, pin),
    [actions]
  );

  const handleTaskCancel = useCallback(() => {
    actions.taskCancel();
  }, [actions]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
        return;
      }

      const cur = propsRef.current;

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

      // Active task modal blocks other hotkeys
      if (cur.privateState?.activeTaskNodeId) return;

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
        } else if (inter.kind === 'cctv_desk') {
          cur.onOpenCctvDesk();
        }
        return;
      }

      if (e.repeat) return;

      if (e.code === 'KeyQ') {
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
        Boolean(cur.privateState?.activeTaskNodeId) ||
        cur.sabotageMenuOpen ||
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
      return { mx, my };
    };

    const getAimAngle = (localPlayer?: RenderedPlayer): number => {
      if (!localPlayer) return 0;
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

    const minimapTimer = window.setInterval(() => {
      if (localPlayerRef.current) {
        setMinimapPos({ x: localPlayerRef.current.x, y: localPlayerRef.current.y });
        setMinimapAim(aimAngleRef.current);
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

      interpolator.predictLocal(
        mx,
        my,
        aimAngleRef.current,
        dtSec,
        cur.arena,
        worldRef.current.lockdownWalls
      );
      const players = interpolator.samplePlayers(localPlayerId, nowMs);
      const local = players.find(p => p.isLocal);
      localPlayerRef.current = local;

      if (local) {
        const foundRoom = cur.arena.rooms.find(
          r => local.x >= r.x && local.x <= r.x + r.width && local.y >= r.y && local.y <= r.y + r.height
        );
        const nextRoomName = foundRoom ? foundRoom.name : cur.arena.name;
        if (nextRoomName !== lastRoomNameRef.current) {
          lastRoomNameRef.current = nextRoomName;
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

      // Trim expired FX bursts
      if (fxRef.current.length > 0) {
        fxRef.current = fxRef.current.filter(item => nowMs - item.startedAtMs <= 1000);
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      renderer.render({
        ctx,
        viewWidth: rect.width,
        viewHeight: rect.height,
        cameraX: cameraRef.current.x,
        cameraY: cameraRef.current.y,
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
      mouseWorldRef.current = {
        x: sx - rect.width / 2 + cameraRef.current.x,
        y: sy - rect.height / 2 + cameraRef.current.y
      };
    };

    canvas.addEventListener('pointermove', onPointerMove);
    return () => {
      window.clearInterval(inputTimer);
      window.clearInterval(minimapTimer);
      cancelAnimationFrame(rafId);
      canvas.removeEventListener('pointermove', onPointerMove);
    };
  }, [localPlayerId, interpolator, renderer, onSendInput, worldRef, fxRef]);

  return (
    <div className="relative h-full w-full overflow-hidden rounded-xl">
      <canvas
        ref={canvasRef}
        className="h-full w-full cursor-crosshair rounded-xl border border-night-border bg-[#070A12]"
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
            onToggle={() => setMinimapOpen(prev => !prev)}
          />

          <IntelFeed intel={privateState?.intel ?? []} />

          <AbilityHud
            arena={arena}
            privateState={privateState}
            cctvState={cctvState}
            actions={actions}
            onToggleSabotageMenu={() => setSabotageMenuOpen(prev => !prev)}
          />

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
        </>
      )}

      <CctvHud
        cameras={arena.cctvCameras}
        cctvState={cctvState}
        onSwitchCamera={onSwitchCctvCamera}
        onClose={onCloseCctv}
      />

      <RoleRevealOverlay
        rolePacket={rolePacket}
        players={roomPlayers}
        visible={phase === 'playing' && roleRevealOpen}
        onDismiss={onDismissRoleReveal}
      />

      {phase === 'ended' && (
        <MatchOutcomeOverlay
          outcome={outcome}
          isHost={isHost}
          onReturnToLobby={onReturnToLobby}
        />
      )}

      {glitchActive && (
        <div className="ns13-glitch-overlay pointer-events-none fixed inset-0 z-50" />
      )}

      <div className="pointer-events-none absolute bottom-3 left-3 z-10 rounded-lg bg-[#0B0F19]/80 px-2.5 py-1 font-mono text-[10.5px] text-slate-400">
        WASD: Move · Mouse: Aim
        {phase === 'playing' ? ' · E: Interact · Q/F/G/V: Powers · Tab: Sabotage · M: Map' : ''}
      </div>
    </div>
  );
}
