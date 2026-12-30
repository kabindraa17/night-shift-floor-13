import { useEffect, useRef } from 'react';
import type { KillAnimationStyle, ShiftBotId } from '@ns13/shared';
import { sound } from '../audio/SoundEngine';
import { drawActor, drawLostThings, handOffset, type Landing } from '../engine/art/people/actor';
import type { Mood } from '../engine/art/people/types';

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

/** Raised level with the victim's eyes. */
const TORCH_HAND = { forward: 11, up: 9 } as const;
/** Where the victim stands when hit, and where their things land clear of them. */
const LOST: Record<KillAnimationStyle | 'misfire', Landing & { x: number }> = {
  blade_slash: { x: 475, torch: 40, hat: -138 },
  wire_snare: { x: 500, torch: 90, hat: -34 },
  shock_baton: { x: 470, torch: -66, hat: 142 },
  visor_beam: { x: 505, torch: -84, hat: -12 },
  misfire: { x: 360, torch: -112, hat: 104 }
};
/** Warm sparks. Red ones would look like blood. */
const SPARK = '#FDE68A';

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
          color: i < 8 ? '#F8FAFC' : i % 2 === 0 ? '#FFFFFF' : SPARK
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
      let attHand: { forward: number; up: number } | undefined;
      /** How far the torch has charged up for the blinding flash. */
      let glare = 0;

      let vicX = 485;
      let vicY = floorY;
      let vicRot = 0;
      let vicFacing: 1 | -1 = -1;
      let vicMood: Mood = p < 0.2 ? 'calm' : p < 0.39 ? 'shock' : p < 0.62 ? 'pain' : 'out';
      let vicShadow = false;
      let vicFlash = 0;

      if (isMisfire) {
        // The Night Guard's own stun shot goes off in their hands
        vicX = W * 0.5;
        vicY = floorY;
        vicFacing = 1;
        vicMood = p < 0.36 ? 'shock' : p < 0.65 ? 'pain' : 'out';
        vicShadow = p >= 0.38 && p <= 0.64 && Math.floor(elapsedMs / 55) % 2 === 0;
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
        // 1) Blade: crouch, dash past the victim, one bright arc, then they fold and fall
        attHand = p < 0.35 ? { forward: 6, up: 9 } : { forward: 13, up: 6 };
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
        // 2) Snare: a cable whips across, pulls the victim off their feet and drops them
        attX = 190;
        attHand = p < 0.56 ? { forward: 13 - (p < 0.38 ? 0 : 5), up: 7 } : { forward: 8, up: 3 };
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
        // 3) Shock baton: leap, swing down, the lights jump between bright and black, then a collapse
        attHand = { forward: 5 + 8 * clamp01((p - 0.28) / 0.1), up: 25 - 19 * clamp01((p - 0.28) / 0.1) };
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
          vicShadow = Math.floor(elapsedMs / 50) % 2 === 0;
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
        // 4) Blinding flash (wire id visor_beam): the torch charges up and throws one huge beam
        attX = 180;
        attHand = TORCH_HAND;
        if (p < 0.38) {
          glare = easeOutCubic(p / 0.35);
          vicX = 505;
        } else if (p < 0.66) {
          glare = 1;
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
          glare = Math.max(0, 1 - (p - 0.66) / 0.22);
          const ft = easeOutCubic((p - 0.66) / 0.24);
          vicX = 577 + ft * 18;
          vicY = floorY + ft * 18;
          vicRot = 0.85 + ft * 0.65;
        }
      }

      drawActor(ctx, {
        botId: victimBotId,
        x: vicX,
        y: vicY,
        floorY,
        rotation: vicRot,
        facing: vicFacing,
        mood: vicMood,
        silhouette: vicShadow,
        flash: vicFlash,
        bareHead: p >= 0.39
      });
      if (p >= 0.39) {
        const drop = easeInOutQuad((p - 0.39) / 0.4);
        const lost = LOST[isMisfire ? 'misfire' : killStyle];
        drawLostThings(ctx, victimBotId, lost.x, floorY, lost, drop, timeSec);
      }

      // Nobody else is there when a stun shot misfires
      if (!isMisfire) {
        drawActor(ctx, {
          botId: attackerBotId,
          x: attX,
          y: attY,
          floorY,
          rotation: attRot,
          facing: attFacing,
          mood: 'menace',
          hand: attHand,
          held: killStyle === 'shock_baton' ? 'baton' : killStyle === 'visor_beam' ? 'torch' : 'nothing'
        });
      }

      // Light and weapons on top, one set per style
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
      } else if (!isMisfire && killStyle === 'blade_slash' && attHand) {
        // Blade catching the light before the dash
        if (p >= 0.14 && p < 0.42) {
          ctx.save();
          const grip = handOffset(ctx, attackerBotId, attFacing, attHand);
          ctx.translate(attX + grip.x, attY + grip.y);
          ctx.rotate(-0.45 + attRot);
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
        // One wide arc of light across the stage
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
      } else if (!isMisfire && killStyle === 'wire_snare' && p >= 0.22 && p <= 0.64) {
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
      } else if (!isMisfire && killStyle === 'shock_baton' && p >= 0.36 && p <= 0.68) {
        drawJaggedBolt(ctx, attX + 24, attY - 12, vicX - 6, vicY - 8, accent, 7, timeSec * 4);
        drawJaggedBolt(ctx, attX + 24, attY - 6, vicX + 6, vicY + 6, '#FFFFFF', 3.5, timeSec * 5 + 2);
        drawJaggedBolt(ctx, vicX - 24, vicY - 36, vicX + 26, vicY + 22, accent, 3.2, timeSec * 6 + 4);
      } else if (!isMisfire && killStyle === 'visor_beam') {
        const lens = handOffset(ctx, attackerBotId, attFacing, TORCH_HAND, 7);
        const lx = attX + lens.x;
        const ly = attY + lens.y;
        ctx.save();
        // Halo that swells with the charge and fades again after the beam
        ctx.fillStyle = 'rgba(254, 240, 138, 0.3)';
        for (const r of [34, 22, 12]) {
          ctx.beginPath();
          ctx.arc(lx, ly, r * glare, 0, Math.PI * 2);
          ctx.fill();
        }
        if (p < 0.38) {
          // Light gathering into the lens
          const ct = p / 0.38;
          ctx.strokeStyle = '#FDE68A';
          ctx.lineWidth = 2.5;
          const rOut = 58 * (1 - ct * 0.75);
          for (let i = 0; i < 8; i++) {
            const a = (i / 8) * Math.PI * 2 + timeSec * 5;
            ctx.beginPath();
            ctx.moveTo(lx + Math.cos(a) * rOut, ly + Math.sin(a) * rOut);
            ctx.lineTo(lx + Math.cos(a) * 12, ly + Math.sin(a) * 12);
            ctx.stroke();
          }
        } else if (p <= 0.68) {
          const bt = (p - 0.38) / 0.3;
          ctx.globalAlpha = 1 - bt * 0.75;
          for (const [color, open] of [['rgba(253, 230, 138, 0.45)', 120], ['rgba(254, 249, 195, 0.7)', 74], ['#FFFFFF', 34]] as const) {
            const half = open * (1 - bt * 0.5);
            ctx.fillStyle = color;
            ctx.beginPath();
            ctx.moveTo(lx, ly - 5);
            ctx.lineTo(W + 20, ly - half);
            ctx.lineTo(W + 20, ly + half);
            ctx.lineTo(lx, ly + 5);
            ctx.closePath();
            ctx.fill();
          }
        }
        ctx.restore();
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

      // The lights sag once it is over
      if (p > 0.72) {
        ctx.fillStyle = `rgba(3, 5, 12, ${(0.34 * clamp01((p - 0.72) / 0.28)).toFixed(3)})`;
        ctx.fillRect(-20, -20, W + 40, H + 40);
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
