import type { IntelEntry } from '@ns13/shared';
import { Terminal } from 'lucide-react';

interface IntelFeedProps {
  intel: IntelEntry[];
  touch: boolean;
}

export function IntelFeed({ intel, touch }: IntelFeedProps) {
  if (intel.length === 0) return null;

  return (
    <div
      className={`pointer-events-none absolute left-3 z-20 w-72 rounded-xl border border-night-border bg-[#0B0F19]/88 p-2.5 shadow-xl backdrop-blur-sm ${
        touch
          ? 'bottom-[17.75rem] [&_li:nth-child(n+2)]:hidden [@media(max-height:500px)]:top-14 [@media(max-height:500px)]:bottom-auto! [@media(max-height:500px)]:left-[17.5rem]! [@media(max-height:500px)]:w-60!'
          : 'bottom-11'
      }`}
    >
      <div className="mb-1.5 flex items-center gap-1.5 font-mono text-[10px] font-extrabold uppercase tracking-wider text-cyan-300">
        <Terminal className="h-3 w-3" />
        Role Intel
      </div>
      <ul className="space-y-1">
        {intel.slice(0, 4).map(entry => (
          <li
            key={entry.id}
            className={`rounded-md px-2 py-1 font-mono text-[10.5px] leading-snug ${
              entry.tone === 'bad'
                ? 'bg-rose-500/15 text-rose-200'
                : entry.tone === 'good'
                  ? 'bg-emerald-500/15 text-emerald-200'
                  : 'bg-slate-800/80 text-slate-200'
            }`}
          >
            {entry.text}
          </li>
        ))}
      </ul>
    </div>
  );
}
