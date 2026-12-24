import { useEffect, useRef } from 'react';
import {
  SHIFT_BOT_MAP,
  type AccessoryKind,
  type KillAnimationStyle,
  type ShiftBotId
} from '@ns13/shared';
import { sound } from '../audio/SoundEngine';

interface KillAnimationCanvasProps {
  attackerBotId: ShiftBotId;
  victimBotId: ShiftBotId;
  cause: 'takedown' | 'stun' | 'misfire';
  killStyle: KillAnimationStyle;
  durationMs: number;
}

interface BurstParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vrot: number;
  size: number;
  kind: 'paper' | 'spark' | 'shard';
  color: string;
}

type VisorMood = 'calm' | 'menace' | 'shock' | 'pain' | 'dead';

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function easeOutCubic(t: number): number {
  const k = 1 - clamp01(t);
  return 1 - k * k * k;
}

function easeInOutQuad(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
}

function drawCutsceneAccessory(ctx: CanvasRenderingContext2D, accessory: AccessoryKind, timeSec: number): void {
  ctx.save();
  ctx.strokeStyle = '#0B0F19';
  ctx.lineWidth = 3.2;
  ctx.lineJoin = 'round';
  switch (accessory) {
    case 'clipboard':
      ctx.fillStyle = '#B45309';
      ctx.beginPath();
      ctx.roundRect(-14, -38, 28, 15, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#CBD5E1';
      ctx.fillRect(-6, -42, 12, 6);
      ctx.strokeRect(-6, -42, 12, 6);
      break;
    case 'headphones':
      ctx.lineWidth = 6.5;
      ctx.beginPath();
      ctx.arc(0, -19, 24, Math.PI * 1.08, Math.PI * 1.92);
      ctx.stroke();
      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fillStyle = '#0891B2';
      ctx.strokeStyle = '#0B0F19';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(-28, -20, 8, 17, 4);
      ctx.roundRect(20, -20, 8, 17, 4);
      ctx.fill();
      ctx.stroke();
      break;
    case 'antenna':
      ctx.beginPath();
      ctx.moveTo(0, -26);
      ctx.lineTo(0, -42);
      ctx.stroke();
      ctx.fillStyle = '#FBBF24';
      ctx.beginPath();
      ctx.arc(0, -45, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    case 'security_cap':
      ctx.fillStyle = '#1E3A8A';
      ctx.beginPath();
      ctx.roundRect(-20, -37, 40, 13, 5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(-23, -28, 46, 5);
      ctx.fillStyle = '#FACC15';
      ctx.beginPath();
      ctx.arc(0, -31, 3.2, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'beret':
      ctx.save();
      ctx.rotate(-0.18);
      ctx.fillStyle = '#6D28D9';
      ctx.beginPath();
      ctx.ellipse(3, -33, 21, 9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      break;
    case 'sprout':
      ctx.beginPath();
      ctx.moveTo(0, -26);
      ctx.quadraticCurveTo(0, -37, 3, -41);
      ctx.stroke();
      ctx.fillStyle = '#34D399';
      ctx.beginPath();
      ctx.ellipse(-7, -38, 8, 4.2, -0.4, 0, Math.PI * 2);
      ctx.ellipse(9, -39, 8, 4.2, 0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    case 'bow':
      ctx.fillStyle = '#F472B6';
      ctx.beginPath();
      ctx.moveTo(0, -31);
      ctx.lineTo(-14, -40);
      ctx.lineTo(-14, -24);
      ctx.closePath();
      ctx.moveTo(0, -31);
      ctx.lineTo(14, -40);
      ctx.lineTo(14, -24);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    case 'hardhat':
      ctx.fillStyle = '#FACC15';
      ctx.beginPath();
      ctx.arc(0, -26, 21, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillRect(-25, -28, 50, 5.5);
      ctx.strokeRect(-25, -28, 50, 5.5);
      break;
    case 'bowtie':
      ctx.fillStyle = '#F43F5E';
      ctx.beginPath();
      ctx.moveTo(0, 16);
      ctx.lineTo(-9, 11);
      ctx.lineTo(-9, 21);
      ctx.closePath();
      ctx.moveTo(0, 16);
      ctx.lineTo(9, 11);
      ctx.lineTo(9, 21);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    case 'halo': {
      const hover = Math.sin(timeSec * 6) * 2.2;
      ctx.strokeStyle = '#5EEAD4';
      ctx.shadowColor = '#14B8A6';
      ctx.shadowBlur = 14;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(0, -39 + hover, 17, 5.5, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.shadowBlur = 0;
      break;
    }
    case 'beanie':
      ctx.fillStyle = '#C2410C';
      ctx.beginPath();
      ctx.arc(0, -26, 20, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FED7AA';
      ctx.beginPath();
      ctx.arc(0, -47, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    case 'toque':
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.roundRect(-16, -37, 32, 13, 4);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(-8, -39, 8.5, 0, Math.PI * 2);
      ctx.arc(0, -42, 10, 0, Math.PI * 2);
      ctx.arc(8, -39, 8.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
  }
  ctx.restore();
}

function drawActorBot(
  ctx: CanvasRenderingContext2D,
  opts: {
    botId: ShiftBotId;
    x: number;
    y: number;
    scale?: number;
    rotation?: number;
    facing?: 1 | -1;
    mood: VisorMood;
    timeSec: number;
    xray?: boolean;
    whiteFlash?: number;
    sweat?: boolean;
    visorOpen?: number;
  }
): void {
  const {
    botId,
    x,
    y,
    scale = 1,
    rotation = 0,
    facing = 1,
    mood,
    timeSec,
    xray = false,
    whiteFlash = 0,
    sweat = false,
    visorOpen = 0
  } = opts;
  const profile = SHIFT_BOT_MAP[botId];

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  ctx.scale(scale, scale);

  // Ground shadow (only when roughly upright)
  if (Math.abs(rotation) < 0.7) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
    ctx.beginPath();
    ctx.ellipse(0, 32, 28, 9, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Feet
  ctx.fillStyle = xray ? '#0F172A' : '#1E293B';
  ctx.strokeStyle = '#0B0F19';
  ctx.lineWidth = 3.8;
  ctx.beginPath();
  ctx.roundRect(-17, 16, 13, 13, 5);
  ctx.roundRect(4, 16, 13, 13, 5);
  ctx.fill();
  ctx.stroke();

  // Backpack
  const packX = facing > 0 ? -31 : 18;
  ctx.fillStyle = xray ? '#1E293B' : profile.chassisColor;
  ctx.strokeStyle = '#0B0F19';
  ctx.lineWidth = 4.2;
  ctx.beginPath();
  ctx.roundRect(packX, -15, 13, 28, 6);
  ctx.fill();
  ctx.stroke();

  // Chassis
  ctx.fillStyle = xray ? '#090D18' : profile.chassisColor;
  ctx.strokeStyle = xray ? '#38BDF8' : '#0B0F19';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.roundRect(-23, -26, 46, 44, 14);
  ctx.fill();

  if (!xray) {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(-23, -26, 46, 44, 14);
    ctx.clip();
    ctx.fillStyle = 'rgba(2, 6, 23, 0.24)';
    ctx.fillRect(-25, 6, 50, 16);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
    ctx.beginPath();
    ctx.roundRect(-19, -22, 38, 9, 5);
    ctx.fill();
    ctx.restore();
  } else {
    // Glowing X-ray robotic skeleton ribs inside chassis!
    ctx.strokeStyle = '#BAE6FD';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, -14);
    ctx.lineTo(0, 12);
    for (const ry of [-8, -1, 6]) {
      ctx.moveTo(-11, ry);
      ctx.lineTo(11, ry);
    }
    ctx.stroke();
  }

  ctx.strokeStyle = xray ? '#38BDF8' : '#0B0F19';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.roundRect(-23, -26, 46, 44, 14);
  ctx.stroke();

  // Visor Screen
  const vx = facing * 4;
  ctx.fillStyle = '#0B1220';
  ctx.strokeStyle = '#060A12';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(-16 + vx, -16, 32, 20, 7);
  ctx.fill();
  ctx.stroke();

  if (visorOpen > 0.05) {
    // Flip-up visor shutter exposing glowing plasma emitter core!
    const glowR = 6 + visorOpen * 6;
    ctx.fillStyle = '#F43F5E';
    ctx.shadowColor = '#F43F5E';
    ctx.shadowBlur = 18 * visorOpen;
    ctx.beginPath();
    ctx.arc(vx, -6, glowR, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFF1F2';
    ctx.beginPath();
    ctx.arc(vx, -6, glowR * 0.48, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
  } else {
    // Expressive cartoon visor moods
    ctx.save();
    ctx.translate(vx, -6);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (mood === 'calm') {
      ctx.fillStyle = '#67E8F9';
      ctx.beginPath();
      ctx.arc(-6, 0, 2.8, 0, Math.PI * 2);
      ctx.arc(6, 0, 2.8, 0, Math.PI * 2);
      ctx.fill();
    } else if (mood === 'menace') {
      ctx.strokeStyle = '#FB7185';
      ctx.fillStyle = '#FB7185';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-10, -4);
      ctx.lineTo(-2, -1);
      ctx.moveTo(10, -4);
      ctx.lineTo(2, -1);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(-5, 2, 2.4, 0, Math.PI * 2);
      ctx.arc(5, 2, 2.4, 0, Math.PI * 2);
      ctx.fill();
    } else if (mood === 'shock') {
      ctx.strokeStyle = '#FEF08A';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(-6.5, 0, 4.5, 0, Math.PI * 2);
      ctx.arc(6.5, 0, 4.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#FEF08A';
      ctx.beginPath();
      ctx.arc(-6.5, 0, 1.6, 0, Math.PI * 2);
      ctx.arc(6.5, 0, 1.6, 0, Math.PI * 2);
      ctx.fill();
    } else if (mood === 'pain') {
      ctx.strokeStyle = '#FDE047';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-10, -4);
      ctx.lineTo(-3, 0);
      ctx.lineTo(-10, 4);
      ctx.moveTo(10, -4);
      ctx.lineTo(3, 0);
      ctx.lineTo(10, 4);
      ctx.stroke();
    } else {
      // Cracked crimson X_X visor
      ctx.strokeStyle = '#F43F5E';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(-10, -4.5);
      ctx.lineTo(-3, 3.5);
      ctx.moveTo(-3, -4.5);
      ctx.lineTo(-10, 3.5);
      ctx.moveTo(3, -4.5);
      ctx.lineTo(10, 3.5);
      ctx.moveTo(10, -4.5);
      ctx.lineTo(3, 3.5);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Facing-aware top accessory
  ctx.save();
  if (facing < 0) ctx.scale(-1, 1);
  drawCutsceneAccessory(ctx, profile.accessory, timeSec);
  ctx.restore();

  // Panic sweat drop
  if (sweat) {
    const sy = -30 + ((timeSec * 30) % 14);
    ctx.fillStyle = '#38BDF8';
    ctx.strokeStyle = '#0B0F19';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(facing * -26, sy, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // White hit-flash overlay
  if (whiteFlash > 0.02) {
    ctx.globalAlpha = clamp01(whiteFlash);
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.roundRect(-25, -28, 50, 48, 15);
    ctx.fill();
  }

  ctx.restore();
}

function drawJaggedBolt(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  width: number,
  seed: number
): void {
  const segs = 7;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = 16;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  for (let i = 1; i < segs; i++) {
    const t = i / segs;
    const jitter = Math.sin(seed * 19.3 + i * 7.1) * 18;
    const perpX = -(y2 - y1) / (Math.hypot(x2 - x1, y2 - y1) || 1);
    const perpY = (x2 - x1) / (Math.hypot(x2 - x1, y2 - y1) || 1);
    ctx.lineTo(x1 + (x2 - x1) * t + perpX * jitter, y1 + (y2 - y1) * t + perpY * jitter);
  }
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.restore();
}

export function KillAnimationCanvas({
  attackerBotId,
  victimBotId,
  cause,
  killStyle,
  durationMs
}: KillAnimationCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = 720;
    const H = 300;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = W * dpr;
    canvas.height = H * dpr;

    const isStun = cause === 'stun';
    const isMisfire = cause === 'misfire';
    const accent = isStun ? '#38BDF8' : isMisfire ? '#F59E0B' : '#F43F5E';

    const startMs = performance.now();
    let windupPlayed = false;
    let impactPlayed = false;
    let thudPlayed = false;
    let burstSpawned = false;
    const particles: BurstParticle[] = [];

    const spawnBurst = (cx: number, cy: number) => {
      for (let i = 0; i < 24; i++) {
        const ang = (i / 24) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
        const spd = 140 + Math.random() * 280;
        particles.push({
          x: cx,
          y: cy,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 90,
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 14,
          size: i < 8 ? 11 : 4 + Math.random() * 5,
          kind: i < 8 ? 'paper' : i % 2 === 0 ? 'spark' : 'shard',
          color: i < 8 ? '#F8FAFC' : i % 2 === 0 ? '#FFFFFF' : accent
        });
      }
    };

    let rafId = 0;
    let lastMs = startMs;

    const frame = (nowMs: number) => {
      const dtSec = Math.min(0.05, (nowMs - lastMs) / 1000);
      lastMs = nowMs;
      const elapsedMs = nowMs - startMs;
      // Normalized choreography time (0..1 across ~1150ms core animation, holds final tableau cleanly after)
      const animDur = Math.min(1150, Math.max(880, durationMs * 0.85));
      const p = clamp01(elapsedMs / animDur);
      const timeSec = elapsedMs / 1000;

      // Synchronized multi-stage Web Audio SFX
      if (!windupPlayed && p >= 0.06) {
        windupPlayed = true;
        sound.play('kill_windup');
      }
      if (!impactPlayed && p >= 0.38) {
        impactPlayed = true;
        if (killStyle === 'shock_baton' || isStun || isMisfire) {
          sound.play('kill_zap');
        } else if (killStyle === 'visor_beam') {
          sound.play('kill_laser');
        } else {
          sound.play('kill_slash');
        }
      }
      if (!thudPlayed && p >= 0.72) {
        thudPlayed = true;
        sound.play('kill_thud');
      }

      // Brief 70ms hit-stop freeze feel right at impact (p in 0.39..0.44)
      const inHitStop = p >= 0.39 && p <= 0.44;
      const shakeAmt =
        p >= 0.38 && p <= 0.68 ? Math.pow(1 - (p - 0.38) / 0.3, 1.5) * 16 : 0;
      const sx = shakeAmt > 0.2 ? Math.sin(nowMs * 0.14) * shakeAmt : 0;
      const sy = shakeAmt > 0.2 ? Math.cos(nowMs * 0.18) * shakeAmt : 0;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);

      ctx.save();
      ctx.translate(sx, sy);

      // Dramatic dark stage backdrop + floor deck
      const bgGrad = ctx.createRadialGradient(W * 0.5, H * 0.48, 25, W * 0.5, H * 0.48, W * 0.62);
      bgGrad.addColorStop(0, `${accent}42`);
      bgGrad.addColorStop(0.55, '#0C1222');
      bgGrad.addColorStop(1, '#050811');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(-20, -20, W + 40, H + 40);

      // Animated anime speedlines spinning from impact focal point
      ctx.save();
      ctx.translate(W * 0.52, H * 0.52);
      ctx.rotate(timeSec * 0.9);
      const lineAlpha = p >= 0.35 && p <= 0.78 ? 0.32 : 0.11;
      ctx.fillStyle = accent;
      ctx.globalAlpha = lineAlpha;
      for (let i = 0; i < 24; i++) {
        ctx.rotate((Math.PI * 2) / 24);
        ctx.beginPath();
        ctx.moveTo(95, -2.5);
        ctx.lineTo(440, -10);
        ctx.lineTo(440, 10);
        ctx.lineTo(95, 2.5);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      // Stage floor strip
      ctx.fillStyle = '#111A2E';
      ctx.fillRect(-20, H * 0.72, W + 40, H * 0.35);
      ctx.strokeStyle = `${accent}66`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-20, H * 0.72);
      ctx.lineTo(W + 40, H * 0.72);
      ctx.stroke();

      const floorY = H * 0.65;

      // Compute choreographed positions & poses per killStyle
      let attX = 215;
      let attY = floorY;
      let attRot = 0;
      let attFacing: 1 | -1 = 1;
      let attMood: VisorMood = 'menace';
      let attVisorOpen = 0;

      let vicX = 485;
      let vicY = floorY;
      let vicRot = 0;
      let vicFacing: 1 | -1 = -1;
      let vicMood: VisorMood = p < 0.2 ? 'calm' : p < 0.39 ? 'shock' : p < 0.62 ? 'pain' : 'dead';
      let vicXray = false;
      let vicFlash = 0;
      let vicSweat = p >= 0.18 && p < 0.42;

      if (isMisfire) {
        // Night Guard self-overload misfire
        vicX = W * 0.5;
        vicY = floorY;
        vicFacing = 1;
        vicMood = p < 0.36 ? 'shock' : p < 0.65 ? 'pain' : 'dead';
        vicXray = p >= 0.38 && p <= 0.64 && Math.floor(elapsedMs / 55) % 2 === 0;
        vicFlash = p >= 0.38 && p <= 0.48 ? 1 - (p - 0.38) / 0.1 : 0;
        if (p >= 0.55) {
          const ft = easeOutCubic((p - 0.55) / 0.32);
          vicRot = ft * 1.48;
          vicY = floorY + ft * 16;
        }
        if (p >= 0.39 && !burstSpawned) {
          burstSpawned = true;
          spawnBurst(vicX, vicY - 8);
        }
      } else if (killStyle === 'blade_slash') {
        // 1) ENERGY BLADE SLASH: crouch -> blinding dash past victim -> diagonal crimson crescent -> split & topple!
        if (p < 0.35) {
          const wt = easeInOutQuad(p / 0.35);
          attX = 160 + wt * 80;
          attRot = -0.14 * wt;
          vicX = 465;
        } else if (p < 0.48) {
          const dt = easeOutCubic((p - 0.35) / 0.13);
          attX = 240 + dt * 335;
          attRot = 0.22;
          vicX = 465 + dt * 16;
          vicFlash = p >= 0.39 ? 1 - (p - 0.39) / 0.1 : 0;
          if (p >= 0.4 && !burstSpawned) {
            burstSpawned = true;
            spawnBurst(475, floorY - 10);
          }
        } else {
          attX = 575;
          attFacing = -1;
          attRot = 0;
          const ft = easeOutCubic((p - 0.48) / 0.34);
          vicX = 481 - ft * 48;
          vicY = floorY - Math.sin(ft * Math.PI) * 26 + ft * 18;
          vicRot = -ft * 1.5;
        }
      } else if (killStyle === 'wire_snare') {
        // 2) GRAPPLE WIRE SNARE: chest latch snaps -> crimson cable whips across -> yanks & slams victim!
        attX = 190;
        if (p < 0.36) {
          attRot = -0.1 * easeOutCubic(p / 0.36);
          vicX = 515;
        } else if (p < 0.56) {
          const yt = easeOutCubic((p - 0.36) / 0.2);
          attRot = 0.16 * (1 - yt);
          vicX = 515 - yt * 125;
          vicY = floorY - Math.sin(yt * Math.PI) * 58;
          vicRot = -yt * 0.65;
          vicFlash = p <= 0.45 ? 1 - (p - 0.36) / 0.09 : 0;
          if (p >= 0.39 && !burstSpawned) {
            burstSpawned = true;
            spawnBurst(vicX, vicY);
          }
        } else {
          const st = easeOutCubic((p - 0.56) / 0.28);
          vicX = 390 - st * 15;
          vicY = floorY + st * 18;
          vicRot = -0.65 - st * 0.85;
        }
      } else if (killStyle === 'shock_baton') {
        // 3) OVERCHARGE SHOCK BATON: attacker leaps overhead -> slams lightning baton -> X-ray jolt -> collapse!
        if (p < 0.38) {
          const lt = easeInOutQuad(p / 0.38);
          attX = 185 + lt * 185;
          attY = floorY - Math.sin(lt * Math.PI) * 86;
          attRot = -0.35 + lt * 0.65;
          vicX = 470;
        } else if (p < 0.66) {
          attX = 370;
          attY = floorY;
          attRot = 0.18;
          vicX = 470 + Math.sin(nowMs * 0.2) * 5;
          vicXray = Math.floor(elapsedMs / 50) % 2 === 0;
          vicFlash = p <= 0.46 ? 1 - (p - 0.38) / 0.08 : 0;
          if (p >= 0.39 && !burstSpawned) {
            burstSpawned = true;
            spawnBurst(470, floorY - 12);
          }
        } else {
          const ft = easeOutCubic((p - 0.66) / 0.26);
          attX = 370 - ft * 34;
          attRot = 0.18 * (1 - ft);
          vicX = 470 + ft * 42;
          vicY = floorY + ft * 18;
          vicRot = ft * 1.48;
        }
      } else {
        // 4) LASER VISOR BEAM: visor flips open & charges plasma core -> massive screen-wide crimson laser!
        attX = 180;
        if (p < 0.38) {
          attVisorOpen = easeOutCubic(p / 0.35);
          vicX = 505;
        } else if (p < 0.66) {
          attVisorOpen = 1;
          attX = 180 - 12 * (1 - (p - 0.38) / 0.28);
          const kt = easeOutCubic((p - 0.38) / 0.28);
          vicX = 505 + kt * 72;
          vicY = floorY - Math.sin(kt * Math.PI) * 28;
          vicRot = kt * 0.85;
          vicFlash = p <= 0.47 ? 1 - (p - 0.38) / 0.09 : 0;
          if (p >= 0.39 && !burstSpawned) {
            burstSpawned = true;
            spawnBurst(505, floorY - 8);
          }
        } else {
          attVisorOpen = Math.max(0, 1 - (p - 0.66) / 0.22);
          const ft = easeOutCubic((p - 0.66) / 0.24);
          vicX = 577 + ft * 18;
          vicY = floorY + ft * 18;
          vicRot = 0.85 + ft * 0.65;
        }
      }

      // Draw Victim Shift-Bot
      drawActorBot(ctx, {
        botId: victimBotId,
        x: vicX,
        y: vicY,
        scale: 1.28,
        rotation: vicRot,
        facing: vicFacing,
        mood: vicMood,
        timeSec,
        xray: vicXray,
        whiteFlash: vicFlash,
        sweat: vicSweat
      });

      // Draw Attacker Shift-Bot (unless self-misfire)
      if (!isMisfire) {
        drawActorBot(ctx, {
          botId: attackerBotId,
          x: attX,
          y: attY,
          scale: 1.32,
          rotation: attRot,
          facing: attFacing,
          mood: attMood,
          timeSec,
          visorOpen: attVisorOpen
        });
      }

      // Weapon & Energy Overlays per Style
      if (isMisfire && p >= 0.36 && p <= 0.72) {
        for (let b = 0; b < 4; b++) {
          const ang = (b / 4) * Math.PI * 2 + timeSec * 8;
          drawJaggedBolt(
            ctx,
            vicX,
            vicY - 8,
            vicX + Math.cos(ang) * 95,
            vicY - 8 + Math.sin(ang) * 65,
            b % 2 === 0 ? '#F59E0B' : '#FEF08A',
            4.5,
            timeSec + b
          );
        }
      } else if (killStyle === 'blade_slash') {
        // Energy blade gleam during windup
        if (p >= 0.14 && p < 0.42) {
          ctx.save();
          ctx.translate(attX + 34, attY - 6);
          ctx.rotate(-0.45);
          ctx.fillStyle = '#F43F5E';
          ctx.shadowColor = '#F43F5E';
          ctx.shadowBlur = 18;
          ctx.beginPath();
          ctx.moveTo(0, -4);
          ctx.lineTo(54, -10);
          ctx.lineTo(66, 0);
          ctx.lineTo(54, 6);
          ctx.lineTo(0, 4);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#FFF1F2';
          ctx.fillRect(4, -2, 50, 3);
          ctx.restore();
        }
        // Massive screen-wide diagonal crimson anime slash
        if (p >= 0.36 && p <= 0.64) {
          const st = (p - 0.36) / 0.28;
          ctx.save();
          ctx.globalAlpha = 1 - st;
          ctx.strokeStyle = '#F43F5E';
          ctx.shadowColor = '#F43F5E';
          ctx.shadowBlur = 26;
          ctx.lineWidth = 24 * (1 - st * 0.65);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(120, H * 0.76);
          ctx.quadraticCurveTo(W * 0.5, H * 0.36, 620, H * 0.18);
          ctx.stroke();
          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = 8 * (1 - st * 0.6);
          ctx.stroke();
          ctx.restore();
        }
      } else if (killStyle === 'wire_snare' && p >= 0.22 && p <= 0.64) {
        const reach = p < 0.38 ? easeOutCubic((p - 0.22) / 0.16) : 1;
        const endX = attX + 26 + (vicX - 18 - (attX + 26)) * reach;
        const endY = attY - 6 + (vicY - 8 - (attY - 6)) * reach;
        ctx.save();
        ctx.strokeStyle = '#F43F5E';
        ctx.shadowColor = '#F43F5E';
        ctx.shadowBlur = 14;
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.moveTo(attX + 22, attY - 4);
        ctx.quadraticCurveTo(
          (attX + endX) / 2,
          (attY + endY) / 2 - 22 * Math.sin(p * 26),
          endX,
          endY
        );
        ctx.stroke();
        ctx.strokeStyle = '#FFF1F2';
        ctx.lineWidth = 2.5;
        ctx.stroke();
        // Barbed tip
        ctx.fillStyle = '#FFF1F2';
        ctx.beginPath();
        ctx.arc(endX, endY, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (killStyle === 'shock_baton' && p >= 0.36 && p <= 0.68) {
        drawJaggedBolt(ctx, attX + 24, attY - 12, vicX - 6, vicY - 8, accent, 7, timeSec * 4);
        drawJaggedBolt(ctx, attX + 24, attY - 6, vicX + 6, vicY + 6, '#FFFFFF', 3.5, timeSec * 5 + 2);
        drawJaggedBolt(ctx, vicX - 24, vicY - 36, vicX + 26, vicY + 22, accent, 3.2, timeSec * 6 + 4);
      } else if (killStyle === 'visor_beam') {
        if (p < 0.38) {
          // Charging plasma orb + inward rays
          const ct = p / 0.38;
          ctx.save();
          ctx.strokeStyle = '#FDA4AF';
          ctx.lineWidth = 2.5;
          for (let i = 0; i < 8; i++) {
            const a = (i / 8) * Math.PI * 2 + timeSec * 5;
            const rOut = 58 * (1 - ct * 0.75);
            const rIn = 14;
            ctx.beginPath();
            ctx.moveTo(attX + 8 + Math.cos(a) * rOut, attY - 8 + Math.sin(a) * rOut);
            ctx.lineTo(attX + 8 + Math.cos(a) * rIn, attY - 8 + Math.sin(a) * rIn);
            ctx.stroke();
          }
          ctx.restore();
        } else if (p <= 0.68) {
          const bt = (p - 0.38) / 0.3;
          const beamH = (1 - bt * 0.55) * 44;
          ctx.save();
          ctx.fillStyle = '#F43F5E';
          ctx.shadowColor = '#F43F5E';
          ctx.shadowBlur = 28;
          ctx.fillRect(attX + 12, attY - 8 - beamH / 2, W - attX, beamH);
          ctx.fillStyle = '#FFF1F2';
          ctx.fillRect(attX + 12, attY - 8 - beamH * 0.26, W - attX, beamH * 0.52);
          ctx.restore();
        }
      }

      // Physics spark, shard & office paper burst
      if (!inHitStop) {
        for (const pt of particles) {
          pt.x += pt.vx * dtSec;
          pt.y += pt.vy * dtSec;
          pt.vy += 420 * dtSec;
          pt.rot += pt.vrot * dtSec;
        }
      }
      for (const pt of particles) {
        ctx.save();
        ctx.translate(pt.x, pt.y);
        ctx.rotate(pt.rot);
        ctx.fillStyle = pt.color;
        if (pt.kind === 'paper') {
          ctx.strokeStyle = '#334155';
          ctx.lineWidth = 1.2;
          ctx.fillRect(-pt.size * 0.45, -pt.size * 0.6, pt.size * 0.9, pt.size * 1.2);
          ctx.strokeRect(-pt.size * 0.45, -pt.size * 0.6, pt.size * 0.9, pt.size * 1.2);
        } else {
          ctx.beginPath();
          ctx.arc(0, 0, pt.size * 0.55, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // Impact white/accent freeze flash
      if (p >= 0.38 && p <= 0.48) {
        const fa = (1 - (p - 0.38) / 0.1) * 0.72;
        ctx.fillStyle = `rgba(255, 255, 255, ${fa.toFixed(3)})`;
        ctx.fillRect(-20, -20, W + 40, H + 40);
      }

      ctx.restore();

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, [attackerBotId, victimBotId, cause, killStyle, durationMs]);

  return (
    <canvas
      ref={canvasRef}
      className="h-56 w-full object-cover sm:h-64"
      style={{ display: 'block' }}
    />
  );
}
