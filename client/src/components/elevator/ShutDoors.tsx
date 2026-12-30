import type { CSSProperties, ReactNode } from 'react';
import './elevator.css';

interface ShutDoorsProps {
  /** Light from inside shows around the edges. */
  lit?: boolean;
  /** Run shut now, instead of having been shut all along. */
  closing?: boolean;
  /** How far each door stays open, in percent of its width. */
  gapPct?: number;
  /** What shows between the doors. */
  children?: ReactNode;
}

/** The elevator doors, seen from the hallway. Fills its parent. */
export function ShutDoors({ lit = false, closing = false, gapPct = 0, children }: ShutDoorsProps) {
  const glow = lit ? 'bg-amber-200 shadow-[0_0_22px_6px_rgba(253,230,138,0.55)]' : 'bg-black';
  const door = 'ns13-steel absolute inset-y-0 w-1/2 border-black';
  const still = (side: -1 | 1) => (closing ? undefined : { transform: `translateX(${side * gapPct}%)` });
  return (
    <div className="absolute inset-0 flex justify-center bg-gradient-to-b from-[#171b24] to-[#0a0c11]">
      <div className="absolute inset-x-0 bottom-0 h-[14%] border-t border-white/10 bg-[#1a1d25]" />
      <div className="absolute top-7 bottom-[14%] w-[min(78%,30rem)] border-x-8 border-t-8 border-[#0a0c10]">
        <span aria-hidden="true" className="absolute -top-8 left-1/2 z-10 -translate-x-1/2 rounded border border-black bg-[#160506] px-1.5 font-mono text-sm font-black text-rose-400">
          13
        </span>
        <div className="absolute inset-0 overflow-hidden bg-[#2b2a26]" style={{ '--ns13-gap': `${gapPct}%` } as CSSProperties}>
          {children}
          <div className={`${door} left-0 border-r ${closing ? 'ns13-shut-left' : ''}`} style={still(-1)} />
          <div className={`${door} right-0 border-l ${closing ? 'ns13-shut-right' : ''}`} style={still(1)} />
          {gapPct === 0 && !closing && <div className={`${lit ? 'ns13-tube' : ''} absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2 ${glow}`} />}
        </div>
        {lit && <div className="ns13-tube absolute inset-x-0 bottom-0 h-1 bg-amber-100/80 shadow-[0_0_26px_10px_rgba(253,230,138,0.4)]" />}
      </div>
    </div>
  );
}
