import { useEffect, useRef, useState } from 'react';
import { TASK_DEFS, type ActionAck, type AssignedTaskView } from '@ns13/shared';
import { X } from 'lucide-react';
import { DragToTarget } from './DragToTarget';
import { TimingHoldBar } from './TimingHoldBar';
import { TwoStageProgress } from './TwoStageProgress';

interface TaskModalProps {
  task: AssignedTaskView | null;
  nodeId: string | null;
  onComplete: (nodeId: string, pin?: string) => Promise<ActionAck>;
  onCancel: () => void;
}

export function TaskModal({ task, nodeId, onComplete, onCancel }: TaskModalProps) {
  const startedAtRef = useRef<number>(Date.now());
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    startedAtRef.current = Date.now();
    setSubmitting(false);
    setError(null);
  }, [nodeId, task?.stepIndex]);

  useEffect(() => {
    if (!task || !nodeId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        onCancel();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [task, nodeId, onCancel]);

  if (!task || !nodeId) return null;

  const def = TASK_DEFS[task.taskType];
  const stepLabel = def.stepLabels[task.stepIndex] ?? def.name;

  const handlePrimitiveDone = (pin?: string) => {
    if (submitting) return;
    setSubmitting(true);
    setError(null);

    const minWaitMs = Math.max(
      0,
      startedAtRef.current + def.minStepSec * 1000 + 150 - Date.now()
    );

    window.setTimeout(() => {
      void onComplete(nodeId, pin).then(res => {
        if (!res.ok) {
          setSubmitting(false);
          setError(res.error ?? 'Verification failed.');
        }
      });
    }, minWaitMs);
  };

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-2xl border border-cyan-500/40 bg-night-panel p-5 shadow-2xl">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <span className="rounded bg-amber-500/20 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-200 uppercase">
                {def.tier}
              </span>
              {def.steps > 1 && (
                <span className="font-mono text-[10px] font-bold text-slate-400">
                  STEP {task.stepIndex + 1} / {def.steps}
                </span>
              )}
            </div>
            <h3 className="mt-1 font-mono text-base font-black text-white">{def.name}</h3>
            <p className="text-xs text-slate-400">{stepLabel}</p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-night-border p-1.5 text-slate-400 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4">
          {def.primitive === 'drag_to_target' && (
            <DragToTarget variant={def.variant} onComplete={() => handlePrimitiveDone()} />
          )}
          {def.primitive === 'timing_hold' && (
            <TimingHoldBar
              variant={def.variant}
              minStepSec={def.minStepSec}
              onComplete={() => handlePrimitiveDone()}
            />
          )}
          {def.primitive === 'two_stage' && (
            <TwoStageProgress
              variant={def.variant}
              stepIndex={task.stepIndex}
              pin={task.pin}
              minStepSec={def.minStepSec}
              onComplete={pin => handlePrimitiveDone(pin)}
            />
          )}
        </div>

        {error && (
          <div className="mt-3 rounded-lg border border-rose-500/50 bg-rose-500/15 px-3 py-1.5 text-center font-mono text-xs font-bold text-rose-200">
            {error}
          </div>
        )}
        {submitting && !error && (
          <div className="mt-3 text-center font-mono text-[11px] font-bold text-emerald-300">
            Verifying with Floor 13 mainframe...
          </div>
        )}
      </div>
    </div>
  );
}
