import { useMemo, useRef, useState } from 'react';
import { Check, Sparkles } from 'lucide-react';
import { sound } from '../../audio/SoundEngine';

interface DragToTargetProps {
  variant: string;
  taskType?: string;
  onComplete: () => void;
}

const WIRES = [
  { id: 'cyan', label: 'DATA', hex: '#06B6D4', y: 42 },
  { id: 'amber', label: 'PWR', hex: '#F59E0B', y: 98 },
  { id: 'rose', label: 'SYNC', hex: '#F43F5E', y: 154 },
  { id: 'emerald', label: 'GND', hex: '#10B981', y: 210 }
] as const;

const SORT_ITEMS = [
  { id: 'hr', label: 'HR DOSSIER', sub: 'CONFIDENTIAL', bin: 'HR', color: '#38BDF8' },
  { id: 'ops', label: 'OPS MEMO', sub: 'FLOOR 13', bin: 'OPS', color: '#F59E0B' },
  { id: 'sec', label: 'SEC AUDIT', sub: 'PRIORITY', bin: 'SEC', color: '#10B981' }
] as const;

export function DragToTarget({ variant, taskType, onComplete }: DragToTargetProps) {
  const [done, setDone] = useState(false);

  // Keycard Swipe tactile drag state
  const trackRef = useRef<HTMLDivElement | null>(null);
  const swipeStartMsRef = useRef<number>(0);
  const [draggingCard, setDraggingCard] = useState(false);
  const [cardPct, setCardPct] = useState(0);
  const [swipeStatus, setSwipeStatus] = useState<{ text: string; tone: 'idle' | 'ok' | 'err' }>({
    text: 'DRAG BADGE STEADILY ACROSS READER',
    tone: 'idle'
  });

  // Live SVG Wire Dragging state
  const wireBoxRef = useRef<SVGSVGElement | null>(null);
  const [matchedWires, setMatchedWires] = useState<string[]>([]);
  const [activeWire, setActiveWire] = useState<{ id: string; hex: string; startY: number; curX: number; curY: number } | null>(null);

  const rightSockets = useMemo(() => {
    const order = [WIRES[2], WIRES[0], WIRES[3], WIRES[1]];
    return order.map((w, i) => ({ ...w, socketY: WIRES[i].y }));
  }, []);

  // Sort Mail state
  const [sortIdx, setSortIdx] = useState(0);
  const [sortError, setSortError] = useState(false);

  // Clear Jam / Vent Debris state
  const [cleared, setCleared] = useState<number[]>([]);

  const finish = () => {
    if (done) return;
    setDone(true);
    onComplete();
  };

  // =========================================================================
  // 1. KEYCARD SWIPE (Tactile Draggable Employee ID Badge)
  // =========================================================================
  if (variant === 'swipe') {
    const computePct = (clientX: number): number => {
      const rect = trackRef.current?.getBoundingClientRect();
      if (!rect || rect.width <= 96) return 0;
      const usable = rect.width - 96;
      return Math.max(0, Math.min(100, ((clientX - rect.left - 48) / usable) * 100));
    };

    return (
      <div className="space-y-4">
        {/* Metallic Reader Housing */}
        <div className="rounded-xl border-2 border-slate-700 bg-[#0A101D] p-3 shadow-inner">
          <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950 px-3 py-2">
            <span
              className={`font-mono text-[11px] font-black tracking-wider ${
                swipeStatus.tone === 'ok'
                  ? 'text-emerald-300'
                  : swipeStatus.tone === 'err'
                    ? 'text-rose-300'
                    : 'text-amber-200'
              }`}
            >
              {swipeStatus.text}
            </span>
            <div className="flex items-center gap-1.5">
              <span
                className={`h-3 w-3 rounded-full ${
                  swipeStatus.tone === 'err'
                    ? 'bg-rose-500 shadow-[0_0_10px_#F43F5E]'
                    : 'bg-rose-950'
                }`}
              />
              <span
                className={`h-3 w-3 rounded-full ${
                  swipeStatus.tone === 'ok'
                    ? 'bg-emerald-400 shadow-[0_0_10px_#34D399]'
                    : 'bg-emerald-950'
                }`}
              />
            </div>
          </div>

          {/* Magnetic Card Track */}
          <div
            ref={trackRef}
            onPointerMove={e => {
              if (!draggingCard || done) return;
              setCardPct(computePct(e.clientX));
            }}
            onPointerUp={e => {
              if (!draggingCard || done) return;
              setDraggingCard(false);
              const pct = computePct(e.clientX);
              const elapsed = performance.now() - swipeStartMsRef.current;
              if (pct < 88) {
                sound.play('task_click');
                setCardPct(0);
                setSwipeStatus({ text: 'BAD READ — SWIPE ALL THE WAY RIGHT', tone: 'err' });
              } else if (elapsed < 220) {
                sound.play('task_click');
                setCardPct(0);
                setSwipeStatus({ text: 'TOO FAST! SWIPE STEADILY', tone: 'err' });
              } else if (elapsed > 2200) {
                sound.play('task_click');
                setCardPct(0);
                setSwipeStatus({ text: 'TOO SLOW! TRY AGAIN', tone: 'err' });
              } else {
                sound.play('task_click');
                setCardPct(100);
                setSwipeStatus({ text: 'ACCEPTED — ACCESS GRANTED ✓', tone: 'ok' });
                finish();
              }
            }}
            onPointerCancel={() => {
              setDraggingCard(false);
              if (!done) setCardPct(0);
            }}
            className="relative mt-4 h-24 w-full touch-none overflow-hidden rounded-xl border-2 border-slate-700 bg-gradient-to-b from-slate-900 to-slate-950 p-2"
          >
            {/* Slot rail */}
            <div className="absolute top-1/2 right-4 left-4 h-3 -translate-y-1/2 rounded-full bg-black/80 shadow-inner" />
            <div className="pointer-events-none absolute top-1/2 right-6 -translate-y-1/2 font-mono text-[10px] font-bold tracking-widest text-slate-600">
              SWIPE →→→
            </div>

            {/* Draggable ID Card */}
            <div
              onPointerDown={e => {
                if (done) return;
                e.preventDefault();
                trackRef.current?.setPointerCapture(e.pointerId);
                sound.play('task_click');
                swipeStartMsRef.current = performance.now();
                setDraggingCard(true);
                setSwipeStatus({ text: 'READING MAGNETIC STRIPE...', tone: 'idle' });
              }}
              style={{ left: `calc(${cardPct}% - ${cardPct * 0.96}px)` }}
              className={`absolute top-2.5 flex h-[74px] w-24 cursor-grab flex-col justify-between rounded-lg border-2 border-cyan-300/80 bg-gradient-to-br from-slate-100 to-cyan-100 p-2 text-slate-900 shadow-xl active:cursor-grabbing ${
                draggingCard ? 'scale-105' : 'transition-[left] duration-200'
              }`}
            >
              <div className="h-2.5 w-full rounded-sm bg-slate-900" />
              <div>
                <div className="font-mono text-[9px] font-black tracking-tight text-cyan-800">
                  FLOOR 13 ID
                </div>
                <div className="font-mono text-[8px] font-bold text-slate-600">SHIFT-BOT</div>
              </div>
              <div className="h-1.5 w-10 rounded bg-cyan-500" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // 2. PATCH WALL CABLES (Live Draggable Glowing SVG Bezier Wires)
  // =========================================================================
  if (variant === 'wires') {
    const toSvgCoords = (clientX: number, clientY: number) => {
      const rect = wireBoxRef.current?.getBoundingClientRect();
      if (!rect) return { x: 0, y: 0 };
      return {
        x: ((clientX - rect.left) / rect.width) * 380,
        y: ((clientY - rect.top) / rect.height) * 252
      };
    };

    return (
      <div className="space-y-2.5">
        <p className="text-center font-mono text-[11px] text-slate-300">
          Drag each colored cable to its matching socket on the right ({matchedWires.length}/{WIRES.length}).
        </p>
        <div className="overflow-hidden rounded-xl border-2 border-slate-700 bg-[#0A101C] p-2 shadow-inner">
          <svg
            ref={wireBoxRef}
            viewBox="0 0 380 252"
            onPointerMove={e => {
              if (!activeWire || done) return;
              const pt = toSvgCoords(e.clientX, e.clientY);
              setActiveWire(prev => (prev ? { ...prev, curX: pt.x, curY: pt.y } : null));
            }}
            onPointerUp={e => {
              if (!activeWire || done) return;
              const pt = toSvgCoords(e.clientX, e.clientY);
              const target = rightSockets.find(
                s => s.id === activeWire.id && Math.hypot(pt.x - 336, pt.y - s.socketY) <= 36
              );
              if (target) {
                sound.play('task_click');
                const next = [...matchedWires, target.id];
                setMatchedWires(next);
                if (next.length === WIRES.length) finish();
              }
              setActiveWire(null);
            }}
            onPointerCancel={() => setActiveWire(null)}
            className="h-56 w-full touch-none select-none"
          >
            {/* Panel background details */}
            <rect x="0" y="0" width="380" height="252" fill="#0B1120" rx="8" />
            <rect x="64" y="14" width="252" height="224" fill="#070B14" stroke="#1E293B" strokeWidth="2" rx="6" />

            {/* Connected permanent Bezier cables */}
            {matchedWires.map(id => {
              const left = WIRES.find(w => w.id === id)!;
              const right = rightSockets.find(s => s.id === id)!;
              return (
                <g key={id}>
                  <path
                    d={`M 54 ${left.y} C 160 ${left.y}, 220 ${right.socketY}, 326 ${right.socketY}`}
                    fill="none"
                    stroke={left.hex}
                    strokeWidth="10"
                    strokeLinecap="round"
                  />
                  <path
                    d={`M 54 ${left.y} C 160 ${left.y}, 220 ${right.socketY}, 326 ${right.socketY}`}
                    fill="none"
                    stroke="rgba(255,255,255,0.35)"
                    strokeWidth="3"
                    strokeLinecap="round"
                  />
                </g>
              );
            })}

            {/* Live dragged wire */}
            {activeWire && (
              <path
                d={`M 54 ${activeWire.startY} C ${54 + (activeWire.curX - 54) * 0.5} ${activeWire.startY}, ${activeWire.curX - (activeWire.curX - 54) * 0.4} ${activeWire.curY}, ${activeWire.curX} ${activeWire.curY}`}
                fill="none"
                stroke={activeWire.hex}
                strokeWidth="10"
                strokeLinecap="round"
              />
            )}

            {/* Left Plug Terminals */}
            {WIRES.map(w => {
              const isMatched = matchedWires.includes(w.id);
              return (
                <g
                  key={w.id}
                  onPointerDown={e => {
                    if (isMatched || done) return;
                    e.preventDefault();
                    wireBoxRef.current?.setPointerCapture(e.pointerId);
                    sound.play('task_click');
                    const pt = toSvgCoords(e.clientX, e.clientY);
                    setActiveWire({ id: w.id, hex: w.hex, startY: w.y, curX: pt.x, curY: pt.y });
                  }}
                  className={isMatched ? 'opacity-70' : 'cursor-grab'}
                >
                  <rect x="8" y={w.y - 16} width="46" height="32" rx="6" fill={w.hex} stroke="#0B0F19" strokeWidth="3" />
                  <rect x="46" y={w.y - 7} width="14" height="14" rx="3" fill="#CBD5E1" stroke="#0B0F19" strokeWidth="2" />
                  <text x="27" y={w.y + 4} textAnchor="middle" fill="#0B0F19" fontSize="9.5" fontWeight="900" fontFamily="monospace">
                    {w.label}
                  </text>
                </g>
              );
            })}

            {/* Right Target Sockets */}
            {rightSockets.map(s => {
              const isMatched = matchedWires.includes(s.id);
              return (
                <g key={s.id}>
                  <rect x="320" y={s.socketY - 7} width="14" height="14" rx="3" fill={isMatched ? '#34D399' : '#64748B'} stroke="#0B0F19" strokeWidth="2" />
                  <rect x="326" y={s.socketY - 16} width="46" height="32" rx="6" fill={s.hex} stroke="#0B0F19" strokeWidth="3" />
                  <circle cx="350" cy={s.socketY} r="6" fill={isMatched ? '#ECFDF5' : '#0B0F19'} />
                </g>
              );
            })}
          </svg>
        </div>
      </div>
    );
  }

  // =========================================================================
  // 3. SORT INCOMING MAIL (Illustrated Dossier Chutes)
  // =========================================================================
  if (variant === 'sort') {
    const current = SORT_ITEMS[sortIdx];
    return (
      <div className="space-y-4">
        <div
          className={`rounded-xl border-2 bg-[#0A101C] p-5 text-center transition ${
            sortError ? 'border-rose-500' : 'border-slate-700'
          }`}
        >
          {done || !current ? (
            <div className="inline-flex items-center gap-2 font-mono text-sm font-black text-emerald-300">
              <Sparkles className="h-4 w-4" />
              ALL DOSSIERS DISPATCHED ✓
            </div>
          ) : (
            <>
              <div className="font-mono text-[10px] font-bold tracking-widest text-slate-400">
                PACKET {sortIdx + 1} OF {SORT_ITEMS.length}
              </div>
              <div
                className="mx-auto mt-3 flex w-48 flex-col items-center rounded-xl border-2 bg-slate-900 px-4 py-3 shadow-xl"
                style={{ borderColor: current.color }}
              >
                <span
                  className="rounded px-2 py-0.5 font-mono text-[10px] font-black text-slate-950"
                  style={{ backgroundColor: current.color }}
                >
                  DEPT: {current.bin}
                </span>
                <span className="mt-1.5 font-mono text-sm font-black text-white">
                  {current.label}
                </span>
                <span className="font-mono text-[9.5px] text-slate-400">{current.sub}</span>
              </div>
            </>
          )}
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          {(
            [
              { bin: 'HR', color: 'border-sky-400/60 bg-sky-500/15 text-sky-200 hover:bg-sky-500/30' },
              { bin: 'OPS', color: 'border-amber-400/60 bg-amber-500/15 text-amber-200 hover:bg-amber-500/30' },
              { bin: 'SEC', color: 'border-emerald-400/60 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/30' }
            ] as const
          ).map(chute => (
            <button
              key={chute.bin}
              type="button"
              disabled={done || !current}
              onClick={() => {
                sound.play('task_click');
                if (current && chute.bin === current.bin) {
                  setSortError(false);
                  if (sortIdx + 1 >= SORT_ITEMS.length) finish();
                  else setSortIdx(sortIdx + 1);
                } else {
                  setSortError(true);
                }
              }}
              className={`rounded-xl border-2 py-3.5 font-mono text-xs font-black tracking-wider transition active:scale-95 disabled:opacity-40 ${chute.color}`}
            >
              CHUTE {chute.bin}
            </button>
          ))}
        </div>
      </div>
    );
  }

  // =========================================================================
  // 4. CLEAR JAM / CLEAN VENT FILTER (Visual Illustrated Tray / Grate)
  // =========================================================================
  const isVent = taskType === 'clean_vent_filter';
  const blocks = [
    { id: 0, label: isVent ? 'LINT CLUMP' : 'JAMMED PAGE A', rot: '-6deg' },
    { id: 1, label: isVent ? 'DUST PACK' : 'CRUMPLED SHEET', rot: '5deg' },
    { id: 2, label: isVent ? 'FILTER DEBRIS' : 'STUCK TONER', rot: '-3deg' }
  ];

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between font-mono text-[11px] text-slate-300">
        <span>{isVent ? 'YANK DEBRIS FROM INTAKE FAN' : 'PULL JAMMED SHEETS FROM ROLLERS'}</span>
        <span className="font-black text-emerald-300">
          {cleared.length}/{blocks.length} CLEAR
        </span>
      </div>

      <div className="relative rounded-xl border-2 border-slate-700 bg-[#090F1B] p-4 shadow-inner">
        {/* Background vent louvers / printer rollers */}
        <div className="pointer-events-none absolute inset-3 flex flex-col justify-between opacity-25">
          {Array.from({ length: 5 }, (_, i) => (
            <div key={i} className="h-1.5 w-full rounded bg-slate-500" />
          ))}
        </div>

        <div className="relative grid grid-cols-3 gap-3">
          {blocks.map(b => {
            const isClear = cleared.includes(b.id);
            return (
              <button
                key={b.id}
                type="button"
                disabled={isClear || done}
                onClick={() => {
                  sound.play('task_click');
                  const next = [...cleared, b.id];
                  setCleared(next);
                  if (next.length >= blocks.length) finish();
                }}
                style={{ transform: isClear ? 'scale(0.92)' : `rotate(${b.rot})` }}
                className={`flex h-24 flex-col items-center justify-center rounded-xl border-2 p-2 text-center font-mono text-[10.5px] font-black shadow-lg transition ${
                  isClear
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                    : isVent
                      ? 'border-slate-400 bg-slate-700/90 text-slate-100 hover:-translate-y-1 hover:border-cyan-300'
                      : 'border-amber-200 bg-slate-100 text-slate-900 hover:-translate-y-1 hover:border-amber-400'
                }`}
              >
                {isClear ? <Check className="h-6 w-6" /> : b.label}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
