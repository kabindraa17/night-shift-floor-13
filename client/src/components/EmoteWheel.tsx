import { SmilePlus } from 'lucide-react';
import { EMOTES, type EmoteId } from '@ns13/shared';

interface EmoteWheelProps {
  open: boolean;
  keyCap: string;
  /** Moves the button clear of the on-screen joystick. */
  aboveJoystick: boolean;
  /** Moves the button to the right of the task list. */
  clearOfTaskList: boolean;
  onToggle: () => void;
  onHover: (id: EmoteId | null) => void;
  onPick: (id: EmoteId) => void;
}

const RADIUS = 104;

export function EmoteWheel({ open, keyCap, aboveJoystick, clearOfTaskList, onToggle, onHover, onPick }: EmoteWheelProps) {
  return (
    <>
      <button
        type="button"
        onClick={e => {
          e.currentTarget.blur();
          onToggle();
        }}
        title="Emotes"
        aria-expanded={open}
        className={`absolute z-20 inline-flex items-center gap-1.5 rounded-xl border-2 border-slate-700 bg-[#0B101D]/92 px-2.5 py-2 font-mono text-[11px] font-black text-slate-200 shadow-2xl transition hover:border-cyan-400 ${
          aboveJoystick
            ? 'bottom-48 left-3 [@media(max-height:500px)]:bottom-12! [@media(max-height:500px)]:left-36!'
            : clearOfTaskList
              ? 'bottom-11 left-3 sm:left-[19rem]'
              : 'bottom-11 left-3'
        }`}
      >
        <SmilePlus className="h-4 w-4 text-amber-300" />
        {!aboveJoystick && <span>{keyCap}</span>}
      </button>

      {open && (
        <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center">
          <div className="relative h-0 w-0">
            {EMOTES.map((emote, i) => {
              const angle = (i / EMOTES.length) * Math.PI * 2 - Math.PI / 2;
              return (
                <button
                  key={emote.id}
                  type="button"
                  onPointerEnter={() => onHover(emote.id)}
                  onPointerLeave={() => onHover(null)}
                  onClick={() => onPick(emote.id)}
                  aria-label={emote.label}
                  className="pointer-events-auto absolute flex h-16 w-16 -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center rounded-full border-2 border-slate-600 bg-[#0B101D]/95 shadow-2xl transition hover:scale-110 hover:border-amber-300 hover:bg-amber-500/20"
                  style={{ left: Math.cos(angle) * RADIUS, top: Math.sin(angle) * RADIUS }}
                >
                  <span className="text-2xl leading-none">{emote.glyph}</span>
                  <span className="mt-0.5 font-mono text-[8.5px] font-bold whitespace-nowrap text-slate-300">
                    {i + 1} {emote.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </>
  );
}
