import { IdCard, Lock, Trophy } from 'lucide-react';
import { useState } from 'react';
import { ROLE_SPECS, type Faction, type RoleId } from '@ns13/shared';
import { ACHIEVEMENTS } from '../profile/profile';
import { clearProfile, loadProfile } from '../profile/profileStore';
import { Modal } from './Modal';

const FACTIONS: ReadonlyArray<{ id: Faction; label: string; color: string }> = [
  { id: 'protagonist', label: 'Crew', color: 'text-cyan-300' },
  { id: 'antagonist', label: 'Antagonist', color: 'text-rose-300' },
  { id: 'neutral', label: 'Third Party', color: 'text-amber-300' }
];

export function ProfileModal({ onClose }: { onClose: () => void }) {
  const [profile, setProfile] = useState(loadProfile);
  const [confirming, setConfirming] = useState(false);
  const winPct = profile.matches > 0 ? Math.round((profile.wins / profile.matches) * 100) : 0;
  const earned = ACHIEVEMENTS.filter(a => profile.achievements[a.id] !== undefined).length;
  const roles = (Object.keys(ROLE_SPECS) as RoleId[]).filter(r => (profile.byRole[r]?.played ?? 0) > 0);

  const stats: Array<[string, string]> = [
    ['Matches', String(profile.matches)],
    ['Wins', `${profile.wins} (${winPct}%)`],
    ['Win streak', `${profile.streak} (best ${profile.bestStreak})`],
    ['Tasks', String(profile.tasks)],
    ['Takedowns', String(profile.takedowns)],
    ['Bodies reported', String(profile.bodiesReported)]
  ];

  return (
    <Modal title="Staff Record" subtitle="Saved in this browser. Sandbox matches do not count." Icon={IdCard} onClose={onClose}>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {stats.map(([label, value]) => (
          <div key={label} className="rounded-xl border border-night-border bg-night-bg/80 p-2.5">
            <div className="font-mono text-[10px] text-slate-400 uppercase">{label}</div>
            <div className="mt-0.5 font-mono text-sm font-black text-white">{value}</div>
          </div>
        ))}
      </div>

      <div className="mt-2 grid grid-cols-3 gap-2">
        {FACTIONS.map(f => (
          <div key={f.id} className="rounded-xl border border-night-border bg-night-bg/80 p-2.5 text-center">
            <div className={`font-mono text-[10.5px] font-bold ${f.color}`}>{f.label}</div>
            <div className="mt-0.5 font-mono text-xs font-bold text-slate-200">
              {profile.byFaction[f.id].won} / {profile.byFaction[f.id].played} won
            </div>
          </div>
        ))}
      </div>

      {roles.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {roles.map(r => (
            <span key={r} className="rounded-lg border border-night-border bg-night-panel-2 px-2 py-1 font-mono text-[10.5px] text-slate-300">
              {ROLE_SPECS[r].name}{' '}
              <b className="text-white">
                {profile.byRole[r]?.won ?? 0}/{profile.byRole[r]?.played ?? 0}
              </b>
            </span>
          ))}
        </div>
      )}

      <h3 className="mt-5 font-mono text-xs font-black tracking-wider text-amber-300 uppercase">
        Achievements ({earned}/{ACHIEVEMENTS.length})
      </h3>
      <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
        {ACHIEVEMENTS.map(a => {
          const got = profile.achievements[a.id] !== undefined;
          const Icon = got ? Trophy : Lock;
          return (
            <div
              key={a.id}
              className={`flex items-center gap-2.5 rounded-xl border px-3 py-2 ${
                got ? 'border-amber-400/50 bg-amber-500/10' : 'border-night-border bg-night-bg/60'
              }`}
            >
              <Icon className={`h-4 w-4 shrink-0 ${got ? 'text-amber-300' : 'text-slate-600'}`} />
              <div>
                <p className={`text-xs font-bold ${got ? 'text-white' : 'text-slate-400'}`}>{a.name}</p>
                <p className="text-[11px] text-slate-400">{a.description}</p>
              </div>
            </div>
          );
        })}
      </div>

      {profile.matches > 0 && (
        <div className="mt-4 flex items-center justify-end gap-2 text-xs">
          {confirming && <span className="text-slate-300">Erase all stats and achievements?</span>}
          <button
            type="button"
            onClick={() => {
              if (!confirming) {
                setConfirming(true);
                return;
              }
              clearProfile();
              setProfile(loadProfile());
              setConfirming(false);
            }}
            className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-2.5 py-1 font-mono text-[11px] font-bold text-rose-200 transition hover:bg-rose-500/20"
          >
            {confirming ? 'Erase' : 'Reset record'}
          </button>
          {confirming && (
            <button
              type="button"
              onClick={() => setConfirming(false)}
              className="rounded-lg border border-night-border bg-night-bg px-2.5 py-1 font-mono text-[11px] font-bold text-slate-300"
            >
              Cancel
            </button>
          )}
        </div>
      )}
    </Modal>
  );
}
