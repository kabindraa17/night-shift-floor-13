import { useEffect, useRef, useState } from 'react';
import type { ChatMessage } from '@ns13/shared';
import { hear, type HeardLine } from './bubbles';

/** The messages people have on their lips right now. What was said before this screen opened stays in the log. */
export function useSpeech(messages: readonly ChatMessage[]): HeardLine[] {
  const known = useRef<Set<string> | null>(null);
  known.current ??= new Set(messages.map(m => m.id));
  const [heard, setHeard] = useState<HeardLine[]>([]);

  useEffect(() => {
    const seen = known.current;
    const arrived = messages.filter(m => !seen?.has(m.id));
    if (arrived.length === 0) return;
    for (const m of arrived) seen?.add(m.id);
    setHeard(prev => hear(prev, arrived, Date.now()));
  }, [messages]);

  useEffect(() => {
    if (heard.length === 0) return;
    const next = Math.min(...heard.map(l => l.untilMs));
    const timer = window.setTimeout(() => setHeard(prev => hear(prev, [], Date.now())), Math.max(0, next - Date.now()) + 20);
    return () => window.clearTimeout(timer);
  }, [heard]);

  return heard;
}
