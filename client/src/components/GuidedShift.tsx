import { useEffect, useRef, useState } from 'react';
import type { ArenaBlueprint, MeetingView, PlayerPrivateState, RoomPhase, Vec2 } from '@ns13/shared';
import { GraduationCap } from 'lucide-react';
import type { GameActions } from '../net/gameActions';
import { keyLabel, moveKeysLabel } from '../settings/bindings';
import { useSettings } from '../settings/settings';
import { GUIDED_STEPS, GUIDED_VOTE_TIP, advance, walkedBetween, type GuidedStep } from './guidedSteps';

interface GuidedShiftProps {
  arena: ArenaBlueprint;
  phase: RoomPhase;
  position: Vec2 | null;
  privateState: PlayerPrivateState | null;
  meeting: MeetingView | null;
  touch: boolean;
  actions: GameActions;
  onLeave: () => void;
}

/** Walks a new player through one of everything, one step at a time. */
export function GuidedShift({ arena, phase, position, privateState, meeting, touch, actions, onLeave }: GuidedShiftProps) {
  const { bindings } = useSettings();
  const [step, setStep] = useState<GuidedStep>('move');
  const [walkedPx, setWalkedPx] = useState(0);
  const lastRef = useRef<Vec2 | null>(null);

  useEffect(() => {
    const last = lastRef.current;
    lastRef.current = position;
    setWalkedPx(px => px + walkedBetween(last, position));
  }, [position]);

  useEffect(() => {
    setStep(s => advance(s, { walkedPx, phase, priv: privateState, meeting }));
  }, [step, walkedPx, phase, privateState, meeting]);

  useEffect(() => {
    if (step !== 'report') return;
    actions.sandboxCmd({ kind: 'summon_dummy', asRole: 'employee' });
    actions.sandboxCmd({ kind: 'down_nearest_dummy' });
  }, [step, actions]);

  const alone = privateState?.night.pairJob?.mine === true && !privateState.night.pairJob.partnerName;
  useEffect(() => {
    if (!alone) return;
    // Long enough to see how slow it is alone
    const timer = window.setTimeout(() => actions.sandboxCmd({ kind: 'call_helper' }), 2500);
    return () => window.clearTimeout(timer);
  }, [alone, actions]);

  // Meetings show GUIDED_VOTE_TIP themselves, and the job panel needs the room while someone is helping.
  if (phase !== 'playing' || privateState?.night.pairJob) return null;

  const roomOf = (pair: boolean): string => {
    const task = privateState?.tasks.find(t => t.pair === pair && !t.completed);
    return arena.rooms.find(r => r.id === task?.nextRoomId)?.name ?? 'the marked room';
  };
  const use = touch ? 'the USE button' : keyLabel(bindings.interact);
  const map = touch ? 'the MAP button' : keyLabel(bindings.map);
  const text: Record<GuidedStep, { title: string; body: string }> = {
    move: {
      title: 'Walk around',
      body: touch
        ? 'Drag the round pad on the left to walk. The pad on the right turns your flashlight.'
        : `Walk with ${moveKeysLabel(bindings)} or by clicking the floor. Your flashlight follows the mouse.`
    },
    task: {
      title: 'Do a task',
      body: `The crew wins by finishing tasks. Yours are listed on the left, and yellow arrows point to them. Go to ${roomOf(false)} and press ${use}. For the floorplan, press ${map}.`
    },
    pair: {
      title: 'Work with someone',
      body: `The task with the two-people icon is slow alone and quick with a helper. Go to ${roomOf(true)}, press ${use}, and someone will join you.`
    },
    report: {
      title: 'Report the body',
      body: `Someone has been taken down next to you. Press ${touch ? 'the REPORT button' : keyLabel(bindings.report)} near the body to call a meeting.`
    },
    vote: {
      title: 'Vote',
      body: GUIDED_VOTE_TIP
    },
    done: {
      title: 'You know the basics',
      body: 'In a real shift, someone here is the killer, and anyone who offers help could be them. Join a friend’s room or create one and add bots.'
    }
  };
  const at = GUIDED_STEPS.indexOf(step);
  const last = step === 'done';

  return (
    <section
      aria-live="polite"
      aria-label="Guided shift"
      className={`pointer-events-auto fixed left-1/2 z-[45] w-[22rem] max-w-[calc(100vw-24px)] -translate-x-1/2 rounded-2xl border-2 border-emerald-400/70 bg-[#0B101D]/95 p-3 shadow-2xl ${
        touch ? 'top-16 max-sm:top-auto max-sm:bottom-[19rem] [@media(max-height:500px)]:top-14! [@media(max-height:500px)]:bottom-auto! [@media(max-height:500px)]:w-64' : 'top-16'
      }`}
    >
      <div className="flex items-start gap-2">
        <GraduationCap className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-bold text-white">{text[step].title}</h3>
          <p className="mt-0.5 text-xs leading-relaxed text-slate-200">{text[step].body}</p>
        </div>
      </div>
      <div className="mt-2 flex items-center justify-between gap-2">
        <span className="text-[11px] text-slate-300">{last ? 'All done' : `Step ${at + 1} of ${GUIDED_STEPS.length - 1}`}</span>
        <button
          type="button"
          onClick={onLeave}
          className={`rounded-lg px-3 py-1.5 text-xs font-bold ${
            last ? 'bg-emerald-400 text-slate-950 hover:bg-emerald-300' : 'border border-slate-600 text-slate-200 hover:border-slate-400'
          }`}
        >
          {last ? 'Finish' : 'Skip the guide'}
        </button>
      </div>
    </section>
  );
}
