import { useEffect, useState } from 'react';
import type { EvidenceKind, PlayerPublicState } from '@ns13/shared';
import { X } from 'lucide-react';
import { BotAvatar } from './BotAvatar';
import { EVIDENCE_KINDS, EVIDENCE_META } from './evidenceMeta';

interface EvidenceForgePickerProps {
  players: PlayerPublicState[];
  localPlayerId: string;
  allyIds: string[];
  onForge: (evidence: EvidenceKind, targetId: string) => void;
  onClose: () => void;
}

export function EvidenceForgePicker({ players, localPlayerId, allyIds, onForge, onClose }: EvidenceForgePickerProps) {
  const [kind, setKind] = useState<EvidenceKind>('badge_log');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-30 flex items-center justify-center bg-[#09040C]/80 p-3 backdrop-blur-sm"
    >
      <div
        role="dialog"
        aria-label="Forge evidence"
        onClick={e => e.stopPropagation()}
        className="flex max-h-full w-full max-w-lg flex-col overflow-hidden rounded-2xl border-2 border-rose-500/60 bg-[#140B14]/95 p-3 font-mono shadow-2xl"
      >
        <div className="mb-2 flex items-center justify-between gap-2">
          <h3 className="text-sm font-black tracking-wider text-rose-300 uppercase">Forge evidence</h3>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="rounded-xl border border-rose-500/40 bg-rose-950/60 p-2 text-rose-200 hover:bg-rose-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          {EVIDENCE_KINDS.map(k => {
            const { Icon, label } = EVIDENCE_META[k];
            return (
              <button
                key={k}
                type="button"
                aria-pressed={k === kind}
                onClick={() => setKind(k)}
                className={`flex min-h-12 touch-manipulation flex-col items-center justify-center gap-1 rounded-lg border px-1 py-1.5 text-[10.5px] font-bold transition ${
                  k === kind
                    ? 'border-amber-300 bg-amber-500/25 text-amber-100'
                    : 'border-night-border bg-night-bg text-slate-300 hover:border-slate-500'
                }`}
              >
                <Icon className="h-4 w-4" />
                {label}
              </button>
            );
          })}
        </div>
        <p className="my-2 text-[11px] text-slate-400">{EVIDENCE_META[kind].forgeHint}. Pick who to frame:</p>

        <div className="grid min-h-0 grid-cols-2 gap-1.5 overflow-y-auto sm:grid-cols-3">
          {players
            .filter(p => p.alive && p.id !== localPlayerId)
            .map(p => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  onForge(kind, p.id);
                  onClose();
                }}
                className="flex min-h-12 touch-manipulation items-center gap-2 rounded-lg border border-night-border bg-night-bg/85 px-2 py-1 text-left text-xs font-bold text-slate-100 transition hover:border-rose-400 active:scale-95"
              >
                <BotAvatar botId={p.botId} size={30} />
                <span className="min-w-0">
                  <span className="block truncate">{p.name}</span>
                  {allyIds.includes(p.id) && <span className="block text-[10px] text-rose-300">Ally</span>}
                </span>
              </button>
            ))}
        </div>
      </div>
    </div>
  );
}
