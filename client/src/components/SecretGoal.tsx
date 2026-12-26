import { useEffect, useRef, useState } from 'react';
import type { PlayerPrivateState, PrivateRolePacket, RoomPhase, SecretGoalView } from '@ns13/shared';
import { CheckCircle2, Target } from 'lucide-react';
import { sound } from '../audio/SoundEngine';
import { goalNews, goalPct, goalProgressText, visibleGoal, type GoalNews } from './goalMeta';

const TOAST_MS = 3600;

interface GoalLineProps {
  goal: SecretGoalView | null | undefined;
  alive: boolean;
  /** Fits the panel's collapsed header row without making it taller. */
  slim?: boolean;
}

export function SecretGoalLine({ goal: raw, alive, slim = false }: GoalLineProps) {
  const goal = visibleGoal(raw, alive);
  if (!goal) return null;

  const fill = (
    <div
      className={`h-full transition-all duration-300 ${goal.done ? 'bg-emerald-400' : 'bg-violet-400'}`}
      style={{ width: `${goalPct(goal)}%` }}
    />
  );

  if (slim) {
    return (
      <>
        <span
          title={`Secret goal: ${goal.text} ${goalProgressText(goal)}`}
          className={`line-clamp-2 min-w-0 flex-1 text-[9.5px] leading-[10.5px] font-semibold ${
            goal.done ? 'text-emerald-300' : 'text-violet-200'
          }`}
        >
          <span className="sr-only">Secret goal: </span>
          {goal.done && '✓ '}
          {goal.text}
        </span>
        <span className="absolute inset-x-0 bottom-0 h-0.5 bg-slate-950">{fill}</span>
      </>
    );
  }

  const Icon = goal.done ? CheckCircle2 : Target;
  return (
    <div
      className={`mb-2 rounded-lg border px-2 py-1.5 ${
        goal.done ? 'border-emerald-500/45 bg-emerald-950/50' : 'border-violet-500/40 bg-violet-950/45'
      }`}
    >
      <div
        className={`flex items-center justify-between gap-2 font-mono text-[10px] font-black ${
          goal.done ? 'text-emerald-300' : 'text-violet-300'
        }`}
      >
        <span className="inline-flex items-center gap-1">
          <Icon className="h-3 w-3" />
          Secret goal
        </span>
        <span className="tabular-nums">{goalProgressText(goal)}</span>
      </div>
      <p className="mt-0.5 text-[11px] leading-tight text-slate-100">{goal.text}</p>
      <div className="mt-1 h-1 overflow-hidden rounded-full bg-slate-950">{fill}</div>
    </div>
  );
}

interface GoalToastData {
  news: GoalNews;
  text: string;
}

interface GoalWatch {
  packet: PrivateRolePacket | null;
  /** The state on screen when the role packet arrived. It may belong to an earlier match. */
  stale: PlayerPrivateState | null;
  goal: SecretGoalView | null;
}

/**
 * Reports goal news. The server sends a role packet at match start and on reconnect, so each new packet
 * starts the comparison over and the first goal after it is never news.
 */
export function useGoalToast(
  phase: RoomPhase,
  privateState: PlayerPrivateState | null,
  rolePacket: PrivateRolePacket | null
): GoalToastData | null {
  const watchRef = useRef<GoalWatch>({ packet: rolePacket, stale: null, goal: null });
  const [toast, setToast] = useState<GoalToastData | null>(null);

  useEffect(() => {
    const watch = watchRef.current;
    if (watch.packet !== rolePacket) {
      watchRef.current = { packet: rolePacket, stale: privateState, goal: null };
      setToast(null);
      return;
    }
    if (phase === 'lobby' || phase === 'ended') {
      watchRef.current = { packet: rolePacket, stale: privateState, goal: null };
      setToast(null);
      return;
    }
    // A goal can change in a meeting; the comparison waits until play resumes
    if (phase !== 'playing' || !privateState || privateState === watch.stale) return;
    const goal = visibleGoal(privateState.night.goal, privateState.alive);
    if (!goal) return;
    const news = goalNews(watch.goal, goal);
    watch.goal = goal;
    if (!news) return;
    if (news === 'done') sound.play('goal_done');
    setToast({ news, text: goal.text });
  }, [phase, privateState, rolePacket]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), TOAST_MS);
    return () => window.clearTimeout(timer);
  }, [toast]);

  return toast;
}

export function SecretGoalToast({ toast }: { toast: GoalToastData | null }) {
  if (!toast) return null;
  const done = toast.news === 'done';
  const Icon = done ? CheckCircle2 : Target;
  return (
    <div
      role="status"
      className={`pointer-events-none fixed bottom-[5.5rem] left-1/2 z-30 flex w-max max-w-[min(20rem,90vw)] -translate-x-1/2 items-center gap-2 rounded-xl border bg-[#0B101D]/95 px-3 py-1.5 shadow-2xl max-sm:bottom-64 ${
        done ? 'border-emerald-400/60 text-emerald-300' : 'border-violet-400/60 text-violet-300'
      }`}
    >
      <Icon className="h-4 w-4 shrink-0" />
      <div className="min-w-0">
        <p className="font-mono text-[11px] font-black">{done ? 'Secret goal done' : 'New secret goal'}</p>
        <p className="text-[11px] leading-tight text-slate-200">{toast.text}</p>
      </div>
    </div>
  );
}
