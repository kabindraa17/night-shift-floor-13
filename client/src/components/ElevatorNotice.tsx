import { useEffect, useRef, useState } from 'react';
import type { DoorwayLine, FloorChangeView } from '@ns13/shared';
import { ArrowUpDown } from 'lucide-react';
import { sound } from '../audio/SoundEngine';

const BANNER_MS = 7000;
/** Long enough to open the map after the banner and look. */
const MARKS_MS = 30_000;

interface FloorNews {
  banner: FloorChangeView | null;
  marks: FloorChangeView | null;
}

/**
 * Rings the elevator bell and times the notice when the floor changes. Room state is resent often and
 * after a reconnect, so only a count that goes up while the player is watching counts as news.
 */
export function useFloorNews(change: FloorChangeView | null): FloorNews {
  const count = change?.count ?? 0;
  const seenRef = useRef(count);
  const [stage, setStage] = useState<'banner' | 'marks' | null>(null);

  useEffect(() => {
    const isNews = count > seenRef.current;
    seenRef.current = count;
    if (!isNews) {
      setStage(null);
      return;
    }
    sound.play('elevator_ding');
    setStage('banner');
    const toMarks = window.setTimeout(() => setStage('marks'), BANNER_MS);
    const toEnd = window.setTimeout(() => setStage(null), MARKS_MS);
    return () => {
      window.clearTimeout(toMarks);
      window.clearTimeout(toEnd);
    };
  }, [count]);

  return { banner: stage === 'banner' ? change : null, marks: stage ? change : null };
}

function listNames(names: readonly string[]): string {
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : (names[0] ?? '');
}

export function ElevatorNotice({ change }: { change: FloorChangeView | null }) {
  if (!change) return null;
  return (
    <div
      role="status"
      className="pointer-events-none fixed top-28 left-1/2 z-30 flex w-max max-w-[90vw] -translate-x-1/2 items-center gap-2.5 rounded-xl border-2 border-amber-400/60 bg-[#0B101D]/95 px-4 py-2 font-mono text-xs text-slate-200 shadow-2xl"
    >
      <ArrowUpDown className="h-4 w-4 shrink-0 text-amber-300" />
      <span>
        <b className="text-amber-200">The elevator arrived.</b> Doors moved near {listNames(change.roomNames)}.
      </span>
    </div>
  );
}

const middle = (d: DoorwayLine) => ({ x: (d.x1 + d.x2) / 2, y: (d.y1 + d.y2) / 2 });

/** Minimap overlay: a green ring on each new doorway and a red cross on each walled-off one. */
export function FloorChangeMarks({ change }: { change: FloorChangeView }) {
  return (
    <g strokeWidth={14} strokeLinecap="round" fill="none">
      {change.opened.map(d => {
        const m = middle(d);
        return (
          <circle key={`o${m.x},${m.y}`} cx={m.x} cy={m.y} r={52} stroke="#4ADE80" className="animate-pulse" />
        );
      })}
      {change.closed.map(d => {
        const m = middle(d);
        return (
          <g key={`c${m.x},${m.y}`} stroke="#FB7185" className="animate-pulse">
            <line x1={m.x - 30} y1={m.y - 30} x2={m.x + 30} y2={m.y + 30} />
            <line x1={m.x - 30} y1={m.y + 30} x2={m.x + 30} y2={m.y - 30} />
          </g>
        );
      })}
    </g>
  );
}
