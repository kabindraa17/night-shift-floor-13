import type { CallLogEntry } from '@ns13/shared';
import { Phone, PhoneCall, PhoneMissed } from 'lucide-react';

/** The elevator's phone panel: what the phones did since the last stop. It never says who picked up. */
export function CallLog({ entries }: { entries: readonly CallLogEntry[] }) {
  return (
    <section aria-label="Call log" className="ns13-steel shrink-0 rounded-lg border-2 border-black p-2 [@media(max-height:500px)]:p-1">
      <h3 className="flex items-center gap-1.5 text-[11px] font-bold text-slate-200">
        <Phone className="h-3.5 w-3.5 text-rose-300" />
        Calls since the last stop
      </h3>
      <div className="mt-1 max-h-36 overflow-y-auto rounded border border-black bg-[#12060a] px-2 py-1.5 text-xs shadow-[inset_0_0_14px_#000] max-lg:max-h-16 [@media(max-height:500px)]:max-h-14">
        {entries.length === 0 ? (
          <p className="text-slate-300">No phone rang.</p>
        ) : (
          <ul className="space-y-1 text-slate-100">
            {entries.map((c, i) => (
              <li key={i} className="flex items-start gap-1.5 leading-4">
                {c.answered ? (
                  <PhoneCall className="mt-px h-3.5 w-3.5 shrink-0 text-rose-300" />
                ) : (
                  <PhoneMissed className="mt-px h-3.5 w-3.5 shrink-0 text-slate-400" />
                )}
                <span className="shrink-0 font-mono text-slate-300">{c.clockLabel}</span>
                <span className="min-w-0 flex-1">
                  {c.roomName}: <b className={c.answered ? 'text-rose-200' : 'text-slate-300'}>{c.answered ? 'answered' : 'no answer'}</b>
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
