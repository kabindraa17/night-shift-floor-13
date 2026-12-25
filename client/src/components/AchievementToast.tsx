import { Trophy } from 'lucide-react';
import { useEffect } from 'react';
import { sound } from '../audio/SoundEngine';
import type { AchievementSpec } from '../profile/profile';

const SHOW_MS = 5000;

export function AchievementToast({ unlocked, onDone }: { unlocked: readonly AchievementSpec[]; onDone: () => void }) {
  useEffect(() => {
    if (unlocked.length === 0) return;
    // Let the victory or defeat sting finish first
    const chime = window.setTimeout(() => sound.play('achievement'), 1100);
    const done = window.setTimeout(onDone, SHOW_MS);
    return () => {
      window.clearTimeout(chime);
      window.clearTimeout(done);
    };
  }, [unlocked, onDone]);

  if (unlocked.length === 0) return null;
  return (
    <div role="status" className="pointer-events-none fixed top-20 right-4 z-50 flex sm:top-auto sm:bottom-4 max-w-[calc(100vw-2rem)] flex-col gap-2">
      {unlocked.map(a => (
        <div
          key={a.id}
          className="flex items-center gap-3 rounded-xl border-2 border-amber-400/60 bg-[#16120A]/95 px-4 py-2.5 shadow-2xl"
        >
          <Trophy className="h-5 w-5 shrink-0 text-amber-300" />
          <div>
            <p className="font-mono text-xs font-black text-amber-200">{a.name}</p>
            <p className="text-[11px] text-slate-300">{a.description}</p>
          </div>
        </div>
      ))}
    </div>
  );
}
