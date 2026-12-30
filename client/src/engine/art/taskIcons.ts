import type { TaskType } from '@ns13/shared';

type Ctx = CanvasRenderingContext2D;

/** The small picture on a task console, about 20 by 14 px around the middle. */
export function drawTaskIcon(ctx: Ctx, task: TaskType, highlighted: boolean): void {
  switch (task) {
    case 'sign_night_log':
      // An open book with a pen across it
      ctx.fillStyle = '#F1EBDC';
      ctx.fillRect(-10, -8, 9.4, 13);
      ctx.fillRect(0.6, -8, 9.4, 13);
      ctx.fillStyle = '#64748B';
      for (let i = 0; i < 3; i++) {
        ctx.fillRect(-8.5, -5.5 + i * 3.5, 6.5, 1.2);
        ctx.fillRect(2.2, -5.5 + i * 3.5, 6.5, 1.2);
      }
      ctx.strokeStyle = '#9F1239';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(2, 5);
      ctx.lineTo(10, -9);
      ctx.stroke();
      return;
    case 'trip_switches':
      // Three levers, one of them tripped
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(-10, -9, 20, 16);
      for (let i = 0; i < 3; i++) {
        const on = i !== 1;
        ctx.fillStyle = '#475569';
        ctx.fillRect(-8 + i * 6, -7, 4, 12);
        ctx.fillStyle = on ? '#34D399' : '#F8FAFC';
        ctx.fillRect(-8 + i * 6, on ? -7 : 0, 4, 5);
      }
      return;
    case 'quiet_pipes':
      // A valve wheel on a copper pipe
      ctx.fillStyle = '#B87A54';
      ctx.fillRect(-12, -4, 24, 6);
      ctx.strokeStyle = '#EF4444';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, -1, 6.5, 0, Math.PI * 2);
      ctx.moveTo(-6, -1);
      ctx.lineTo(6, -1);
      ctx.moveTo(0, -7);
      ctx.lineTo(0, 5);
      ctx.stroke();
      return;
    case 'develop_photo':
      // A print in its tray under a red lamp
      ctx.fillStyle = '#3F0A0E';
      ctx.fillRect(-11, -9, 22, 16);
      ctx.fillStyle = '#FFF7ED';
      ctx.fillRect(-7, -3, 14, 9);
      ctx.fillStyle = '#292524';
      ctx.fillRect(-5, -1.5, 10, 5);
      ctx.fillStyle = '#FF4B3A';
      ctx.beginPath();
      ctx.arc(0, -8, 3, 0, Math.PI * 2);
      ctx.fill();
      return;
    case 'fuse_align':
    case 'server_ping':
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(-10, -8, 20, 14);
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = i === 1 ? '#F59E0B' : '#10B981';
        ctx.fillRect(-7 + i * 5.5, -5, 3.5, 8);
      }
      return;
    default:
      ctx.fillStyle = highlighted ? '#FEF08A' : '#38BDF8';
      ctx.fillRect(-9, -7, 18, 9);
      ctx.fillStyle = '#475569';
      ctx.fillRect(-7, 4, 14, 3);
  }
}
