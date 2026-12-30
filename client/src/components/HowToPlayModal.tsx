import { useEffect, useState } from 'react';
import {
  BookOpen,
  Camera,
  ClipboardCheck,
  Eye,
  Gamepad2,
  Map as MapIcon,
  Shield,
  Skull,
  Sparkles,
  Users,
  X
} from 'lucide-react';
import {
  CORE_TASK_TYPES,
  MAP_CATALOG,
  ROLE_SPECS,
  SHIFT_CLOCK_CONSTANTS,
  TASK_DEFS,
  getPlayableArena,
  type RoleId,
  type TaskTier
} from '@ns13/shared';
import { keyLabel, moveKeysLabel, type BindableAction, type KeyBindings } from '../settings/bindings';
import { useSettings } from '../settings/settings';
import { MapThumbnail } from './lobby/MapThumbnail';

interface HowToPlayModalProps {
  open: boolean;
  onClose: () => void;
}

type GuideTab = 'basics' | 'roles' | 'tasks' | 'maps';

const TIERS: ReadonlyArray<{ tier: TaskTier; title: string }> = [
  { tier: 'common', title: 'Common: everyone gets the same ones' },
  { tier: 'short', title: 'Short: one stop' },
  { tier: 'long', title: 'Long: several steps, or proof others can see' }
];

const ROLE_GROUPS: Array<{
  title: string;
  subtitle: string;
  accent: string;
  badge: string;
  roles: RoleId[];
}> = [
  {
    title: 'Protagonists (Night Crew)',
    subtitle: 'Win by reaching 100% on the Staff Task Bar OR ejecting all Antagonists & the Rogue Agent.',
    accent: 'border-emerald-500/40 bg-emerald-500/8 text-emerald-300',
    badge: 'bg-emerald-500/20 text-emerald-200',
    roles: ['employee', 'detective', 'medic', 'security_lead', 'night_guard']
  },
  {
    title: 'Antagonists (Saboteurs)',
    subtitle: 'Know fellow Antagonists. Win by reaching living parity or letting Server Meltdown hit 0s.',
    accent: 'border-rose-500/40 bg-rose-500/8 text-rose-300',
    badge: 'bg-rose-500/20 text-rose-200',
    roles: ['saboteur', 'mimic', 'cleaner']
  },
  {
    title: 'Third Party (Solo Neutrals)',
    subtitle: 'Unknown to both Employees AND Antagonists. Each pursues a unique solo victory condition.',
    accent: 'border-amber-500/40 bg-amber-500/8 text-amber-300',
    badge: 'bg-amber-500/20 text-amber-200',
    roles: ['scapegoat', 'whistleblower', 'rogue_agent']
  }
];

function controlsFor(b: KeyBindings): Array<{ key: string; desc: string }> {
  const k = (...actions: BindableAction[]) => actions.map(a => keyLabel(b[a])).join(' / ');
  return [
    { key: `${moveKeysLabel(b)} / Arrows`, desc: 'Move (also closes an open task)' },
    { key: 'Mouse', desc: 'Aim your flashlight in Hybrid Flashlight mode' },
    { key: k('interact'), desc: 'Start a task, hold to repair a sabotage, ring the bell or open the CCTV desk' },
    { key: k('report'), desc: 'Report a nearby body to call a meeting' },
    { key: k('takedown'), desc: 'Takedown (killers) or one stun shot (Night Guard)' },
    { key: k('primary', 'secondary'), desc: 'Role ability, and the Detective\u2019s audit' },
    { key: `${k('shaft')} / 1\u20133`, desc: 'Enter or leave a vent, and hop between linked vents (the move keys hop too)' },
    { key: k('sabotage'), desc: 'Open the sabotage map (Antagonists)' },
    { key: k('map'), desc: 'Open the floorplan' },
    { key: k('emote'), desc: 'Emote wheel: tap to open, or hold, point and release' },
    { key: k('sneak'), desc: 'Hold to sneak at half speed without a sound' },
    { key: k('light'), desc: 'Flashlight on or off. In the dark you see less and are harder to notice' },
    { key: k('lure'), desc: 'Killers: plant a phone that rings and draws the Night Manager' },
    { key: k('haunt'), desc: 'Ghosts: flicker the lights near the living' },
    { key: k('knock', 'write'), desc: 'Ghosts: knock on the nearest door, or write a word on a whiteboard' },
    { key: k('spectate'), desc: 'Ghosts: follow the next living player' }
  ];
}

export function HowToPlayModal({ open, onClose }: HowToPlayModalProps) {
  const [tab, setTab] = useState<GuideTab>('basics');
  const { bindings } = useSettings();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#04070F]/82 p-3 backdrop-blur-sm sm:p-5"
    >
      <div
        onClick={e => e.stopPropagation()}
        className="flex max-h-full w-full max-w-3xl flex-col overflow-hidden rounded-2xl border-2 border-slate-700 bg-[#0D1322] shadow-[0_24px_70px_rgba(0,0,0,0.9)]"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-night-border bg-night-panel px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-cyan-500/40 bg-cyan-500/15 text-cyan-300">
              <BookOpen className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-mono text-base font-black tracking-wider text-white">
                SHIFT HANDBOOK · FLOOR 13
              </h2>
              <p className="text-xs text-slate-400">
                Rules, controls, roles, tasks and maps
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-night-border bg-night-bg p-2 text-slate-300 transition hover:border-cyan-400 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap gap-2 border-b border-night-border bg-[#0B101D] px-5 py-2.5">
          {(
            [
              { id: 'basics', label: 'Basics & Controls', icon: Gamepad2 },
              { id: 'roles', label: `All ${Object.keys(ROLE_SPECS).length} Roles`, icon: Users },
              { id: 'tasks', label: 'Tasks', icon: ClipboardCheck },
              { id: 'maps', label: `${MAP_CATALOG.length} Maps & Tips`, icon: MapIcon }
            ] as const
          ).map(item => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 font-mono text-xs font-bold transition ${
                  active
                    ? 'border-cyan-400 bg-cyan-500/20 text-cyan-100'
                    : 'border-night-border bg-night-bg/60 text-slate-400 hover:border-slate-600 hover:text-slate-200'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>

        {/* Scrollable Content */}
        <div className="min-h-0 flex-1 overflow-y-auto p-5">
          {tab === 'basics' && (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/8 p-3.5">
                  <div className="flex items-center gap-1.5 font-mono text-xs font-black text-emerald-300">
                    <Sparkles className="h-4 w-4" />
                    FINISH TASKS
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                    Follow yellow compass arrows to consoles and complete physical mini-games. Ghosts can finish tasks too, straight through walls.
                  </p>
                </div>
                <div className="rounded-xl border border-cyan-500/30 bg-cyan-500/8 p-3.5">
                  <div className="flex items-center gap-1.5 font-mono text-xs font-black text-cyan-300">
                    <Eye className="h-4 w-4" />
                    FLASHLIGHT &amp; CCTV
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                    Sweep corridors with your flashlight beam. Security Desk CCTV lasts 10s (25s cooldown) and blinks red hallway LEDs while watched.
                  </p>
                </div>
                <div className="rounded-xl border border-rose-500/30 bg-rose-500/8 p-3.5">
                  <div className="flex items-center gap-1.5 font-mono text-xs font-black text-rose-300">
                    <Skull className="h-4 w-4" />
                    DEDUCE &amp; VOTE
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                    Report bodies ([{keyLabel(bindings.report)}]) or ring the central bell to share room alibis. Bots remember sightings and respond directly to your chat callouts!
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-rose-500/40 bg-rose-950/30 p-4">
                <h3 className="font-mono text-xs font-black tracking-wider text-rose-300 uppercase">
                  The Offer: a mode without killers
                </h3>
                <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-slate-300">
                  <li>
                    <b className="text-slate-100">Goal:</b> be in the elevator at 6 AM and have a seat. There are fewer
                    seats than people. Finishing 80% of the jobs adds one.
                  </li>
                  <li>
                    <b className="text-slate-100">Phones:</b> if nobody answers a ringing phone, the Night Manager comes to
                    it. Whoever answers is offered a reserved seat in exchange for a favor. Only they hear it.
                  </li>
                  <li>
                    <b className="text-slate-100">Deals:</b> finish the favor before 6 AM and no vote can take your seat.
                    Accept and fail, and the Night Manager keeps you.
                  </li>
                  <li>
                    <b className="text-slate-100">Stops:</b> at 2 AM and 4 AM only the people in the elevator talk and
                    vote. The call log shows which phones were answered, never by whom.
                  </li>
                </ul>
              </div>

              <div className="rounded-xl border border-indigo-500/30 bg-indigo-500/8 p-4">
                <h3 className="font-mono text-xs font-black tracking-wider text-indigo-300 uppercase">
                  The Night: 12 AM to 6 AM
                </h3>
                <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-slate-300">
                  <li>
                    <b className="text-slate-100">2 AM:</b> lights fail room by room. Your flashlight battery drains in dark rooms and recharges in lit ones.
                  </li>
                  <li>
                    <b className="text-rose-200">3 AM, The 13th Hour:</b> the clock stops for {SHIFT_CLOCK_CONSTANTS.THIRTEENTH_HOUR_SEC}s. Total blackout, no meetings, no cameras, no sabotages, and doors slam at random.
                  </li>
                  <li>
                    <b className="text-slate-100">6 AM:</b> the shift ends. The crew wins with {SHIFT_CLOCK_CONSTANTS.QUOTA_PCT}% of tasks done; otherwise the surviving threats win.
                  </li>
                </ul>
              </div>

              <div className="rounded-xl border border-rose-500/30 bg-rose-500/8 p-4">
                <h3 className="font-mono text-xs font-black tracking-wider text-rose-300 uppercase">The Night Manager</h3>
                <p className="mt-2 text-xs leading-relaxed text-slate-300">
                  Something roams the floor and hunts crew and killers alike. It follows footsteps, failed tasks,
                  ringing phones and any flashlight it can see. Sneak with [{keyLabel(bindings.sneak)}], switch your light
                  off with [{keyLabel(bindings.light)}], or stand still in the dark until it leaves. Its victims look like
                  any other body.
                </p>
              </div>

              <div className="rounded-xl border border-teal-500/30 bg-teal-500/8 p-4">
                <h3 className="font-mono text-xs font-black tracking-wider text-teal-300 uppercase">Secret goals</h3>
                <p className="mt-2 text-xs leading-relaxed text-slate-300">
                  If the host turns them on, everyone gets a small private goal, so someone acting oddly may be innocent.
                  Goals are optional and never decide who wins. They are all shown when the match ends.
                </p>
              </div>

              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/8 p-4">
                <h3 className="font-mono text-xs font-black tracking-wider text-emerald-300 uppercase">Two-person jobs</h3>
                <p className="mt-2 text-xs leading-relaxed text-slate-300">
                  One task on your list may need two people. With a helper it takes 5 seconds; alone it takes 20, stuck in
                  the open. To help someone, stand by them and press [{keyLabel(bindings.interact)}]. Killers can help
                  too, so watch who offers.
                </p>
              </div>

              <div className="rounded-xl border border-cyan-500/30 bg-cyan-500/8 p-4">
                <h3 className="font-mono text-xs font-black tracking-wider text-cyan-300 uppercase">Walkie-talkies</h3>
                <p className="mt-2 text-xs leading-relaxed text-slate-300">
                  Press [{keyLabel(bindings.radio)}] to send a short message to everyone or to one person. Nothing checks
                  that it is true. Killers can jam every radio for a while or listen in on private messages, and the Night
                  Manager can hear you talking.
                </p>
              </div>

              <div className="rounded-xl border border-violet-500/30 bg-violet-500/8 p-4">
                <h3 className="font-mono text-xs font-black tracking-wider text-violet-300 uppercase">After you are out</h3>
                <p className="mt-2 text-xs leading-relaxed text-slate-300">
                  Finish your tasks, chat with other ghosts, or follow a living player with [
                  {keyLabel(bindings.spectate)}]. If the host allows haunting, spend energy to
                  reach the living: [{keyLabel(bindings.haunt)}] flickers lights, [{keyLabel(bindings.knock)}] knocks on
                  the nearest door and [{keyLabel(bindings.write)}] writes one word on a whiteboard. Finished tasks earn
                  more energy. Nobody is told which ghost did it.
                </p>
              </div>

              <div className="rounded-xl border border-night-border bg-night-panel/70 p-4">
                <h3 className="font-mono text-xs font-black tracking-wider text-cyan-300 uppercase">
                  Keyboard &amp; Touch Controls
                </h3>
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  {controlsFor(bindings).map(c => (
                    <div
                      key={c.key}
                      className="flex items-start gap-2.5 rounded-lg border border-night-border/70 bg-night-bg/70 px-3 py-2"
                    >
                      <kbd className="shrink-0 rounded-md border border-cyan-500/40 bg-cyan-500/10 px-2 py-0.5 font-mono text-[10.5px] font-black text-cyan-200">
                        {c.key}
                      </kbd>
                      <span className="text-xs text-slate-300">{c.desc}</span>
                    </div>
                  ))}
                </div>
                <p className="mt-2 text-[11px] text-slate-400">
                  Change keys, motion, interface size and color names in Settings.
                </p>
              </div>
            </div>
          )}

          {tab === 'tasks' && (
            <div className="space-y-4">
              {TIERS.map(({ tier, title }) => (
                <section key={tier}>
                  <h3 className="font-mono text-xs font-black tracking-wider text-amber-300 uppercase">{title}</h3>
                  <div className="mt-2 grid gap-2 sm:grid-cols-2">
                    {CORE_TASK_TYPES.filter(t => TASK_DEFS[t].tier === tier).map(t => (
                      <div key={t} className="rounded-xl border border-night-border bg-night-bg/70 px-3 py-2">
                        <p className="text-xs font-bold text-white">{TASK_DEFS[t].name}</p>
                        <p className="mt-0.5 text-[11.5px] text-slate-300">{TASK_DEFS[t].stepLabels.join(', then ')}</p>
                      </div>
                    ))}
                  </div>
                </section>
              ))}
              <p className="text-xs text-slate-400">
                {MAP_CATALOG.filter(m => getPlayableArena(m.id).taskNodes.some(t => t.taskType === 'develop_photo'))
                  .map(m => m.name.split(' — ')[0])
                  .join(', ')}{' '}
                also have {TASK_DEFS.develop_photo.name}. A red lamp then lights the room, which proves you are crew to anyone
                watching.
              </p>
            </div>
          )}

          {tab === 'roles' && (
            <div className="space-y-4">
              {ROLE_GROUPS.map(group => (
                <section key={group.title} className={`rounded-xl border p-4 ${group.accent}`}>
                  <h3 className="font-mono text-xs font-black tracking-wider uppercase">
                    {group.title}
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-300">{group.subtitle}</p>
                  <div className="mt-3 grid gap-2 sm:grid-cols-2">
                    {group.roles.map(roleId => {
                      const spec = ROLE_SPECS[roleId];
                      return (
                        <div
                          key={roleId}
                          className="rounded-xl border border-night-border bg-[#0A0F1C]/90 p-3"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-xs font-black text-white">
                              {spec.name}
                            </span>
                            <span className={`rounded px-1.5 py-0.5 font-mono text-[9.5px] font-bold uppercase ${group.badge}`}>
                              {spec.canUseShafts ? 'Vents' : spec.countsTowardTaskBar ? 'Tasks' : 'Solo'}
                            </span>
                          </div>
                          <p className="mt-1 text-[11.5px] leading-relaxed text-slate-300">
                            {spec.summary}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </section>
              ))}
            </div>
          )}

          {tab === 'maps' && (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                {MAP_CATALOG.map(m => (
                  <div
                    key={m.id}
                    className="rounded-xl border border-night-border bg-night-panel/80 p-3.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-black text-white">{m.name}</span>
                      <span className="rounded-md border border-cyan-500/35 bg-cyan-500/10 px-2 py-0.5 font-mono text-[10px] font-bold text-cyan-300">
                        {m.recommendedMin}–{m.recommendedMax} Players
                      </span>
                    </div>
                    <MapThumbnail mapId={m.id} className="mt-2 h-28 w-full" />
                    <p className="mt-1.5 text-xs text-slate-300">{m.subtitle}</p>
                    <div className="mt-2 flex flex-wrap gap-1.5 font-mono text-[10px] font-bold">
                      <span className="rounded bg-slate-800 px-2 py-0.5 text-slate-300">
                        {m.sizeClass === 'small' ? 'Compact Loop' : 'Large Wing'}
                      </span>
                      <span className="rounded bg-slate-800 px-2 py-0.5 text-slate-300">
                        {m.cctvCount} CCTV
                      </span>
                      {m.hasGlassWalls && (
                        <span className="rounded bg-sky-500/15 px-2 py-0.5 text-sky-300">
                          Glass Sightlines
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <div className="rounded-xl border border-amber-500/30 bg-amber-500/8 p-4">
                <div className="flex items-center gap-1.5 font-mono text-xs font-black text-amber-300">
                  <Shield className="h-4 w-4" />
                  PRO DEDUCTION TIPS
                </div>
                <ul className="mt-2 space-y-1.5 text-xs text-slate-300">
                  <li>
                    <strong className="text-white">Glass vs. Solid Walls:</strong> Translucent blue walls block movement but let flashlights and vision see right through — watch for vents across the glass!
                  </li>
                  <li>
                    <strong className="text-white">Listen for Spatial Audio:</strong> Vent clanks, stuns, and Medic shield clangs pan left/right and fade with distance.
                  </li>
                  <li>
                    <strong className="text-white">Talk to Bots in Meetings:</strong> Typing a player&apos;s name with words like <em>&quot;vented&quot;</em>, <em>&quot;sus&quot;</em>, or <em>&quot;safe&quot;</em> makes bots respond with defenses, corroborations, and smarter votes.
                  </li>
                  <li className="inline-flex items-center gap-1">
                    <Camera className="h-3.5 w-3.5 shrink-0 text-rose-400" />
                    <span>
                      <strong className="text-white">Watch the Red LED:</strong> Hallway cameras only blink red while someone is actively watching CCTV.
                    </span>
                  </li>
                  <li>
                    <strong className="text-white">Spawn Modes &amp; 3s Shield:</strong> Choose <em>Hybrid</em> (Hub Round 1, return to your prior room after meetings), <em>Scattered</em> (safe rooms with anti-1v1 trap protection), or <em>Classic Hub</em>. All spawns grant 3 seconds of takedown immunity.
                  </li>
                </ul>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
