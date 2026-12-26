import { useEffect } from 'react';
import type { MeetingSeat, MeetingView, PunishmentKind } from '@ns13/shared';
import { X } from 'lucide-react';
import { BotAvatar } from './BotAvatar';
import { PUNISHMENTS } from './punishmentMeta';

interface PunishmentPickerProps {
  view: MeetingView;
  target: MeetingSeat | null;
  onChoose: (targetId: string, punishment: PunishmentKind) => void;
  onCancel: () => void;
}

/** Second step of a vote: how the chosen player should be punished. */
export function PunishmentPicker({ view, target, onChoose, onCancel }: PunishmentPickerProps) {
  const open = target !== null;
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onCancel]);

  if (!target) {
    const mine = PUNISHMENTS.find(p => p.kind === view.myPunishment);
    const voted = view.seats.find(s => s.playerId === view.myVote);
    if (!mine || !voted || !view.altPunishments) return null;
    return (
      <p className="flex items-center gap-1.5 font-mono text-xs text-slate-300">
        <mine.Icon className="h-3.5 w-3.5" />
        Your vote: {mine.label.toLowerCase()} {voted.name}
      </p>
    );
  }

  return (
    <section
      aria-label={`How to punish ${target.name}`}
      className="sticky bottom-0 z-10 rounded-xl border border-rose-400/60 bg-[#0B0F19] p-3 font-mono shadow-2xl"
    >
      <div className="mb-2 flex items-center gap-2">
        <BotAvatar botId={target.botId} size={28} />
        <h3 className="min-w-0 flex-1 truncate text-xs font-black text-white">What should happen to {target.name}?</h3>
        <button
          type="button"
          aria-label="Cancel"
          onClick={onCancel}
          className="flex h-9 w-9 touch-manipulation items-center justify-center rounded-lg border border-slate-600 text-slate-300 transition hover:bg-slate-700"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        {PUNISHMENTS.map(({ kind, label, hint, Icon, tone }) => (
          <button
            key={kind}
            type="button"
            onClick={() => onChoose(target.playerId, kind)}
            className={`flex min-h-11 touch-manipulation flex-col items-start rounded-lg border px-3 py-2 text-left transition ${tone}`}
          >
            <span className="flex items-center gap-1.5 text-xs font-black uppercase">
              <Icon className="h-3.5 w-3.5" />
              {label}
            </span>
            <span className="mt-0.5 text-[10.5px] leading-snug opacity-80">{hint}</span>
          </button>
        ))}
      </div>
    </section>
  );
}
