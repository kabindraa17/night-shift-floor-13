import {
  PhoneCall,
  PhoneOff,
  AlertTriangle,
  Award,
  Bell,
  CircleSlash,
  DoorOpen,
  Fingerprint,
  Flag,
  Ghost,
  Link2,
  Lock,
  MoonStar,
  Search,
  Shuffle,
  Skull,
  Wrench,
  Zap,
  type LucideIcon
} from 'lucide-react';
import {
  ROLE_SPECS,
  SHIFT_BOT_MAP,
  type MatchOutcome,
  type MatchTimelineKind
} from '@ns13/shared';
import { BotAvatar } from './BotAvatar';

const KIND_STYLE: Record<MatchTimelineKind, { Icon: LucideIcon; color: string }> = {
  takedown: { Icon: Skull, color: 'text-rose-400' },
  stun: { Icon: Zap, color: 'text-sky-300' },
  misfire: { Icon: Zap, color: 'text-amber-300' },
  body_found: { Icon: Search, color: 'text-cyan-300' },
  emergency: { Icon: Bell, color: 'text-amber-300' },
  ejected: { Icon: DoorOpen, color: 'text-rose-300' },
  no_eject: { Icon: CircleSlash, color: 'text-slate-400' },
  sabotage: { Icon: AlertTriangle, color: 'text-rose-400' },
  sabotage_fixed: { Icon: Wrench, color: 'text-emerald-300' },
  thirteenth_hour: { Icon: MoonStar, color: 'text-violet-300' },
  manager_kill: { Icon: Ghost, color: 'text-rose-500' },
  rearranged: { Icon: Shuffle, color: 'text-cyan-300' },
  evidence: { Icon: Fingerprint, color: 'text-amber-200' },
  suspended: { Icon: Lock, color: 'text-orange-300' },
  handcuffed: { Icon: Link2, color: 'text-orange-300' },
  phone: { Icon: PhoneOff, color: 'text-slate-300' },
  deal: { Icon: PhoneCall, color: 'text-rose-300' },
  elevator: { Icon: DoorOpen, color: 'text-amber-300' },
  match_end: { Icon: Flag, color: 'text-white' }
};

export function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function AwardList({ outcome }: { outcome: MatchOutcome }) {
  if (outcome.awards.length === 0) return null;
  return (
    <div className="mt-5">
      <h3 className="mb-1.5 font-mono text-[11px] font-extrabold tracking-wider text-amber-300 uppercase">Awards</h3>
      <div className="grid gap-2 sm:grid-cols-2">
        {outcome.awards.map(a => {
          const winner = outcome.roleReveal.find(r => r.playerId === a.playerId);
          return (
            <div key={a.id} className="flex items-center gap-2.5 rounded-xl border border-amber-400/40 bg-amber-500/10 p-2">
              {winner ? <BotAvatar botId={winner.botId} size={34} /> : <Award className="h-6 w-6 text-amber-300" />}
              <div className="min-w-0">
                <p className="font-mono text-[11px] font-black text-amber-200">{a.title}</p>
                <p className="text-[11px] text-slate-300">
                  <b className="text-white">{winner?.name}</b> {a.detail}
                </p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function SecretGoalList({ outcome }: { outcome: MatchOutcome }) {
  // A server from before secret goals sends no list
  const goals = outcome.goals ?? [];
  if (goals.length === 0) return null;
  return (
    <div className="mt-5">
      <h3 className="mb-1.5 font-mono text-[11px] font-extrabold tracking-wider text-violet-300 uppercase">Secret goals</h3>
      <ul className="grid gap-2 sm:grid-cols-2">
        {goals.map(g => {
          const who = outcome.roleReveal.find(r => r.playerId === g.playerId);
          if (!who) return null;
          return (
            <li key={g.playerId} className="flex items-center gap-2.5 rounded-xl border border-night-border bg-night-bg/80 p-2">
              <BotAvatar botId={who.botId} size={30} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-bold text-slate-100">{who.name}</p>
                <p className="text-[11px] leading-tight text-slate-300">{g.text}</p>
              </div>
              <span className={`shrink-0 font-mono text-[10.5px] font-black ${g.done ? 'text-emerald-300' : 'text-slate-400'}`}>
                {g.done ? 'Done' : 'Missed'}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function MatchTimeline({ outcome }: { outcome: MatchOutcome }) {
  if (outcome.timeline.length === 0) {
    return <p className="py-6 text-center text-sm text-slate-400">Nothing was logged this shift.</p>;
  }
  return (
    <ol className="space-y-1.5">
      {outcome.timeline.map((e, i) => {
        const { Icon, color } = KIND_STYLE[e.kind];
        return (
          <li key={i} className="flex items-start gap-2.5 rounded-lg border border-night-border bg-night-bg/70 px-2.5 py-1.5 text-xs">
            <span className="w-16 shrink-0 pt-px font-mono text-[10.5px] font-bold text-slate-400">
              {e.clockLabel ?? formatDuration(e.atSec)}
            </span>
            <Icon className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${color}`} />
            <span className="min-w-0 text-slate-200">
              {e.text}
              {e.roomName && !e.text.includes(e.roomName) && <span className="text-slate-400"> · {e.roomName}</span>}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

const COLUMNS = ['Tasks', 'Takedowns', 'Reports', 'Good votes', 'Fixes', 'Haunts', 'Out at'] as const;

export function PlayerStatTable({ outcome, localPlayerId }: { outcome: MatchOutcome; localPlayerId: string }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-night-border">
      <table className="w-full min-w-[560px] text-left text-xs">
        <thead className="bg-night-panel-2 font-mono text-[10px] text-slate-400 uppercase">
          <tr>
            <th className="sticky left-0 bg-night-panel-2 px-2.5 py-2">Player</th>
            {COLUMNS.map(c => (
              <th key={c} className="px-2 py-2 text-right font-bold whitespace-nowrap">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {outcome.playerStats.map(s => {
            const who = outcome.roleReveal.find(r => r.playerId === s.playerId);
            if (!who) return null;
            const cells = [
              s.tasksAssigned > 0 ? `${s.tasksCompleted}/${s.tasksAssigned}` : '–',
              s.takedowns,
              s.bodiesReported,
              s.votesCast > 0 ? `${s.correctVotes}/${s.votesCast}` : '–',
              s.sabotagesFixed,
              s.haunts,
              s.diedAtSec === null ? 'Survived' : formatDuration(s.diedAtSec)
            ];
            return (
              <tr key={s.playerId} className={`border-t border-night-border ${s.playerId === localPlayerId ? 'text-cyan-100' : 'text-slate-200'}`}>
                <td className="sticky left-0 bg-night-panel px-2.5 py-1.5">
                  <span className="flex items-center gap-2">
                    <span
                      className="h-3 w-3 shrink-0 rounded-sm"
                      style={{ backgroundColor: SHIFT_BOT_MAP[who.botId].chassisColor }}
                    />
                    <span className="min-w-0">
                      <span className="block max-w-28 truncate font-bold">{who.name}</span>
                      <span className="block text-[10px] text-slate-400">{ROLE_SPECS[who.role].name}</span>
                    </span>
                  </span>
                </td>
                {cells.map((c, i) => (
                  <td key={COLUMNS[i]} className="px-2 py-1.5 text-right font-mono tabular-nums">
                    {c}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
