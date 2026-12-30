import { SlidersHorizontal } from 'lucide-react';
import { OFFER_RULES, SHIFT_CLOCK_CONSTANTS, offerSettings, type BotDifficulty, type HostSettings, type ManagerAggression } from '@ns13/shared';
import { MapPicker } from './MapPicker';

interface ShiftSettingsProps {
  settings: HostSettings;
  isHost: boolean;
  effectivePlayers: number;
  onUpdateSettings: (patch: Partial<HostSettings>) => void;
}

type ToggleKey = {
  [K in keyof HostSettings]: HostSettings[K] extends boolean ? K : never;
}[keyof HostSettings];

const TOGGLES: ReadonlyArray<{ key: ToggleKey; label: string; hint?: string; wide?: boolean }> = [
  { key: 'autoFillBots', label: 'Auto-Fill to 6' },
  { key: 'visualTaskProof', label: 'Visual Proof', hint: 'Some finished tasks light up for everyone nearby' },
  { key: 'confirmEjects', label: 'Confirm Ejects', hint: 'Reveal the faction of an ejected player' },
  { key: 'anonymousVoting', label: 'Anon Votes' },
  { key: 'shiftClock', label: 'Shift Clock & The 13th Hour', wide: true },
  { key: 'ghostHaunts', label: 'Ghost Haunts', hint: 'Eliminated players can flicker lights, knock on doors and write on whiteboards' },
  { key: 'nightManager', label: 'Night Manager', hint: 'Something roams the floor and hunts by noise and light' },
  { key: 'rearrange', label: 'Moving Doors', hint: 'Some doorways change after each meeting' },
  { key: 'evidence', label: 'Evidence', hint: 'Collect clues and show them in meetings. Some may be forged' },
  { key: 'altPunishments', label: 'Suspend & Cuff', hint: 'Votes can suspend or handcuff instead of ejecting' },
  { key: 'secretGoals', label: 'Secret Goals', hint: 'Everyone gets a private side goal, so innocent players act strangely too' },
  { key: 'pairJobs', label: 'Two-Person Jobs', hint: 'One task each is quick with a helper and slow alone. Killers can help too' },
  { key: 'radio', label: 'Walkie-Talkies', hint: 'Short set messages during the shift. Killers can jam them or listen in' },
  { key: 'isPublic', label: 'Public Room', hint: 'Anyone can find and join this room from the title screen' }
];

/** Decided by the mode, or about something it does not have. */
const FIXED_IN_THE_OFFER: ReadonlySet<ToggleKey> = new Set([
  'confirmEjects', 'shiftClock', 'nightManager', 'evidence', 'altPunishments', 'secretGoals'
]);

export function ShiftSettings({ settings, isHost, effectivePlayers, onUpdateSettings }: ShiftSettingsProps) {
  const locked = !isHost;
  const theOffer = settings.gameMode === 'offer';
  // What the mode decides for itself is shown as it will be, and cannot be changed.
  const shown = theOffer ? offerSettings(settings) : settings;

  return (
    <section className="border-t border-night-border pt-3">
      <div className="flex items-center justify-between">
        <h2 className="inline-flex items-center gap-1.5 font-mono text-xs font-bold uppercase tracking-wider text-slate-300">
          <SlidersHorizontal className="h-3.5 w-3.5 text-cyan-400" />
          Shift Settings
        </h2>
        {!isHost && (
          <span className="font-mono text-[10px] text-slate-500">Host controls</span>
        )}
      </div>

      <div className="mt-2.5 space-y-2.5 text-xs">
        {/* Game Mode + Vision Style */}
        <div className="grid grid-cols-2 gap-2">
          <label className="block">
            <span className="text-[11px] text-slate-400">Game Mode</span>
            <select
              disabled={locked}
              value={settings.gameMode}
              onChange={e =>
                onUpdateSettings({ gameMode: e.target.value as HostSettings['gameMode'] })
              }
              className="mt-1 w-full rounded-lg border border-night-border bg-night-bg px-2 py-1.5 font-semibold text-white disabled:opacity-60"
            >
              <option value="power">Power Mode (3 Factions)</option>
              <option value="vanilla">Vanilla Mode</option>
              <option value="offer">The Offer</option>
              <option value="sandbox">Tester Sandbox (All Roles &amp; Tasks)</option>
            </select>
          </label>

          <label className="block">
            <span className="text-[11px] text-slate-400">Vision Style</span>
            <select
              disabled={locked}
              value={settings.visionStyle}
              onChange={e =>
                onUpdateSettings({ visionStyle: e.target.value as HostSettings['visionStyle'] })
              }
              className="mt-1 w-full rounded-lg border border-night-border bg-night-bg px-2 py-1.5 font-semibold text-white disabled:opacity-60"
            >
              <option value="hybrid_flashlight">Hybrid Flashlight</option>
              <option value="classic_360">Classic 360°</option>
            </select>
          </label>
        </div>

        {theOffer && (
          <p className="rounded-lg border border-rose-500/40 bg-rose-950/40 px-3 py-2 text-[11.5px] leading-snug text-rose-100">
            Phones ring during the night and the Night Manager offers whoever answers a reserved seat, for a favor. Be in
            the elevator at 6 AM. There are fewer seats than people, so someone gets voted off. No killer roles,
            takedowns, vents or body reports.
          </p>
        )}

        <label className="block">
          <span className="text-[11px] text-slate-400">Spawn Mode</span>
          <select
            disabled={locked}
            value={settings.spawnMode}
            onChange={e =>
              onUpdateSettings({ spawnMode: e.target.value as HostSettings['spawnMode'] })
            }
            className="mt-1 w-full rounded-lg border border-night-border bg-night-bg px-2 py-1.5 font-semibold text-white disabled:opacity-60"
          >
            <option value="hybrid">Hybrid (Hub R1 → Return After Meetings)</option>
            <option value="classic_hub">Classic Hub (Central Bell Ring)</option>
            <option value="scattered">Scattered (Random Safe Rooms)</option>
          </select>
          <p className="mt-1 text-[10.5px] text-slate-400">
            {settings.spawnMode === 'hybrid'
              ? 'Round 1 begins together at the hub; after meetings players return safely to their prior rooms (3s spawn shield).'
              : settings.spawnMode === 'scattered'
                ? 'All Shift-Bots scatter across safe rooms with anti-1v1 trap protection (3s spawn shield).'
                : 'Everyone starts together around the central bell ring every round (3s spawn shield).'}
          </p>
        </label>

        <label className="block">
          <span className="text-[11px] text-slate-400">Bot Skill</span>
          <select
            disabled={locked}
            value={settings.botDifficulty}
            onChange={e => onUpdateSettings({ botDifficulty: e.target.value as BotDifficulty })}
            className="mt-1 w-full rounded-lg border border-night-border bg-night-bg px-2 py-1.5 font-semibold text-white disabled:opacity-60"
          >
            <option value="trainee">Trainee: slow and forgetful</option>
            <option value="regular">Regular</option>
            <option value="veteran">Veteran: sharp and ruthless</option>
          </select>
        </label>

        {shown.nightManager && (
          <label className="block">
            <span className="text-[11px] text-slate-400">Night Manager</span>
            <select
              disabled={locked}
              value={settings.managerAggression}
              onChange={e => onUpdateSettings({ managerAggression: e.target.value as ManagerAggression })}
              className="mt-1 w-full rounded-lg border border-night-border bg-night-bg px-2 py-1.5 font-semibold text-white disabled:opacity-60"
            >
              <option value="calm">Calm: hears less, gives up soon</option>
              <option value="normal">Normal</option>
              <option value="relentless">Relentless: faster, sharper, back sooner</option>
            </select>
          </label>
        )}

        <MapPicker
          mapId={settings.mapId}
          effectivePlayers={effectivePlayers}
          disabled={locked}
          onPick={mapId => onUpdateSettings({ mapId })}
        />

        {/* Numeric Timers & Tasks */}
        <div className="grid grid-cols-2 gap-2">
          <label className={theOffer ? 'hidden' : 'block'}>
            <span className="text-[11px] text-slate-400">
              Takedown CD ({settings.takedownCooldownSec}s)
            </span>
            <input
              type="range"
              min={15}
              max={45}
              step={5}
              disabled={locked}
              value={settings.takedownCooldownSec}
              onChange={e => onUpdateSettings({ takedownCooldownSec: Number(e.target.value) })}
              className="mt-1 w-full accent-cyan-400"
            />
          </label>

          <label className="block">
            <span className="text-[11px] text-slate-400">
              Tasks / Staff ({settings.tasksPerEmployee})
            </span>
            <input
              type="range"
              min={4}
              max={9}
              step={1}
              disabled={locked}
              value={settings.tasksPerEmployee}
              onChange={e => onUpdateSettings({ tasksPerEmployee: Number(e.target.value) })}
              className="mt-1 w-full accent-cyan-400"
            />
          </label>

          <label className="block">
            <span className="text-[11px] text-slate-400">
              Discussion ({settings.discussionSec}s)
            </span>
            <input
              type="range"
              min={15}
              max={60}
              step={5}
              disabled={locked}
              value={settings.discussionSec}
              onChange={e => onUpdateSettings({ discussionSec: Number(e.target.value) })}
              className="mt-1 w-full accent-cyan-400"
            />
          </label>

          <label className="block">
            <span className="text-[11px] text-slate-400">
              Voting ({settings.votingSec}s)
            </span>
            <input
              type="range"
              min={30}
              max={120}
              step={15}
              disabled={locked}
              value={settings.votingSec}
              onChange={e => onUpdateSettings({ votingSec: Number(e.target.value) })}
              className="mt-1 w-full accent-cyan-400"
            />
          </label>

          {shown.shiftClock && (
            <label className="col-span-2 block">
              <span className="text-[11px] text-slate-400">
                Shift Clock: 1 hour = {shown.shiftHourSec}s of play
              </span>
              <input
                type="range"
                min={theOffer ? OFFER_RULES.MIN_HOUR_SEC : SHIFT_CLOCK_CONSTANTS.MIN_HOUR_SEC}
                max={SHIFT_CLOCK_CONSTANTS.MAX_HOUR_SEC}
                step={5}
                disabled={locked}
                value={shown.shiftHourSec}
                onChange={e => onUpdateSettings({ shiftHourSec: Number(e.target.value) })}
                className="mt-1 w-full accent-cyan-400"
              />
            </label>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2 pt-1">
          {TOGGLES.filter(t => !theOffer || !FIXED_IN_THE_OFFER.has(t.key)).map(t => (
            <label
              key={t.key}
              title={t.hint}
              className={`flex items-center gap-2 rounded-lg border border-night-border bg-night-bg/70 px-2.5 py-1.5 ${
                t.wide ? 'col-span-2' : ''
              }`}
            >
              <input
                type="checkbox"
                disabled={locked}
                checked={settings[t.key]}
                onChange={e => onUpdateSettings({ [t.key]: e.target.checked })}
                className="accent-cyan-400"
              />
              <span>{t.label}</span>
            </label>
          ))}
        </div>
      </div>
    </section>
  );
}
