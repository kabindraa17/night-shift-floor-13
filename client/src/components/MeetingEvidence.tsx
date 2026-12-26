import type { EvidenceItemView, PresentedEvidenceView } from '@ns13/shared';
import { Fingerprint, Presentation } from 'lucide-react';
import { EVIDENCE_META } from './evidenceMeta';

interface MeetingEvidenceProps {
  presented: PresentedEvidenceView[];
  carried: EvidenceItemView[];
  canPresent: boolean;
  onPresent: (id: string) => void;
}

export function MeetingEvidence({ presented, carried, canPresent, onPresent }: MeetingEvidenceProps) {
  const mine = canPresent ? carried : [];
  if (presented.length === 0 && mine.length === 0) return null;

  return (
    <section aria-label="Evidence" className="rounded-xl border border-amber-400/40 bg-night-bg/85 p-2.5 font-mono">
      <h3 className="mb-2 flex items-center gap-1.5 text-[11px] font-black tracking-wider text-amber-200 uppercase">
        <Fingerprint className="h-3.5 w-3.5" />
        Evidence
        <span className="font-bold tracking-normal text-slate-400 normal-case">It may be forged</span>
      </h3>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {presented.map(item => {
          const { Icon } = EVIDENCE_META[item.kind];
          return (
            <article key={item.id} className="rounded-lg border border-amber-400/40 bg-amber-500/10 p-2">
              <div className="flex items-center gap-1.5 text-[11.5px] font-bold text-amber-100">
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{item.title}</span>
              </div>
              <p className="mt-1 text-[11px] leading-snug text-slate-100">{item.detail}</p>
              <p className="mt-1 text-[10px] text-slate-400">Shown by {item.presenterName}</p>
            </article>
          );
        })}
        {mine.map(item => {
          const { Icon } = EVIDENCE_META[item.kind];
          return (
            <article key={item.id} className="rounded-lg border border-dashed border-slate-600 bg-slate-900/70 p-2">
              <div className="flex items-center gap-1.5 text-[11.5px] font-bold text-slate-100">
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span className="min-w-0 flex-1 truncate">{item.title}</span>
                {item.forgedByMe && <span className="text-[9.5px] font-black text-rose-300">FORGED</span>}
              </div>
              <p className="mt-1 text-[11px] leading-snug text-slate-300">{item.detail}</p>
              <button
                type="button"
                onClick={() => onPresent(item.id)}
                className="mt-1.5 inline-flex min-h-9 w-full touch-manipulation items-center justify-center gap-1.5 rounded-lg border border-amber-400/60 bg-amber-500/20 text-[11px] font-black text-amber-100 uppercase transition hover:bg-amber-500/35"
              >
                <Presentation className="h-3.5 w-3.5" />
                Present
              </button>
            </article>
          );
        })}
      </div>
    </section>
  );
}
