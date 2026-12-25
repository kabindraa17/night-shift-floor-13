import type { MapProp, MapPropKind } from '@ns13/shared';
import type { FurniturePropKind } from './propsNew';

export type FixtureProp = Omit<MapProp, 'kind'> & { kind: Exclude<MapPropKind, FurniturePropKind> };

/** Office fixtures and consoles. The furniture and machinery set lives in propsNew.ts. */
export function drawFixture(ctx: CanvasRenderingContext2D, prop: FixtureProp, timeSec: number): void {
  switch (prop.kind) {
    case 'rug': {
      ctx.fillStyle = 'rgba(30, 41, 59, 0.55)';
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.25)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(prop.x, prop.y, prop.width, prop.height, 18);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.22)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.roundRect(prop.x + 10, prop.y + 10, prop.width - 20, prop.height - 20, 12);
      ctx.stroke();
      ctx.setLineDash([]);
      break;
    }
    case 'cables': {
      const vertical = prop.height > prop.width;
      const len = vertical ? prop.height : prop.width;
      const across = vertical ? prop.width : prop.height;
      ctx.translate(prop.x, prop.y);
      if (vertical) {
        ctx.translate(prop.width, 0);
        ctx.rotate(Math.PI / 2);
      }
      ['#06B6D4', '#F59E0B', '#F43F5E'].forEach((hex, idx) => {
        const yOff = across / 2 + (idx - 1) * 7;
        ctx.strokeStyle = hex;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(0, yOff);
        ctx.bezierCurveTo(len * 0.35, yOff + (idx - 1) * 5, len * 0.65, yOff - (idx - 1) * 5, len, yOff);
        ctx.stroke();
      });
      // Floor cable clamps
      ctx.fillStyle = '#334155';
      ctx.fillRect(len * 0.25, across / 2 - 12, 10, 24);
      ctx.fillRect(len * 0.72, across / 2 - 12, 10, 24);
      break;
    }
    case 'helipad_pad': {
      const cx = prop.x + prop.width / 2;
      const cy = prop.y + prop.height / 2;
      const r = Math.min(prop.width, prop.height) * 0.44;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.75)';
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = Math.min(6, r * 0.09);
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.45)';
      ctx.lineWidth = 2;
      ctx.setLineDash([12, 10]);
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.84, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      // Giant painted H
      ctx.fillStyle = 'rgba(251, 191, 36, 0.85)';
      ctx.font = `900 ${Math.round(r * 0.95)}px ui-monospace, SFMono-Regular, monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('H', cx, cy + r * 0.05);
      break;
    }
    case 'conference_table': {
      const cx = prop.x + prop.width / 2;
      const cy = prop.y + prop.height / 2;
      // Surrounding office chairs
      const chairOffsets = [
        { dx: -prop.width * 0.36, dy: -prop.height * 0.52 },
        { dx: prop.width * 0.36, dy: -prop.height * 0.52 },
        { dx: -prop.width * 0.36, dy: prop.height * 0.52 },
        { dx: prop.width * 0.36, dy: prop.height * 0.52 }
      ];
      ctx.fillStyle = '#334155';
      ctx.strokeStyle = '#0B0F19';
      ctx.lineWidth = 2;
      for (const ch of chairOffsets) {
        ctx.beginPath();
        ctx.arc(cx + ch.dx, cy + ch.dy, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      // Executive oval mahogany/slate tabletop
      ctx.fillStyle = '#293548';
      ctx.strokeStyle = '#0B0F19';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.ellipse(cx, cy, prop.width / 2, prop.height / 2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(cx, cy, prop.width / 2 - 9, prop.height / 2 - 9, 0, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }
    case 'cryo_pod': {
      ctx.fillStyle = '#1E293B';
      ctx.strokeStyle = '#0B0F19';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(prop.x, prop.y, prop.width, prop.height, 12);
      ctx.fill();
      ctx.stroke();
      const glow = 0.65 + 0.3 * Math.sin(timeSec * 3.2);
      ctx.fillStyle = `rgba(34, 211, 238, ${glow.toFixed(2)})`;
      ctx.shadowColor = '#22D3EE';
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.roundRect(prop.x + 8, prop.y + 12, prop.width - 16, prop.height - 24, 8);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(224, 242, 254, 0.55)';
      ctx.fillRect(prop.x + 12, prop.y + 18, 5, prop.height - 36);
      break;
    }
    case 'greenhouse_bed': {
      ctx.fillStyle = '#3F2E21';
      ctx.strokeStyle = '#0B0F19';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(prop.x, prop.y, prop.width, prop.height, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#14532D';
      ctx.fillRect(prop.x + 6, prop.y + 6, prop.width - 12, prop.height - 12);
      const bushes = Math.max(3, Math.floor(prop.width / 32));
      for (let i = 0; i < bushes; i++) {
        const bx = prop.x + 18 + i * ((prop.width - 36) / Math.max(1, bushes - 1));
        const by = prop.y + prop.height / 2;
        ctx.fillStyle = '#10B981';
        ctx.beginPath();
        ctx.arc(bx, by, 13, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#34D399';
        ctx.beginPath();
        ctx.arc(bx - 3, by - 3, 7, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'lockers': {
      ctx.fillStyle = '#334155';
      ctx.strokeStyle = '#0B0F19';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(prop.x, prop.y, prop.width, prop.height, 6);
      ctx.fill();
      ctx.stroke();
      const horizontal = prop.width > prop.height;
      const bays = horizontal ? Math.max(2, Math.floor(prop.width / 28)) : Math.max(2, Math.floor(prop.height / 28));
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 2;
      for (let i = 1; i < bays; i++) {
        ctx.beginPath();
        if (horizontal) {
          const lx = prop.x + (prop.width * i) / bays;
          ctx.moveTo(lx, prop.y + 3);
          ctx.lineTo(lx, prop.y + prop.height - 3);
        } else {
          const ly = prop.y + (prop.height * i) / bays;
          ctx.moveTo(prop.x + 3, ly);
          ctx.lineTo(prop.x + prop.width - 3, ly);
        }
        ctx.stroke();
      }
      ctx.fillStyle = '#38BDF8';
      ctx.fillRect(prop.x + 6, prop.y + 6, 8, 4);
      break;
    }
    case 'vending': {
      ctx.fillStyle = '#1E293B';
      ctx.strokeStyle = '#0B0F19';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(prop.x, prop.y, prop.width, prop.height, 7);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#0EA5E9';
      ctx.fillRect(prop.x + 7, prop.y + 7, prop.width - 22, prop.height - 14);
      ctx.fillStyle = '#F43F5E';
      ctx.fillRect(prop.x + 10, prop.y + 11, prop.width - 28, 5);
      ctx.fillStyle = '#FACC15';
      ctx.fillRect(prop.x + 10, prop.y + 20, prop.width - 28, 5);
      ctx.fillStyle = '#10B981';
      ctx.fillRect(prop.x + 10, prop.y + 29, prop.width - 28, 5);
      break;
    }
    case 'filing_cabinet': {
      ctx.fillStyle = '#475569';
      ctx.strokeStyle = '#0B0F19';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(prop.x, prop.y, prop.width, prop.height, 5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#1E293B';
      ctx.fillRect(prop.x + 6, prop.y + 8, prop.width - 12, prop.height - 16);
      ctx.fillStyle = '#F59E0B';
      ctx.fillRect(prop.x + prop.width / 2 - 5, prop.y + 16, 10, 4);
      ctx.fillRect(prop.x + prop.width / 2 - 5, prop.y + prop.height - 20, 10, 4);
      break;
    }
    case 'solar_panel': {
      ctx.fillStyle = '#0F172A';
      ctx.strokeStyle = '#0B0F19';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(prop.x, prop.y, prop.width, prop.height, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#1D4ED8';
      ctx.fillRect(prop.x + 5, prop.y + 5, prop.width - 10, prop.height - 10);
      ctx.strokeStyle = 'rgba(147, 197, 253, 0.5)';
      ctx.lineWidth = 1.5;
      for (let gx = prop.x + 22; gx < prop.x + prop.width - 8; gx += 20) {
        ctx.beginPath();
        ctx.moveTo(gx, prop.y + 5);
        ctx.lineTo(gx, prop.y + prop.height - 5);
        ctx.stroke();
      }
      break;
    }
    case 'bell': {
      const cx = prop.x + prop.width / 2;
      const cy = prop.y + prop.height / 2;
      // Conference pedestal base
      ctx.fillStyle = '#1E293B';
      ctx.strokeStyle = '#0B0F19';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(cx, cy, prop.width / 2 + 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Brushed metal inner ring
      ctx.strokeStyle = '#64748B';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, prop.width / 2 - 4, 0, Math.PI * 2);
      ctx.stroke();

      // Glowing red emergency dome button
      ctx.fillStyle = '#EF4444';
      ctx.shadowColor = 'rgba(239, 68, 68, 0.55)';
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.arc(cx, cy - 2, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = '#0B0F19';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // Glass dome highlight
      ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
      ctx.beginPath();
      ctx.arc(cx - 5, cy - 7, 4.5, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'cctv_desk': {
      ctx.fillStyle = '#1E293B';
      ctx.strokeStyle = '#0B0F19';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(prop.x, prop.y, prop.width, prop.height, 8);
      ctx.fill();
      ctx.stroke();

      // Top bezel
      ctx.fillStyle = '#334155';
      ctx.fillRect(prop.x + 5, prop.y + 5, prop.width - 10, 8);

      // Glowing cyan dual monitors
      const pulse = 0.72 + 0.28 * Math.sin(timeSec * 3);
      ctx.fillStyle = `rgba(6, 182, 212, ${pulse.toFixed(2)})`;
      ctx.shadowColor = '#06B6D4';
      ctx.shadowBlur = 10;
      ctx.fillRect(prop.x + 10, prop.y + 16, 25, 19);
      ctx.fillRect(prop.x + prop.width - 35, prop.y + 16, 25, 19);
      ctx.shadowBlur = 0;

      // Keyboard deck
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(prop.x + 14, prop.y + 48, prop.width - 28, 14);
      ctx.fillStyle = '#475569';
      ctx.fillRect(prop.x + 18, prop.y + 52, prop.width - 36, 6);
      break;
    }
    case 'server_rack': {
      ctx.fillStyle = '#0F172A';
      ctx.strokeStyle = '#0B0F19';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(prop.x, prop.y, prop.width, prop.height, 6);
      ctx.fill();
      ctx.stroke();

      // Front metallic vent grille
      ctx.fillStyle = '#1E293B';
      ctx.fillRect(prop.x + 6, prop.y + 6, prop.width - 12, prop.height - 12);

      // Blade LEDs fill whatever footprint the rack has
      const cols = Math.max(1, Math.floor((prop.width - 14) / 19));
      const rows = Math.max(1, Math.floor((prop.height - 14) / 22));
      for (let r = 0; r < rows; r++) {
        for (let i = 0; i < cols; i++) {
          const lx = prop.x + 11 + i * 19;
          const ly = prop.y + 11 + r * 22;
          const blink = Math.sin(timeSec * 5 + i * 1.7 + r * 2.3) > 0;
          ctx.fillStyle = blink ? '#10B981' : '#065F46';
          ctx.fillRect(lx, ly, 9, 5);
          ctx.fillStyle = (i + r) % 2 === 0 ? '#38BDF8' : '#0284C7';
          ctx.fillRect(lx, ly + 9, 9, 4);
        }
      }
      break;
    }
    case 'crate':
      ctx.fillStyle = '#45322E';
      ctx.strokeStyle = '#0B0F19';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(prop.x, prop.y, prop.width, prop.height, 6);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.45)';
      ctx.lineWidth = 2;
      ctx.strokeRect(prop.x + 7, prop.y + 7, prop.width - 14, prop.height - 14);
      ctx.beginPath();
      ctx.moveTo(prop.x + 7, prop.y + 7);
      ctx.lineTo(prop.x + prop.width - 7, prop.y + prop.height - 7);
      ctx.stroke();
      break;
    case 'plant': {
      const cx = prop.x + prop.width / 2;
      const cy = prop.y + prop.height / 2;
      ctx.fillStyle = '#475569';
      ctx.strokeStyle = '#0B0F19';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(cx, cy, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#059669';
      ctx.beginPath();
      ctx.arc(cx - 6, cy - 5, 8, 0, Math.PI * 2);
      ctx.arc(cx + 7, cy - 3, 8, 0, Math.PI * 2);
      ctx.arc(cx, cy + 6, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#34D399';
      ctx.beginPath();
      ctx.arc(cx - 2, cy - 2, 5, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'console':
      ctx.fillStyle = '#1E293B';
      ctx.strokeStyle = '#0B0F19';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(prop.x, prop.y, prop.width, prop.height, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#F59E0B';
      ctx.fillRect(prop.x + 8, prop.y + prop.height * 0.16, prop.width - 16, prop.height * 0.22);
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(prop.x + 8, prop.y + prop.height * 0.46, prop.width - 16, prop.height * 0.38);
      ctx.fillStyle = '#22D3EE';
      ctx.fillRect(prop.x + 12, prop.y + prop.height * 0.53, prop.width - 24, prop.height * 0.09);
      break;
    case 'desk':
    case 'table':
      ctx.fillStyle = '#243044';
      ctx.strokeStyle = '#0B0F19';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(prop.x, prop.y, prop.width, prop.height, 9);
      ctx.fill();
      ctx.stroke();
      // Tabletop inner surface sheen
      ctx.fillStyle = 'rgba(148, 163, 184, 0.12)';
      ctx.beginPath();
      ctx.roundRect(prop.x + 7, prop.y + 7, prop.width - 14, prop.height - 14, 5);
      ctx.fill();
      // Subtle laptop/tablet prop on desks
      if (prop.kind === 'desk') {
        ctx.fillStyle = '#0F172A';
        ctx.fillRect(prop.x + 18, prop.y + 12, 26, 18);
        ctx.fillStyle = 'rgba(56, 189, 248, 0.55)';
        ctx.fillRect(prop.x + 21, prop.y + 15, 20, 11);
      }
      break;
    default: {
      const unhandled: never = prop.kind;
      throw new Error(`No art for prop kind "${String(unhandled)}"`);
    }
  }
}
