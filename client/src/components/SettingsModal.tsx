import { RotateCcw, Settings as SettingsIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  ACTION_LABELS,
  keyLabel,
  rebind,
  swapBindings,
  type BindableAction
} from '../settings/bindings';
import {
  UI_SCALE_MAX,
  UI_SCALE_MIN,
  resetBindings,
  updateSettings,
  useSettings,
  type MotionPreference
} from '../settings/settings';
import { Modal } from './Modal';
import { VolumeControl } from './VolumeControl';

const MOTION_OPTIONS: ReadonlyArray<{ value: MotionPreference; label: string }> = [
  { value: 'system', label: 'Match device' },
  { value: 'reduced', label: 'Reduced' },
  { value: 'full', label: 'Full' }
];

const nameOf = (action: BindableAction) => ACTION_LABELS.find(a => a.action === action)?.label ?? action;

const ROW = 'flex flex-wrap items-center justify-between gap-2 rounded-xl border border-night-border bg-night-bg/70 px-3 py-2.5';

export function SettingsModal({ onClose }: { onClose: () => void }) {
  const settings = useSettings();
  const [listening, setListening] = useState<BindableAction | null>(null);
  const [conflict, setConflict] = useState<{ action: BindableAction; other: BindableAction } | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!listening) return;
    // Capture phase, so the pressed key never reaches the game or the dialog's own Escape handler
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.code === 'Escape') {
        setListening(null);
        return;
      }
      const res = rebind(settings.bindings, listening, e.code);
      if (res.kind === 'reserved') {
        setMessage('That key is reserved. Try another one.');
        return;
      }
      setMessage(null);
      setListening(null);
      if (res.kind === 'conflict') setConflict({ action: listening, other: res.with });
      else updateSettings({ bindings: res.bindings });
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [listening, settings.bindings]);

  return (
    <Modal title="Settings" subtitle="Saved in this browser" Icon={SettingsIcon} onClose={onClose}>
      <div className="space-y-2 text-xs text-slate-200">
        <div className={ROW}>
          <span className="font-semibold">Volume</span>
          <VolumeControl />
        </div>

        <div className={ROW}>
          <div>
            <p className="font-semibold">Motion</p>
            <p className="text-[11px] text-slate-400">Reduced turns off shake, flashes and cutscene animation.</p>
          </div>
          <div className="flex gap-1">
            {MOTION_OPTIONS.map(o => (
              <button
                key={o.value}
                type="button"
                aria-pressed={settings.motion === o.value}
                onClick={() => updateSettings({ motion: o.value })}
                className={`rounded-lg border px-2.5 py-1 font-mono text-[11px] font-bold transition ${
                  settings.motion === o.value
                    ? 'border-cyan-400 bg-cyan-500/20 text-cyan-100'
                    : 'border-night-border bg-night-panel-2 text-slate-300 hover:border-slate-500'
                }`}
              >
                {o.label}
              </button>
            ))}
          </div>
        </div>

        <label className={ROW}>
          <span className="font-semibold">Interface size ({Math.round(settings.uiScale * 100)}%)</span>
          <input
            type="range"
            min={UI_SCALE_MIN}
            max={UI_SCALE_MAX}
            step={0.05}
            value={settings.uiScale}
            onChange={e => updateSettings({ uiScale: Number(e.target.value) })}
            className="w-40 accent-cyan-400"
          />
        </label>

        <label className={ROW}>
          <span>
            <span className="block font-semibold">Show color names</span>
            <span className="text-[11px] text-slate-400">Adds each bot&apos;s color to its name, so you never need to tell colors apart.</span>
          </span>
          <input
            type="checkbox"
            checked={settings.colorNames}
            onChange={e => updateSettings({ colorNames: e.target.checked })}
            className="h-4 w-4 accent-cyan-400"
          />
        </label>
      </div>

      <div className="mt-5 flex items-center justify-between">
        <h3 className="font-mono text-xs font-black tracking-wider text-cyan-300 uppercase">Keys</h3>
        <button
          type="button"
          onClick={() => {
            setListening(null);
            setConflict(null);
            resetBindings();
          }}
          className="inline-flex items-center gap-1 rounded-lg border border-night-border bg-night-bg px-2 py-1 font-mono text-[11px] font-bold text-slate-300 transition hover:border-cyan-400"
        >
          <RotateCcw className="h-3 w-3" />
          Reset keys
        </button>
      </div>

      {conflict && (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-400/50 bg-amber-500/15 px-3 py-2 text-xs text-amber-100">
          <span>
            {keyLabel(settings.bindings[conflict.other])} is already used for “{nameOf(conflict.other)}”.
          </span>
          <span className="flex gap-1.5">
            <button
              type="button"
              onClick={() => {
                updateSettings({ bindings: swapBindings(settings.bindings, conflict.action, conflict.other) });
                setConflict(null);
              }}
              className="rounded-lg border border-amber-300/60 bg-amber-500/25 px-2.5 py-1 font-mono text-[11px] font-bold"
            >
              Swap keys
            </button>
            <button
              type="button"
              onClick={() => setConflict(null)}
              className="rounded-lg border border-night-border bg-night-bg px-2.5 py-1 font-mono text-[11px] font-bold text-slate-300"
            >
              Keep as is
            </button>
          </span>
        </div>
      )}
      {message && <p className="mt-2 text-xs font-semibold text-rose-300">{message}</p>}

      <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
        {ACTION_LABELS.map(({ action, label }) => (
          <div
            key={action}
            className="flex items-center justify-between gap-2 rounded-lg border border-night-border/70 bg-night-bg/70 px-3 py-1.5"
          >
            <span className="text-xs text-slate-300">{label}</span>
            <button
              type="button"
              onClick={e => {
                e.currentTarget.blur();
                setConflict(null);
                setMessage(null);
                setListening(action);
              }}
              className={`min-w-14 rounded-md border px-2 py-1 font-mono text-[11px] font-black transition ${
                listening === action
                  ? 'border-amber-300 bg-amber-500/25 text-amber-100'
                  : 'border-cyan-500/40 bg-cyan-500/10 text-cyan-200 hover:bg-cyan-500/20'
              }`}
            >
              {listening === action ? 'Press a key' : keyLabel(settings.bindings[action])}
            </button>
          </div>
        ))}
      </div>
      <p className="mt-2 text-[11px] text-slate-400">
        Arrow keys always move. 1–8 pick cameras, vents and emotes. Esc closes things.
      </p>
    </Modal>
  );
}
