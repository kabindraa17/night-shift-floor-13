import { useEffect } from 'react';

interface ManagerAttackSceneProps {
  open: boolean;
  onDismiss: () => void;
}

const DURATION_MS = 2800;

/** What a victim of the Night Manager sees. Only they are told what happened. */
export function ManagerAttackScene({ open, onDismiss }: ManagerAttackSceneProps) {
  useEffect(() => {
    if (!open) return;
    const openedAt = performance.now();
    const timer = window.setTimeout(onDismiss, DURATION_MS);
    const onKey = (e: KeyboardEvent) => {
      if (performance.now() - openedAt < 650) return;
      if (e.code === 'Space' || e.code === 'Escape' || e.code === 'Enter') onDismiss();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onDismiss]);

  if (!open) return null;

  return (
    <div
      role="alert"
      onClick={onDismiss}
      className="fixed inset-0 z-50 flex flex-col items-center justify-end overflow-hidden bg-[#030207] pb-[12vh] text-center"
    >
      <div
        className="pointer-events-none absolute inset-0"
        style={{ background: 'radial-gradient(circle at 50% 38%, rgba(127, 29, 29, 0.55) 0%, rgba(3, 2, 7, 0.97) 62%)' }}
      />
      <svg
        viewBox="0 0 200 240"
        aria-hidden="true"
        className="ns13-manager-loom pointer-events-none absolute top-[4vh] h-[68vh]"
      >
        <path d="M18 240 C22 168 58 140 100 138 C142 140 178 168 182 240 Z" fill="#0A0E18" />
        <path d="M82 138 L118 138 L100 206 Z" fill="#CBD5E1" />
        <path d="M95 142 L105 142 L108 204 L100 216 L92 204 Z" fill="#9F1239" />
        <ellipse cx="100" cy="84" rx="37" ry="55" fill="#E2E8F0" />
        <ellipse cx="85" cy="78" rx="8" ry="14" fill="#0F172A" opacity="0.28" />
        <ellipse cx="115" cy="78" rx="8" ry="14" fill="#0F172A" opacity="0.28" />
      </svg>
      <div className="ns13-cutscene-flash pointer-events-none absolute inset-0 bg-rose-600" />
      <h2 className="relative font-mono text-2xl font-black tracking-widest text-rose-300 uppercase drop-shadow-lg sm:text-4xl">
        The Night Manager found you
      </h2>
      <p className="relative mt-2 px-4 font-mono text-xs text-slate-300">The others will only find a body.</p>
    </div>
  );
}
