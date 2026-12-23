import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CCTV_CONSTANTS,
  SERVER_TICK_MS,
  type ArenaBlueprint,
  type CctvPrivateState,
  type PlayerInputPacket,
  type RoomPhase,
  type Vec2,
  type VisionStyleOption
} from '@ns13/shared';
import { CctvHud } from '../components/CctvHud';
import { Minimap } from '../components/Minimap';
import type { RenderedPlayer, SnapshotInterpolator } from './Interpolator';
import { GameRenderer } from './Renderer';

interface GameCanvasProps {
  arena: ArenaBlueprint;
  phase: RoomPhase;
  visionStyle: VisionStyleOption;
  powerOutage: boolean;
  cctvCamerasActive: boolean;
  cctvState: CctvPrivateState;
  localPlayerId: string;
  interpolator: SnapshotInterpolator;
  onSendInput: (packet: PlayerInputPacket) => void;
  onOpenCctvDesk: () => void;
  onSwitchCctvCamera: (cameraId: string) => void;
  onCloseCctv: () => void;
  onRoomNameChange?: (roomName: string) => void;
}

export function GameCanvas({
  arena,
  phase,
  visionStyle,
  powerOutage,
  cctvCamerasActive,
  cctvState,
  localPlayerId,
  interpolator,
  onSendInput,
  onOpenCctvDesk,
  onSwitchCctvCamera,
  onCloseCctv,
  onRoomNameChange
}: GameCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const renderer = useMemo(() => new GameRenderer(), []);
  const keysRef = useRef<Set<string>>(new Set());
  const mouseWorldRef = useRef<Vec2>({ x: arena.width / 2, y: arena.height / 2 });
  const cameraRef = useRef<Vec2>({ x: arena.width / 2, y: arena.height / 2 });
  const seqRef = useRef(0);
  const localPosRef = useRef<Vec2 | null>(null);
  const aimAngleRef = useRef(0);
  const lastRoomNameRef = useRef('');

  const [minimapOpen, setMinimapOpen] = useState(phase === 'playing');
  const [minimapPos, setMinimapPos] = useState<Vec2 | null>(null);
  const [minimapAim, setMinimapAim] = useState(0);

  // Latest props ref for keyboard listener without re-binding RAF loop
  const propsRef = useRef({
    arena,
    phase,
    visionStyle,
    powerOutage,
    cctvCamerasActive,
    cctvState,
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
    onOpenCctvDesk,
    onSwitchCctvCamera,
    onCloseCctv,
    onRoomNameChange
  };

  useEffect(() => {
    setMinimapOpen(phase === 'playing');
  }, [phase]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
        return;
      }
      keysRef.current.add(e.code);

      const cur = propsRef.current;
      if (e.code === 'KeyM' && !e.repeat) {
        setMinimapOpen(prev => !prev);
        return;
      }
      if (e.code === 'Escape' && cur.cctvState.active) {
        cur.onCloseCctv();
        return;
      }
      if (e.code === 'KeyE' && !e.repeat && cur.phase === 'playing') {
        if (cur.cctvState.active) {
          cur.onCloseCctv();
        } else if (cur.arena.cctvDeskPos && localPosRef.current) {
          const dist = Math.hypot(
            localPosRef.current.x - cur.arena.cctvDeskPos.x,
            localPosRef.current.y - cur.arena.cctvDeskPos.y
          );
          if (dist <= CCTV_CONSTANTS.DESK_INTERACT_RADIUS) {
            cur.onOpenCctvDesk();
          }
        }
        return;
      }
      if (cur.cctvState.active && !e.repeat) {
        const idx =
          e.code === 'Digit1' ? 0 : e.code === 'Digit2' ? 1 : e.code === 'Digit3' ? 2 : e.code === 'Digit4' ? 3 : -1;
        if (idx >= 0 && cur.arena.cctvCameras[idx]) {
          cur.onSwitchCctvCamera(cur.arena.cctvCameras[idx].id);
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => keysRef.current.delete(e.code);
    const onBlur = () => keysRef.current.clear();

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const getMoveVec = () => {
      if (propsRef.current.cctvState.active) return { mx: 0, my: 0 };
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

    // 20Hz input loop synced to authoritative server tick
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

    // 10Hz minimap React state sync
    const minimapTimer = window.setInterval(() => {
      if (localPosRef.current) {
        setMinimapPos({ x: localPosRef.current.x, y: localPosRef.current.y });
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

      interpolator.predictLocal(mx, my, aimAngleRef.current, dtSec, cur.arena);
      const players = interpolator.samplePlayers(localPlayerId, nowMs);
      const local = players.find(p => p.isLocal);

      if (local) {
        localPosRef.current = { x: local.x, y: local.y };
        // Track current room name for HUD
        const foundRoom = cur.arena.rooms.find(
          r => local.x >= r.x && local.x <= r.x + r.width && local.y >= r.y && local.y <= r.y + r.height
        );
        const nextRoomName = foundRoom ? foundRoom.name : cur.arena.name;
        if (nextRoomName !== lastRoomNameRef.current) {
          lastRoomNameRef.current = nextRoomName;
          cur.onRoomNameChange?.(nextRoomName);
        }
      }

      // Camera target: watched CCTV camera OR local player
      const watchedCam =
        cur.cctvState.active && cur.cctvState.activeCameraId
          ? cur.arena.cctvCameras.find(c => c.id === cur.cctvState.activeCameraId)
          : undefined;

      const camTargetX = watchedCam ? watchedCam.x : local ? local.x : cur.arena.width / 2;
      const camTargetY = watchedCam ? watchedCam.y : local ? local.y : cur.arena.height / 2;

      cameraRef.current.x += (camTargetX - cameraRef.current.x) * Math.min(1, dtSec * 11);
      cameraRef.current.y += (camTargetY - cameraRef.current.y) * Math.min(1, dtSec * 11);

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      renderer.render({
        ctx,
        viewWidth: rect.width,
        viewHeight: rect.height,
        cameraX: cameraRef.current.x,
        cameraY: cameraRef.current.y,
        timeSec: nowMs / 1000,
        arena: cur.arena,
        phase: cur.phase,
        players,
        localPlayer: local,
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
  }, [localPlayerId, interpolator, renderer, onSendInput]);

  return (
    <div className="relative h-full w-full">
      <canvas
        ref={canvasRef}
        className="h-full w-full cursor-crosshair rounded-xl border border-night-border bg-[#070A12]"
      />

      {phase === 'playing' && (
        <Minimap
          open={minimapOpen}
          arena={arena}
          playerPos={minimapPos}
          aimAngle={minimapAim}
          cctvCamerasActive={cctvCamerasActive}
          onToggle={() => setMinimapOpen(prev => !prev)}
        />
      )}

      <CctvHud
        cameras={arena.cctvCameras}
        cctvState={cctvState}
        onSwitchCamera={onSwitchCctvCamera}
        onClose={onCloseCctv}
      />

      <div className="pointer-events-none absolute bottom-3 left-3 z-10 rounded-lg bg-[#0B0F19]/80 px-2.5 py-1 font-mono text-[10.5px] text-slate-400">
        WASD: Move · Mouse: Aim{phase === 'playing' ? ' · E: CCTV · M: Map' : ''}
      </div>
    </div>
  );
}
