import { CheckCircle2, Sparkles } from 'lucide-react';

export interface TaskToastData {
  id: number;
  headline: string;
  taskName: string;
}

interface TaskCompletedToastProps {
  toast: TaskToastData | null;
}

export function TaskCompletedToast({ toast }: TaskCompletedToastProps) {
  if (!toast) return null;

  return (
    <div
      key={toast.id}
      className="ns13-task-toast pointer-events-none fixed top-16 left-1/2 z-40"
    >
      <div className="flex items-center gap-3 rounded-2xl border-2 border-emerald-400/80 bg-[#071815]/95 px-5 py-2.5 shadow-[0_0_32px_rgba(16,185,129,0.45)] backdrop-blur-md">
        <CheckCircle2 className="h-6 w-6 shrink-0 text-emerald-400 drop-shadow-[0_0_8px_rgba(52,211,153,0.8)]" />
        <div className="text-left">
          <div className="flex items-center gap-1.5 font-mono text-sm font-black tracking-widest text-emerald-300">
            {toast.headline}
            <Sparkles className="h-3.5 w-3.5 text-amber-300" />
          </div>
          <div className="font-mono text-[11px] font-semibold text-emerald-100/85">
            {toast.taskName}
          </div>
        </div>
      </div>
    </div>
  );
}
