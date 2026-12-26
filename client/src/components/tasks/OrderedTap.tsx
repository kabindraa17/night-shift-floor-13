import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, ShoppingBasket } from 'lucide-react';
import { sound } from '../../audio/SoundEngine';

interface OrderedTapProps {
  onComplete: () => void;
  onFail: () => void;
}

interface Snack {
  id: string;
  name: string;
  glyph: string;
}

const SNACKS: readonly Snack[] = [
  { id: 'chips', name: 'CHIPS', glyph: '🍟' },
  { id: 'cookie', name: 'COOKIE', glyph: '🍪' },
  { id: 'soda', name: 'SODA', glyph: '🥤' },
  { id: 'candy', name: 'CANDY', glyph: '🍬' },
  { id: 'donut', name: 'DONUT', glyph: '🍩' },
  { id: 'apple', name: 'APPLE', glyph: '🍎' },
  { id: 'pretzel', name: 'PRETZEL', glyph: '🥨' },
  { id: 'choco', name: 'CHOCO', glyph: '🍫' }
];

const ORDER_LENGTH = 5;

function shuffled<T>(items: readonly T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function OrderedTap({ onComplete, onFail }: OrderedTapProps) {
  const [slots] = useState(() => shuffled(SNACKS));
  const [order] = useState(() => shuffled(SNACKS).slice(0, ORDER_LENGTH));
  const [loaded, setLoaded] = useState(0);
  const [wrongSlot, setWrongSlot] = useState<number | null>(null);
  const loadedRef = useRef(0);
  const doneRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;
  const onFailRef = useRef(onFail);
  onFailRef.current = onFail;
  const done = loaded >= ORDER_LENGTH;

  useEffect(() => {
    if (wrongSlot === null) return;
    const id = window.setTimeout(() => setWrongSlot(null), 1100);
    return () => window.clearTimeout(id);
  }, [wrongSlot]);

  const load = useCallback(
    (slot: number) => {
      if (doneRef.current) return;
      const snack = slots[slot];
      // An already loaded snack has left the tray, so it is not a mistake.
      if (order.slice(0, loadedRef.current).includes(snack)) return;
      if (snack !== order[loadedRef.current]) {
        sound.play('vote_tick_urgent');
        onFailRef.current();
        loadedRef.current = 0;
        setLoaded(0);
        setWrongSlot(slot);
        return;
      }
      sound.play('task_click');
      setWrongSlot(null);
      loadedRef.current += 1;
      setLoaded(loadedRef.current);
      if (loadedRef.current >= ORDER_LENGTH) {
        doneRef.current = true;
        onCompleteRef.current();
      }
    },
    [order, slots]
  );

  // Number keys 1-8 (captured so they never reach gameplay hotkeys)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const slot = '12345678'.indexOf(e.key);
      if (e.key.length !== 1 || slot < 0) return;
      e.preventDefault();
      e.stopPropagation();
      if (!e.repeat) load(slot);
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [load]);

  return (
    <div data-task="ordered_tap" className="space-y-3">
      {/* Restock slip */}
      <div className="rounded-lg border-2 border-amber-500/60 bg-amber-100 p-2.5 text-slate-900 shadow-md">
        <div className="flex items-center justify-between font-mono text-[10px] font-black tracking-wider">
          <span>RESTOCK SLIP: LEFT TO RIGHT</span>
          <span>
            {loaded}/{ORDER_LENGTH}
          </span>
        </div>
        <ol className="mt-1.5 grid grid-cols-5 gap-1.5">
          {order.map((snack, i) => {
            const isLoaded = i < loaded;
            const isNext = i === loaded;
            return (
              <li
                key={snack.id}
                data-order={snack.id}
                aria-current={isNext ? 'step' : undefined}
                className={`relative flex flex-col items-center rounded-md border-2 py-1 font-mono text-[9px] font-black ${
                  isLoaded
                    ? 'border-emerald-600 bg-emerald-200 line-through'
                    : isNext
                      ? 'border-slate-900 bg-white'
                      : 'border-dashed border-slate-400 bg-amber-50'
                }`}
              >
                <span className="text-xl leading-6">{snack.glyph}</span>
                {snack.name}
                {isLoaded && (
                  <Check className="absolute -top-1.5 -right-1.5 h-4 w-4 rounded-full bg-emerald-600 p-0.5 text-white" />
                )}
              </li>
            );
          })}
        </ol>
      </div>

      {/* Supply tray */}
      <div className="rounded-xl border-2 border-slate-700 bg-[#070C17] p-3 shadow-inner">
        <div
          role="status"
          className={`mb-2 flex items-center gap-1.5 font-mono text-[11px] font-black ${
            done ? 'text-emerald-300' : wrongSlot !== null ? 'text-rose-300' : 'text-cyan-200'
          }`}
        >
          <ShoppingBasket className="h-4 w-4" />
          {done
            ? 'MACHINE STOCKED ✓'
            : wrongSlot !== null
              ? `✕ ${slots[wrongSlot].name} WAS OUT OF ORDER. START OVER`
              : `LOAD NEXT: ${order[loaded].name}`}
        </div>
        <div className="grid grid-cols-4 gap-2">
          {slots.map((snack, i) => {
            const used = order.slice(0, loaded).includes(snack);
            return (
              <button
                key={snack.id}
                type="button"
                data-snack={snack.id}
                aria-label={`Slot ${i + 1}, ${snack.name.toLowerCase()}${used ? ', loaded' : ''}`}
                aria-disabled={used || done}
                onClick={() => load(i)}
                className={`relative flex h-[72px] touch-manipulation flex-col items-center justify-center rounded-lg border-2 font-mono transition select-none focus-visible:outline-2 focus-visible:outline-white active:scale-95 ${
                  wrongSlot === i
                    ? 'border-rose-400 bg-rose-500/30 text-rose-100'
                    : used
                      ? 'border-dashed border-slate-700 bg-slate-950 text-slate-500'
                      : 'border-slate-600 bg-slate-800 text-slate-100 hover:border-cyan-400'
                }`}
              >
                <span className="absolute top-0.5 left-1.5 text-[10px] font-black text-slate-400">{i + 1}</span>
                <span className="text-2xl leading-8">{used ? '✓' : snack.glyph}</span>
                <span className="text-[9.5px] font-black">{used ? 'LOADED' : snack.name}</span>
              </button>
            );
          })}
        </div>
      </div>
      <p className="text-center font-mono text-[10px] text-slate-400">Tap the snacks or press 1 to 8.</p>
    </div>
  );
}
