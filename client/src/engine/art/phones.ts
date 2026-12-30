import type { OfferView, PhoneView } from '@ns13/shared';
import { isReducedMotion } from '../../settings/settings';

type Ctx = CanvasRenderingContext2D;

const COLORS: Record<PhoneView['state'], { body: string; light: string }> = {
  idle: { body: '#7F1D1D', light: '#475569' },
  ringing: { body: '#DC2626', light: '#FDE047' },
  busy: { body: '#DC2626', light: '#22D3EE' }
};

function drawPhone(ctx: Ctx, phone: PhoneView, timeSec: number, calm: boolean): void {
  const { body, light } = COLORS[phone.state];
  const ringing = phone.state === 'ringing';
  ctx.save();
  ctx.translate(phone.x, phone.y);

  if (ringing) {
    const wave = calm ? 0.5 : (timeSec * 1.4) % 1;
    ctx.strokeStyle = light;
    ctx.lineWidth = 2.5;
    ctx.globalAlpha = 1 - wave;
    ctx.beginPath();
    ctx.arc(0, -6, 18 + wave * 26, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  // Side table
  ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.beginPath();
  ctx.ellipse(0, 13, 19, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#44403C';
  ctx.strokeStyle = '#0B0F19';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(-17, -3, 34, 16, 3);
  ctx.fill();
  ctx.stroke();

  if (ringing && !calm) ctx.rotate(Math.sin(timeSec * 46) * 0.05);
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.roundRect(-11, -10, 22, 13, 3);
  ctx.fill();
  ctx.stroke();
  // The handset is off the cradle during a call
  ctx.save();
  if (phone.state === 'busy') {
    ctx.translate(12, -6);
    ctx.rotate(1.1);
  } else {
    ctx.translate(0, -12);
  }
  ctx.beginPath();
  ctx.roundRect(-13, -3, 26, 6, 3);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  ctx.fillStyle = light;
  ctx.beginPath();
  ctx.arc(0, -3.5, 2.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** The elevator opens where the emergency bell stands in other modes. Drawn under the darkness mask, so a phone has to be lit to be seen. */
export function drawOffer(ctx: Ctx, offer: OfferView, timeSec: number): void {
  const calm = isReducedMotion();
  const { x, y, radius, boardingSec } = offer.elevator;
  if (boardingSec !== null || offer.elevator.lastStop) {
    ctx.save();
    ctx.strokeStyle = boardingSec !== null ? '#FBBF24' : 'rgba(251, 191, 36, 0.45)';
    ctx.fillStyle = 'rgba(251, 191, 36, 0.08)';
    ctx.lineWidth = 4;
    ctx.setLineDash([16, 10]);
    ctx.lineDashOffset = calm ? 0 : -timeSec * 20;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
  ctx.save();
  ctx.font = '800 17px ui-monospace, SFMono-Regular, monospace';
  ctx.textAlign = 'center';
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#0B0F19';
  ctx.fillStyle = '#FBBF24';
  ctx.strokeText('ELEVATOR', x, y - 82);
  ctx.fillText('ELEVATOR', x, y - 82);
  ctx.restore();
  for (const phone of offer.phones) drawPhone(ctx, phone, timeSec, calm);
}
