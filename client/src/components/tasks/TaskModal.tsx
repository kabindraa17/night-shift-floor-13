import { useEffect, useRef, useState } from 'react';
import { TASK_DEFS, type ActionAck, type AssignedTaskView } from '@ns13/shared';
import { X } from 'lucide-react';
import { keyLabel, moveKeysLabel } from '../../settings/bindings';
import { useSettings } from '../../settings/settings';
import { Darkroom } from './Darkroom';
import { DragToTarget } from './DragToTarget';
import { NightLog } from './NightLog';
import { OrderedTap } from './OrderedTap';
import { PatternPad } from './PatternPad';
import { QuietPipes } from './QuietPipes';
import { TimingHoldBar } from './TimingHoldBar';
import { TripSwitches } from './TripSwitches';
import { TwoStageProgress } from './TwoStageProgress';
import { WaveTuner } from './WaveTuner';

interface TaskModalProps {
  task: AssignedTaskView | null;
  nodeId: string | null;
  onComplete: (nodeId: string, pin?: string) => Promise<ActionAck>;
  onCancel: () => void;
  /** A mistake inside a mini-game. The task stays open. */
  onFail: () => void;
}

export function TaskModal({ task, nodeId, onComplete, onCancel, onFail }: TaskModalProps) {
  const { bindings } = useSettings();
  const startedAtRef = useRef<number>(Date.now());
  const submitTimerRef = useRef<number | null>(null);
  const cancelledRef = useRef<boolean>(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Bumped when the server rejects a finished mini-game, to remount it for another try. */
  const [attempt, setAttempt] = useState(0);

  const clearSubmitTimer = () => {
    if (submitTimerRef.current !== null) {
      window.clearTimeout(submitTimerRef.current);
      submitTimerRef.current = null;
    }
  };

  useEffect(() => {
    startedAtRef.current = Date.now();
    cancelledRef.current = false;
    clearSubmitTimer();
    setSubmitting(false);
    setError(null);
    return () => {
      cancelledRef.current = true;
      clearSubmitTimer();
    };
  }, [nodeId, task?.stepIndex]);

  const handleCancel = () => {
    cancelledRef.current = true;
    clearSubmitTimer();
    setSubmitting(false);
    onCancel();
  };

  if (!task || !nodeId) return null;

  const def = TASK_DEFS[task.taskType];
  const stepLabel = def.stepLabels[task.stepIndex] ?? def.name;

  const gameKey = `${nodeId}:${task.stepIndex}:${attempt}`;

  const handlePrimitiveDone = (pin?: string) => {
    if (submitting || cancelledRef.current) return;
    setSubmitting(true);
    setError(null);

    const minWaitMs = Math.max(
      0,
      startedAtRef.current + def.minStepSec * 1000 + 250 - Date.now()
    );

    clearSubmitTimer();
    submitTimerRef.current = window.setTimeout(() => {
      submitTimerRef.current = null;
      if (cancelledRef.current) return;
      void onComplete(nodeId, pin).then(res => {
        if (cancelledRef.current) return;
        if (!res.ok) {
          setSubmitting(false);
          setError(res.error ?? 'Verification failed.');
          setAttempt(n => n + 1);
          onFail();
        }
      });
    }, minWaitMs);
  };

  return (
    <div
      onPointerDown={e => {
        if (e.target === e.currentTarget) {
          handleCancel();
        }
      }}
      className="fixed inset-0 z-30 flex items-center justify-center bg-[#04070F]/75 p-4 backdrop-blur-sm"
    >
      <div
        className="relative max-h-full w-full max-w-md overflow-x-hidden overflow-y-auto rounded-2xl border-4 border-slate-700 bg-gradient-to-b from-[#161F31] to-[#0E1524] p-5 shadow-[0_24px_60px_rgba(0,0,0,0.85)]"
      >
        {/* Corner metallic housing rivets */}
        <span className="pointer-events-none absolute top-2.5 left-2.5 h-2 w-2 rounded-full bg-slate-600" />
        <span className="pointer-events-none absolute top-2.5 right-2.5 h-2 w-2 rounded-full bg-slate-600" />
        <span className="pointer-events-none absolute bottom-2.5 left-2.5 h-2 w-2 rounded-full bg-slate-600" />
        <span className="pointer-events-none absolute right-2.5 bottom-2.5 h-2 w-2 rounded-full bg-slate-600" />

        <div className="flex items-start justify-between gap-2 pl-2">
          <div>
            <div className="flex items-center gap-2">
              <span className="rounded bg-amber-500/20 px-2 py-0.5 font-mono text-[10px] font-black text-amber-300 uppercase">
                {def.tier}
              </span>
              {def.steps > 1 && (
                <span className="font-mono text-[10px] font-bold text-cyan-300">
                  STEP {task.stepIndex + 1} / {def.steps}
                </span>
              )}
            </div>
            <h3 className="mt-1 font-mono text-base font-black text-white">{def.name}</h3>
            <p className="text-xs text-slate-400">{stepLabel}</p>
          </div>
          <button
            type="button"
            onClick={handleCancel}
            title="Cancel Task (Esc)"
            className="rounded-xl border border-slate-700 bg-slate-900 p-1.5 text-slate-300 hover:border-rose-400 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4">
          {def.primitive === 'drag_to_target' && (
            <DragToTarget
              key={gameKey}
              variant={def.variant}
              onComplete={() => handlePrimitiveDone()}
              onFail={onFail}
            />
          )}
          {def.primitive === 'timing_hold' && (
            <TimingHoldBar
              key={gameKey}
              variant={def.variant}
              taskType={task.taskType}
              minStepSec={def.minStepSec}
              onComplete={() => handlePrimitiveDone()}
              onFail={onFail}
            />
          )}
          {def.primitive === 'two_stage' && (
            <TwoStageProgress
              key={gameKey}
              variant={def.variant}
              taskType={task.taskType}
              stepIndex={task.stepIndex}
              pin={task.pin}
              minStepSec={def.minStepSec}
              onComplete={pin => handlePrimitiveDone(pin)}
            />
          )}
          {def.primitive === 'pattern' && <PatternPad key={gameKey} onComplete={() => handlePrimitiveDone()} onFail={onFail} />}
          {def.primitive === 'ordered_tap' && <OrderedTap key={gameKey} onComplete={() => handlePrimitiveDone()} onFail={onFail} />}
          {def.primitive === 'tune' && <WaveTuner key={gameKey} onComplete={() => handlePrimitiveDone()} />}
          {def.primitive === 'night_log' && <NightLog key={gameKey} onComplete={() => handlePrimitiveDone()} onFail={onFail} />}
          {def.primitive === 'switches' && (
            <TripSwitches key={gameKey} stepIndex={task.stepIndex} onComplete={() => handlePrimitiveDone()} />
          )}
          {def.primitive === 'pipes' && <QuietPipes key={gameKey} onComplete={() => handlePrimitiveDone()} onFail={onFail} />}
          {def.primitive === 'darkroom' && <Darkroom key={gameKey} onComplete={() => handlePrimitiveDone()} onFail={onFail} />}
        </div>

        {error && (
          <div className="mt-3 rounded-lg border border-rose-500/50 bg-rose-500/15 px-3 py-1.5 text-center font-mono text-xs font-bold text-rose-200">
            {error}
          </div>
        )}
        {submitting && !error && (
          <div className="mt-3 text-center font-mono text-[11px] font-black text-emerald-300">
            TASK COMPLETE! SYNCING...
          </div>
        )}

        <div className="mt-4 flex items-center justify-between border-t border-slate-800/80 pt-2.5">
          <span className="font-mono text-[10px] text-slate-500">
            Press {keyLabel(bindings.interact)}, Esc, {moveKeysLabel(bindings)}, or click outside to leave
          </span>
          <button
            type="button"
            onClick={handleCancel}
            className="rounded-lg border border-slate-700 bg-slate-900/90 px-2.5 py-1 font-mono text-[10.5px] font-bold text-slate-300 transition hover:border-rose-400 hover:text-rose-200"
          >
            Cancel [Esc]
          </button>
        </div>
      </div>
    </div>
  );
}
