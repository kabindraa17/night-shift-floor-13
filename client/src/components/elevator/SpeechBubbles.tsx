import type { CSSProperties } from 'react';
import type { PlacedBubble } from './bubbles';

interface SpeechBubblesProps {
  bubbles: PlacedBubble[];
  /** Tails go under the name tags and text goes over them, so a tail never crosses out a name. */
  layer: 'tails' | 'text';
}

const TAIL_HALF = 7;

/** Speech in the scene. Hidden from screen readers, which get the same words from the chat log. */
export function SpeechBubbles({ bubbles, layer }: SpeechBubblesProps) {
  if (layer === 'tails') {
    return (
      <svg className="absolute inset-0 h-full w-full">
        {bubbles.map(b => {
          const from = Math.max(b.x + 14, Math.min(b.x + b.w - 14, b.toX));
          const y = b.y + b.h - 2;
          return (
            <polygon
              key={b.line.message.id}
              points={`${from - TAIL_HALF},${y} ${from + TAIL_HALF},${y} ${b.toX},${b.toY}`}
              fill="#f1f5f9"
              stroke="#0f172a"
              strokeOpacity="0.6"
            />
          );
        })}
      </svg>
    );
  }
  return (
    <>
      {bubbles.map(b => (
        <div
          key={b.line.message.id}
          className="ns13-speak absolute flex items-end"
          style={{ left: b.x, top: b.y, width: b.w, height: b.h }}
        >
          <p className="w-full rounded-xl bg-slate-100 px-2.5 py-1.5 text-center text-[12px] leading-4 font-semibold [overflow-wrap:anywhere] text-slate-950 shadow-[0_3px_12px_rgba(0,0,0,0.6)]">
            <span className="line-clamp-(--ns13-lines)" style={{ '--ns13-lines': b.maxLines } as CSSProperties}>
              {b.line.message.text}
            </span>
          </p>
        </div>
      ))}
    </>
  );
}
