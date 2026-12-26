import { NIGHT_CONSTANTS, type PlayerPrivateState } from '@ns13/shared';
import { Flashlight, FlashlightOff, Footprints, PhoneCall } from 'lucide-react';
import type { GameActions } from '../net/gameActions';
import { keyLabel } from '../settings/bindings';
import { useSettings } from '../settings/settings';

interface StealthControlsProps {
  privateState: PlayerPrivateState | null;
  lightOff: boolean;
  /** Sneaking switched on with the touch button. Keyboard players hold a key instead. */
  sneakLocked: boolean;
  touch: boolean;
  disabled: boolean;
  onToggleLight: () => void;
  onToggleSneak: () => void;
  actions: GameActions;
}

const BASE =
  'inline-flex min-h-10 touch-manipulation items-center gap-1.5 rounded-xl border-2 px-2.5 py-2 font-mono text-[11px] font-black shadow-2xl transition disabled:opacity-45';
const IDLE = 'border-slate-700 bg-[#0B101D]/92 text-slate-200 hover:border-cyan-400';

/** Ways to stay unnoticed by the Night Manager, and the killers' way to call it over. */
export function StealthControls({
  privateState,
  lightOff,
  sneakLocked,
  touch,
  disabled,
  onToggleLight,
  onToggleSneak,
  actions
}: StealthControlsProps) {
  const { bindings } = useSettings();
  if (!privateState?.alive) return null;
  const lureSec = privateState.night.lureCooldownSec;
  const sneaking = privateState.night.sneaking;
  const LightIcon = lightOff ? FlashlightOff : Flashlight;

  return (
    <div className={`absolute z-20 flex gap-1.5 ${touch ? 'bottom-48 left-16 [@media(max-height:500px)]:bottom-12! [@media(max-height:500px)]:left-[12.5rem]!' : 'bottom-[5.75rem] left-3 sm:left-[19rem]'}`}>
      <button
        type="button"
        title="Flashlight on or off"
        aria-label="Flashlight"
        aria-pressed={!lightOff}
        onClick={e => {
          e.currentTarget.blur();
          onToggleLight();
        }}
        className={`${BASE} ${lightOff ? 'border-indigo-400/70 bg-indigo-950/90 text-indigo-100' : IDLE}`}
      >
        <LightIcon className={`h-4 w-4 ${lightOff ? 'text-indigo-300' : 'text-amber-300'}`} />
        {!touch && <span>{keyLabel(bindings.light)}</span>}
      </button>

      {touch ? (
        <button
          type="button"
          title="Sneak: half speed, no noise"
          aria-label="Sneak"
          aria-pressed={sneakLocked}
          onClick={onToggleSneak}
          className={`${BASE} ${sneakLocked ? 'border-emerald-400/70 bg-emerald-950/90 text-emerald-100' : IDLE}`}
        >
          <Footprints className="h-4 w-4 text-emerald-300" />
        </button>
      ) : (
        <span
          title="Hold to sneak: half speed, no noise"
          className={`${BASE} ${sneaking ? 'border-emerald-400/70 bg-emerald-950/90 text-emerald-100' : IDLE}`}
        >
          <Footprints className="h-4 w-4 text-emerald-300" />
          <span>{keyLabel(bindings.sneak)}</span>
        </span>
      )}

      {lureSec !== null && (
        <button
          type="button"
          title={`Lure: rings here after ${NIGHT_CONSTANTS.LURE_DELAY_SEC}s and draws the Night Manager`}
          aria-label="Plant a lure"
          disabled={disabled || lureSec > 0}
          onClick={e => {
            e.currentTarget.blur();
            actions.night({ kind: 'lure' });
          }}
          className={`${BASE} border-rose-500/70 bg-[#2B0C16]/92 text-rose-100 hover:bg-rose-950`}
        >
          <PhoneCall className="h-4 w-4 text-rose-300" />
          <span>{lureSec > 0 ? `${Math.ceil(lureSec)}s` : touch ? 'LURE' : keyLabel(bindings.lure)}</span>
        </button>
      )}
    </div>
  );
}
