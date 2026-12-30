import { useEffect, useRef } from 'react';

/**
 * Sends key presses to the open mini-game before the rest of the game sees them.
 * The handler returns true for keys it used; all other keys keep their usual meaning.
 */
export function useTaskKeys(onKey: (key: string, repeat: boolean) => boolean): void {
  const onKeyRef = useRef(onKey);
  onKeyRef.current = onKey;
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      // A focused button or slider handles these itself
      if ((e.key === 'Enter' || e.key === ' ') && e.target instanceof HTMLButtonElement) return;
      if (e.ctrlKey || e.metaKey || e.altKey || !onKeyRef.current(e.key, e.repeat)) return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, []);
}
