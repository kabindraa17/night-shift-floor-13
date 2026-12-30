import { useEffect, useRef } from 'react';
import type { ShiftBotId } from '@ns13/shared';
import { drawPortrait } from '../engine/art/people/portrait';

interface BotAvatarProps {
  botId: ShiftBotId;
  size?: number;
  dead?: boolean;
  className?: string;
}

/** Portrait of a character: face and shoulders when small, the whole person when there is room. */
export function BotAvatar({ botId, size = 44, dead = false, className = '' }: BotAvatarProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(size * dpr);
    canvas.height = Math.round(size * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);

    drawPortrait(ctx, botId, size, dead);
  }, [botId, size, dead]);

  return (
    <div
      className={`relative inline-flex shrink-0 items-center justify-center ${className}`}
      style={{ width: size, height: size }}
    >
      <canvas ref={canvasRef} style={{ width: size, height: size }} />
      {dead && (
        <span className="pointer-events-none absolute inset-0 flex items-center justify-center font-mono text-lg font-black text-rose-500 drop-shadow-[0_0_4px_rgba(0,0,0,0.9)]">
          ✕
        </span>
      )}
    </div>
  );
}
