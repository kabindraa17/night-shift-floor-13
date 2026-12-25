import type { MapDecal } from '@ns13/shared';
import { hash, hashString, rgba } from './palette';

type Ctx = CanvasRenderingContext2D;

const MONO = 'ui-monospace, SFMono-Regular, monospace';

function drawCrackBranch(ctx: Ctx, x: number, y: number, angle: number, len: number, lw: number, seed: number): void {
  const steps = 5;
  for (let i = 1; i <= steps; i++) {
    angle += (hash(seed + i) - 0.5) * 0.9;
    const nx = x + (Math.cos(angle) * len) / steps;
    const ny = y + (Math.sin(angle) * len) / steps;
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(nx, ny);
    ctx.stroke();
    x = nx;
    y = ny;
    if (lw > 1.6 && i > 1 && i < steps) {
      drawCrackBranch(ctx, x, y, angle + (hash(seed + i * 3) > 0.5 ? 0.8 : -0.8), len * 0.32, 1.2, seed + i * 41);
    }
  }
}

/** Draws one floor decal. All shapes are centered on the decal and fit its width and height. */
export function drawDecal(ctx: Ctx, d: MapDecal): void {
  const w = d.width;
  const h = d.height;
  const seed = hashString(d.id);
  ctx.save();
  ctx.translate(d.x, d.y);
  ctx.rotate(d.rotation ?? 0);

  switch (d.kind) {
    case 'arrow': {
      // Points along its longer side: right when wide, up when tall
      if (h > w) ctx.rotate(-Math.PI / 2);
      const len = Math.max(w, h);
      const span = Math.min(w, h);
      const head = Math.min(len * 0.45, span);
      ctx.fillStyle = rgba(d.color ?? '#FACC15', 0.6);
      ctx.beginPath();
      ctx.moveTo(len / 2, 0);
      ctx.lineTo(len / 2 - head, -span / 2);
      ctx.lineTo(len / 2 - head, -span / 5);
      ctx.lineTo(-len / 2, -span / 5);
      ctx.lineTo(-len / 2, span / 5);
      ctx.lineTo(len / 2 - head, span / 5);
      ctx.lineTo(len / 2 - head, span / 2);
      ctx.fill();
      break;
    }
    case 'hazard_stripe': {
      const s = 13;
      ctx.beginPath();
      ctx.rect(-w / 2, -h / 2, w, h);
      ctx.clip();
      ctx.fillStyle = rgba(d.color ?? '#F59E0B', 0.62);
      ctx.fillRect(-w / 2, -h / 2, w, h);
      ctx.fillStyle = 'rgba(12, 12, 16, 0.78)';
      for (let x = -w / 2 - h; x < w / 2 + h; x += s * 2) {
        ctx.beginPath();
        ctx.moveTo(x, h / 2);
        ctx.lineTo(x + s, h / 2);
        ctx.lineTo(x + s + h, -h / 2);
        ctx.lineTo(x + h, -h / 2);
        ctx.fill();
      }
      break;
    }
    case 'floor_text': {
      const text = (d.text ?? '').toUpperCase();
      if (!text) break;
      ctx.font = `900 ${h}px ${MONO}`;
      const fit = Math.min(1, w / Math.max(1, ctx.measureText(text).width));
      ctx.scale(fit, fit);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = rgba(d.color ?? '#E2E8F0', 0.36);
      ctx.fillText(text, 0, 0);
      break;
    }
    case 'light_pool': {
      const c = d.color ?? '#FDE68A';
      ctx.scale(1, h / w);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, w / 2);
      g.addColorStop(0, rgba(c, 0.3));
      g.addColorStop(0.5, rgba(c, 0.13));
      g.addColorStop(1, rgba(c, 0));
      ctx.fillStyle = g;
      ctx.fillRect(-w / 2, -w / 2, w, w);
      break;
    }
    case 'puddle': {
      const c = d.color ?? '#5EA7C4';
      const n = 12;
      const pt = (i: number) => {
        const k = 0.78 + hash(seed + (i % n)) * 0.22;
        const a = (i / n) * Math.PI * 2;
        return { x: Math.cos(a) * (w / 2) * k, y: Math.sin(a) * (h / 2) * k };
      };
      ctx.beginPath();
      for (let i = 0; i <= n; i++) {
        const a = pt(i);
        const b = pt(i + 1);
        if (i === 0) ctx.moveTo((a.x + b.x) / 2, (a.y + b.y) / 2);
        else ctx.quadraticCurveTo(a.x, a.y, (a.x + b.x) / 2, (a.y + b.y) / 2);
      }
      ctx.fillStyle = rgba(c, 0.28);
      ctx.strokeStyle = rgba(c, 0.4);
      ctx.lineWidth = 3;
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = 'rgba(240, 250, 255, 0.4)';
      ctx.lineWidth = 2.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.ellipse(-w * 0.08, -h * 0.08, w * 0.24, h * 0.2, 0, Math.PI * 1.05, Math.PI * 1.55);
      ctx.stroke();
      break;
    }
    case 'crack':
      ctx.beginPath();
      ctx.rect(-w / 2, -h / 2, w, h);
      ctx.clip();
      ctx.lineCap = 'round';
      ctx.strokeStyle = d.color ?? 'rgba(2, 4, 10, 0.62)';
      drawCrackBranch(ctx, -w / 2 + 2, 0, 0, w, 2.8, seed);
      break;
    case 'paper_scatter': {
      const n = Math.min(24, Math.max(3, Math.round((w * h) / 900)));
      for (let i = 0; i < n; i++) {
        ctx.save();
        ctx.translate((hash(seed + i * 3) - 0.5) * (w - 18), (hash(seed + i * 5) - 0.5) * (h - 18));
        ctx.rotate(hash(seed + i * 7) * Math.PI * 2);
        ctx.fillStyle = 'rgba(2, 6, 18, 0.35)';
        ctx.fillRect(-6, -7, 14, 18);
        ctx.fillStyle = hash(seed + i * 11) > 0.8 ? '#D9C38F' : '#C9D0DA';
        ctx.fillRect(-7, -9, 14, 18);
        ctx.fillStyle = 'rgba(60, 72, 92, 0.6)';
        for (let l = 0; l < 4; l++) ctx.fillRect(-5, -6 + l * 4, l === 3 ? 6 : 10, 1.3);
        ctx.restore();
      }
      break;
    }
    case 'logo_13': {
      const r = Math.min(w, h) / 2;
      const c = d.color ?? '#22D3EE';
      ctx.strokeStyle = rgba(c, 0.5);
      ctx.fillStyle = rgba(c, 0.1);
      ctx.lineWidth = r * 0.07;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.93, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.lineWidth = r * 0.025;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.8, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = rgba(c, 0.6);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `900 ${r * 0.95}px ${MONO}`;
      ctx.fillText('13', 0, 0);
      ctx.font = `800 ${r * 0.16}px ${MONO}`;
      ctx.fillText('NIGHT SHIFT', 0, r * 0.55);
      break;
    }
    case 'parking_line':
      // An open bay: three painted sides, with the entrance on the +x end
      ctx.strokeStyle = rgba(d.color ?? '#E2E8F0', 0.45);
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(w / 2, -h / 2 + 2.5);
      ctx.lineTo(-w / 2 + 2.5, -h / 2 + 2.5);
      ctx.lineTo(-w / 2 + 2.5, h / 2 - 2.5);
      ctx.lineTo(w / 2, h / 2 - 2.5);
      ctx.stroke();
      break;
  }
  ctx.restore();
}
