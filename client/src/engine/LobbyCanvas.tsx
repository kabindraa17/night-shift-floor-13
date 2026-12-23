import { useEffect, useRef } from 'react';
import {
  PLAYER_RADIUS,
  SERVER_TICK_MS,
  SHIFT_BOT_MAP,
  type ArenaBlueprint,
  type PlayerInputPacket
} from '@ns13/shared';
import type { RenderedPlayer, SnapshotInterpolator } from './Interpolator';

interface LobbyCanvasProps {
  arena: ArenaBlueprint;
  localPlayerId: string;
  interpolator: SnapshotInterpolator;
  onSendInput: (packet: PlayerInputPacket) => void;
}

function drawPhase1ShiftBot(ctx: CanvasRenderingContext2D, p: RenderedPlayer, timeSec: number): void {
  const profile = SHIFT_BOT_MAP[p.botId];
  const speed = Math.hypot(p.vx, p.vy);
  const walking = speed > 10;
  const bob = walking ? Math.abs(Math.sin(timeSec * 12)) * 3.5 : Math.sin(timeSec * 2.5) * 0.8;
  const footPhase = walking ? Math.sin(timeSec * 12) * 4.5 : 0;

  ctx.save();
  ctx.translate(p.x, p.y);
  if (!p.connected) ctx.globalAlpha = 0.45;

  // Ground shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
  ctx.beginPath();
  ctx.ellipse(0, PLAYER_RADIUS - 1, PLAYER_RADIUS * 0.92, 6.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Oscillating feet
  ctx.fillStyle = '#0B0F19';
  ctx.beginPath();
  ctx.roundRect(-11, 10 + footPhase * 0.5, 8, 7, 3);
  ctx.roundRect(3, 10 - footPhase * 0.5, 8, 7, 3);
  ctx.fill();

  // Aim direction subtle indicator
  const aimX = Math.cos(p.aimAngle);
  const aimY = Math.sin(p.aimAngle);

  // Rounded-cube Shift-Bot chassis with bold dark outline
  ctx.save();
  ctx.translate(0, -bob);
  ctx.fillStyle = profile.chassisColor;
  ctx.strokeStyle = '#0B0F19';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.roundRect(-16, -18, 32, 30, 9);
  ctx.fill();
  ctx.stroke();

  // Aim-parallax glowing visor screen
  const vx = aimX * 3;
  const vy = aimY * 2;
  ctx.fillStyle = '#0B1220';
  ctx.beginPath();
  ctx.roundRect(-11 + vx, -11 + vy, 22, 13, 4);
  ctx.fill();

  ctx.fillStyle = '#E0F2FE';
  ctx.beginPath();
  ctx.arc(-4 + vx, -4.5 + vy, 2.2, 0, Math.PI * 2);
  ctx.arc(4 + vx, -4.5 + vy, 2.2, 0, Math.PI * 2);
  ctx.fill();

  // Rotating flashlight hand nub
  ctx.fillStyle = '#CBD5E1';
  ctx.strokeStyle = '#0B0F19';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(aimX * 19, aimY * 14, 4.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Overhead name pill
  ctx.font = '700 11px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  const label = p.isHost ? `★ ${p.name}` : p.name;
  const tw = ctx.measureText(label).width;
  ctx.fillStyle = p.isLocal ? 'rgba(6, 182, 212, 0.28)' : 'rgba(11, 15, 25, 0.78)';
  ctx.strokeStyle = p.isLocal ? 'rgba(6, 182, 212, 0.8)' : 'rgba(148, 163, 184, 0.28)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(-tw / 2 - 7, -39, tw + 14, 17, 6);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = p.isLocal ? '#ECFEFF' : '#E2E8F0';
  ctx.fillText(label, 0, -27);

  ctx.restore();
}

export function LobbyCanvas({ arena, localPlayerId, interpolator, onSendInput }: LobbyCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const keysRef = useRef<Set<string>>(new Set());
  const mouseWorldRef = useRef<{ x: number; y: number }>({ x: arena.width / 2, y: arena.height / 2 });
  const cameraRef = useRef<{ x: number; y: number }>({ x: arena.width / 2, y: arena.height / 2 });
  const seqRef = useRef(0);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
        return;
      }
      keysRef.current.add(e.code);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.code);
    };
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

    let lastAim = 0;

    // 20Hz input sender matching authoritative server tick
    const inputTimer = window.setInterval(() => {
      const { mx, my } = getMoveVec();
      seqRef.current += 1;
      onSendInput({
        seq: seqRef.current,
        moveX: mx,
        moveY: my,
        aimAngle: lastAim
      });
    }, SERVER_TICK_MS);

    let rafId = 0;
    let lastFrameMs = performance.now();

    const frame = (nowMs: number) => {
      const dtSec = Math.min((nowMs - lastFrameMs) / 1000, 0.05);
      lastFrameMs = nowMs;

      // Resize backing store cleanly to container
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
      lastAim = getAimAngle(localBefore);

      interpolator.predictLocal(mx, my, lastAim, dtSec, arena);
      const players = interpolator.samplePlayers(localPlayerId, nowMs);
      const local = players.find(p => p.isLocal);

      if (local) {
        cameraRef.current.x += (local.x - cameraRef.current.x) * Math.min(1, dtSec * 10);
        cameraRef.current.y += (local.y - cameraRef.current.y) * Math.min(1, dtSec * 10);
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = '#080C14';
      ctx.fillRect(0, 0, rect.width, rect.height);

      ctx.save();
      ctx.translate(rect.width / 2 - cameraRef.current.x, rect.height / 2 - cameraRef.current.y);

      // Layer 1: Rooms & subtle architectural tile grid
      for (const room of arena.rooms) {
        ctx.fillStyle = room.floorColor;
        ctx.fillRect(room.x, room.y, room.width, room.height);
      }

      ctx.strokeStyle = 'rgba(148, 163, 184, 0.05)';
      ctx.lineWidth = 1;
      for (let gx = 60; gx <= arena.width - 60; gx += 40) {
        ctx.beginPath();
        ctx.moveTo(gx, 50);
        ctx.lineTo(gx, arena.height - 50);
        ctx.stroke();
      }
      for (let gy = 50; gy <= arena.height - 50; gy += 40) {
        ctx.beginPath();
        ctx.moveTo(60, gy);
        ctx.lineTo(arena.width - 60, gy);
        ctx.stroke();
      }

      // Room labels
      ctx.font = '700 12px ui-monospace, SFMono-Regular, monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(148, 163, 184, 0.35)';
      for (const room of arena.rooms) {
        ctx.fillText(room.name.toUpperCase(), room.x + room.width / 2, room.y + 24);
      }

      // Solid & Glass walls
      for (const wall of arena.walls) {
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(wall.x1, wall.y1);
        ctx.lineTo(wall.x2, wall.y2);
        if (wall.kind === 'GLASS') {
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.65)';
          ctx.lineWidth = 5;
          ctx.setLineDash([10, 5]);
        } else {
          ctx.strokeStyle = '#334155';
          ctx.lineWidth = 8;
          ctx.lineCap = 'round';
        }
        ctx.stroke();
        ctx.restore();
      }

      // Layer 2: Y-Sorted Shift-Bots
      const sorted = [...players].sort((a, b) => a.y - b.y);
      const timeSec = nowMs / 1000;
      for (const p of sorted) {
        drawPhase1ShiftBot(ctx, p, timeSec);
      }

      ctx.restore();

      // Subtle HUD controls overlay
      ctx.fillStyle = 'rgba(11, 15, 25, 0.72)';
      ctx.beginPath();
      ctx.roundRect(12, rect.height - 34, 215, 22, 6);
      ctx.fill();
      ctx.font = '600 11px ui-monospace, SFMono-Regular, monospace';
      ctx.textAlign = 'left';
      ctx.fillStyle = '#94A3B8';
      ctx.fillText('WASD / Arrows: Move · Mouse: Aim', 20, rect.height - 19);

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
      cancelAnimationFrame(rafId);
      canvas.removeEventListener('pointermove', onPointerMove);
    };
  }, [arena, localPlayerId, interpolator, onSendInput]);

  return (
    <canvas
      ref={canvasRef}
      className="h-full w-full cursor-crosshair rounded-xl border border-night-border bg-[#080C14]"
    />
  );
}
