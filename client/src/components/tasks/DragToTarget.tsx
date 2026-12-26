import { useMemo, useRef, useState } from 'react';
import { Check, Sparkles } from 'lucide-react';
import { sound } from '../../audio/SoundEngine';

interface DragToTargetProps {
  variant: string;
  taskType?: string;
  onComplete: () => void;
  onFail: () => void;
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

const CARD_WIDTH_PX = 96;

export function DragToTarget({ variant, taskType, onComplete, onFail }: DragToTargetProps) {
  const [done, setDone] = useState(false);
  const doneRef = useRef(false);

  // Keycard Swipe tactile drag state
  const trackRef = useRef<HTMLDivElement | null>(null);
  const downMsRef = useRef<number>(0);
  const slideStartMsRef = useRef<number | null>(null);
  const grabOffsetXRef = useRef<number>(CARD_WIDTH_PX / 2);
  const [draggingCard, setDraggingCard] = useState(false);
  const [cardPct, setCardPct] = useState(0);
  const [swipeStatus, setSwipeStatus] = useState<{ text: string; tone: 'idle' | 'ok' | 'err' }>({
    text: 'GRAB & SWIPE BADGE STEADILY RIGHT →',
    tone: 'idle'
  });

  // Live SVG Wire Dragging state
  const wireBoxRef = useRef<SVGSVGElement | null>(null);
  const [matchedWires, setMatchedWires] = useState<string[]>([]);
  const [activeWire, setActiveWire] = useState<{ id: string; hex: string; startY: number; curX: number; curY: number } | null>(null);

  const rightSockets = useMemo(() => {
    const order = [...WIRES];
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = order[i];
      order[i] = order[j];
      order[j] = tmp;
    }
    return order.map((w, i) => ({ ...w, socketY: WIRES[i].y }));
  }, []);

  // Sort Mail physical drag-and-drop state
  const sortStageRef = useRef<HTMLDivElement | null>(null);
  const [sortIdx, setSortIdx] = useState(0);
  const [sortError, setSortError] = useState(false);
  const [dragEnv, setDragEnv] = useState<{ dx: number; dy: number; startX: number; startY: number } | null>(null);
  const [hoverBin, setHoverBin] = useState<'HR' | 'OPS' | 'SEC' | null>(null);

  // Clear Jam / Vent Debris physical drag-out state
  const clearStageRef = useRef<HTMLDivElement | null>(null);
  const [cleared, setCleared] = useState<number[]>([]);
  const [dragDebris, setDragDebris] = useState<{
    id: number;
    dx: number;
    dy: number;
    startX: number;
    startY: number;
  } | null>(null);

  const finish = () => {
    if (doneRef.current) return;
    doneRef.current = true;
    setDone(true);
    onComplete();
  };

  // =========================================================================
  // 1. KEYCARD SWIPE (Smooth 1:1 Grab Offset + Instant Right-Edge Sensor Read)
  // =========================================================================
  if (variant === 'swipe') {
    const computePct = (clientX: number): number => {
      const rect = trackRef.current?.getBoundingClientRect();
      if (!rect || rect.width <= CARD_WIDTH_PX + 8) return 0;
      const usable = rect.width - CARD_WIDTH_PX - 8;
      const leftPx = clientX - rect.left - 4 - grabOffsetXRef.current;
      return Math.max(0, Math.min(100, (leftPx / usable) * 100));
    };

    const evaluateRead = (pointerId: number, elapsedMs: number) => {
      if (trackRef.current?.hasPointerCapture(pointerId)) {
        trackRef.current.releasePointerCapture(pointerId);
      }
      setDraggingCard(false);
      slideStartMsRef.current = null;

      if (elapsedMs < 160) {
        sound.play('task_click');
        setCardPct(0);
        setSwipeStatus({ text: 'TOO FAST — SWIPE STEADILY', tone: 'err' });
        onFail();
      } else if (elapsedMs > 2000) {
        sound.play('task_click');
        setCardPct(0);
        setSwipeStatus({ text: 'TOO SLOW — SWIPE STEADILY', tone: 'err' });
        onFail();
      } else {
        sound.play('task_click');
        setCardPct(100);
        setSwipeStatus({ text: 'ACCEPTED — ACCESS GRANTED ✓', tone: 'ok' });
        finish();
      }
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
              if (!draggingCard || doneRef.current) return;
              const pct = computePct(e.clientX);
              if (slideStartMsRef.current === null && pct >= 12) {
                slideStartMsRef.current = performance.now();
                setSwipeStatus({ text: 'SWIPING...', tone: 'idle' });
              }
              setCardPct(pct);

              // Instant magnetic sensor read upon reaching right end!
              if (pct >= 92) {
                const startMs = slideStartMsRef.current ?? downMsRef.current;
                evaluateRead(e.pointerId, performance.now() - startMs);
              }
            }}
            onPointerUp={e => {
              if (!draggingCard || doneRef.current) return;
              const pct = computePct(e.clientX);
              if (pct >= 86) {
                const startMs = slideStartMsRef.current ?? downMsRef.current;
                evaluateRead(e.pointerId, performance.now() - startMs);
              } else {
                setDraggingCard(false);
                slideStartMsRef.current = null;
                sound.play('task_click');
                setCardPct(0);
                setSwipeStatus({ text: 'INCOMPLETE — SWIPE ALL THE WAY RIGHT', tone: 'err' });
              }
            }}
            onPointerCancel={() => {
              setDraggingCard(false);
              slideStartMsRef.current = null;
              if (!doneRef.current) setCardPct(0);
            }}
            className="relative mt-4 h-24 w-full touch-none overflow-hidden rounded-xl border-2 border-slate-700 bg-gradient-to-b from-slate-900 to-slate-950 p-1"
          >
            {/* Slot rail + live glowing progress trail */}
            <div className="absolute top-1/2 right-4 left-4 h-3.5 -translate-y-1/2 overflow-hidden rounded-full bg-black/80 shadow-inner">
              <div
                className={`h-full transition-colors ${
                  swipeStatus.tone === 'ok'
                    ? 'bg-emerald-400'
                    : swipeStatus.tone === 'err'
                      ? 'bg-rose-500/70'
                      : 'bg-cyan-400/70'
                }`}
                style={{ width: `${cardPct}%` }}
              />
            </div>

            {/* Right-end magnetic head sensor indicator */}
            <div className="pointer-events-none absolute top-2 right-2 bottom-2 w-3 rounded-md border border-emerald-400/50 bg-emerald-500/15" />

            <div className="pointer-events-none absolute top-1/2 right-7 -translate-y-1/2 font-mono text-[10px] font-bold tracking-widest text-slate-500">
              SWIPE →→→
            </div>

            {/* Draggable ID Card */}
            <div
              onPointerDown={e => {
                if (doneRef.current) return;
                e.preventDefault();
                const cardRect = e.currentTarget.getBoundingClientRect();
                grabOffsetXRef.current = Math.max(8, Math.min(CARD_WIDTH_PX - 8, e.clientX - cardRect.left));
                trackRef.current?.setPointerCapture(e.pointerId);
                sound.play('task_click');
                downMsRef.current = performance.now();
                slideStartMsRef.current = null;
                setDraggingCard(true);
                setSwipeStatus({ text: 'SLIDE STEADILY TO RIGHT SENSOR →', tone: 'idle' });
              }}
              style={{ left: `calc(4px + (100% - ${CARD_WIDTH_PX + 8}px) * ${(cardPct / 100).toFixed(4)})` }}
              className={`absolute top-2.5 flex h-[74px] w-24 cursor-grab flex-col justify-between rounded-lg border-2 border-cyan-300/90 bg-gradient-to-br from-slate-100 to-cyan-100 p-2 text-slate-900 shadow-xl active:cursor-grabbing ${
                draggingCard ? 'scale-[1.03]' : 'transition-[left] duration-200'
              }`}
            >
              <div className="h-2.5 w-full rounded-sm bg-slate-900" />
              <div>
                <div className="font-mono text-[9px] font-black tracking-tight text-cyan-800">
                  FLOOR 13 ID
                </div>
                <div className="font-mono text-[8px] font-bold text-slate-600">ACCESS BADGE</div>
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

    const hoveredSocketId = activeWire
      ? rightSockets.find(
          s =>
            s.id === activeWire.id &&
            activeWire.curX >= 304 &&
            activeWire.curX <= 385 &&
            Math.abs(activeWire.curY - s.socketY) <= 28
        )?.id ?? null
      : null;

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
              if (!activeWire || doneRef.current) return;
              const pt = toSvgCoords(e.clientX, e.clientY);
              setActiveWire(prev => (prev ? { ...prev, curX: pt.x, curY: pt.y } : null));
            }}
            onPointerUp={e => {
              if (!activeWire || doneRef.current) return;
              const pt = toSvgCoords(e.clientX, e.clientY);
              const target = rightSockets.find(
                s =>
                  s.id === activeWire.id &&
                  pt.x >= 304 &&
                  pt.x <= 385 &&
                  Math.abs(pt.y - s.socketY) <= 28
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
                    if (isMatched || doneRef.current) return;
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
              const isHovered = hoveredSocketId === s.id;
              return (
                <g key={s.id}>
                  {isHovered && (
                    <rect
                      x="316"
                      y={s.socketY - 20}
                      width="60"
                      height="40"
                      rx="9"
                      fill="none"
                      stroke="#ECFDF5"
                      strokeWidth="2.5"
                    />
                  )}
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
  // 3. SORT INCOMING MAIL (Physical Drag-and-Drop Envelopes into Chutes)
  // =========================================================================
  if (variant === 'sort') {
    const current = SORT_ITEMS[sortIdx];
    const chutes = [
      { bin: 'HR' as const, activeClass: 'border-sky-300 bg-sky-500/35 shadow-[0_0_18px_rgba(56,189,248,0.45)]', idleClass: 'border-sky-400/60 bg-sky-500/15 text-sky-200 hover:bg-sky-500/25' },
      { bin: 'OPS' as const, activeClass: 'border-amber-300 bg-amber-500/35 shadow-[0_0_18px_rgba(245,158,11,0.45)]', idleClass: 'border-amber-400/60 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25' },
      { bin: 'SEC' as const, activeClass: 'border-emerald-300 bg-emerald-500/35 shadow-[0_0_18px_rgba(16,185,129,0.45)]', idleClass: 'border-emerald-400/60 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25' }
    ];

    const submitBin = (bin: 'HR' | 'OPS' | 'SEC') => {
      if (doneRef.current || !current) return;
      sound.play('task_click');
      if (bin === current.bin) {
        setSortError(false);
        if (sortIdx + 1 >= SORT_ITEMS.length) finish();
        else setSortIdx(sortIdx + 1);
      } else {
        setSortError(true);
        onFail();
      }
    };

    const detectChuteAt = (clientX: number, clientY: number): 'HR' | 'OPS' | 'SEC' | null => {
      const rect = sortStageRef.current?.getBoundingClientRect();
      if (!rect) return null;
      const relY = (clientY - rect.top) / rect.height;
      if (relY < 0.5 || relY > 1.25) return null;
      const relX = (clientX - rect.left) / rect.width;
      if (relX < 0.333) return 'HR';
      if (relX < 0.666) return 'OPS';
      return 'SEC';
    };

    return (
      <div
        ref={sortStageRef}
        onPointerMove={e => {
          if (!dragEnv || doneRef.current) return;
          const dx = e.clientX - dragEnv.startX;
          const dy = e.clientY - dragEnv.startY;
          setDragEnv(prev => (prev ? { ...prev, dx, dy } : null));
          setHoverBin(detectChuteAt(e.clientX, e.clientY));
        }}
        onPointerUp={e => {
          if (!dragEnv || doneRef.current) return;
          const targetBin = detectChuteAt(e.clientX, e.clientY);
          setDragEnv(null);
          setHoverBin(null);
          if (targetBin) submitBin(targetBin);
        }}
        onPointerCancel={() => {
          setDragEnv(null);
          setHoverBin(null);
        }}
        className="touch-none select-none space-y-4"
      >
        <div
          className={`relative rounded-xl border-2 bg-[#0A101C] p-5 text-center transition ${
            sortError ? 'border-rose-500' : 'border-slate-700'
          }`}
        >
          {done || !current ? (
            <div className="inline-flex items-center gap-2 py-4 font-mono text-sm font-black text-emerald-300">
              <Sparkles className="h-4 w-4" />
              ALL DOSSIERS DISPATCHED ✓
            </div>
          ) : (
            <>
              <div className="font-mono text-[10px] font-bold tracking-widest text-slate-400">
                DRAG PACKET {sortIdx + 1} OF {SORT_ITEMS.length} INTO MATCHING CHUTE ↓
              </div>
              <div
                onPointerDown={e => {
                  if (doneRef.current) return;
                  e.preventDefault();
                  sortStageRef.current?.setPointerCapture(e.pointerId);
                  sound.play('task_click');
                  setSortError(false);
                  setDragEnv({ dx: 0, dy: 0, startX: e.clientX, startY: e.clientY });
                }}
                style={{
                  borderColor: current.color,
                  transform: dragEnv
                    ? `translate(${dragEnv.dx}px, ${dragEnv.dy}px) rotate(${Math.max(-14, Math.min(14, dragEnv.dx * 0.08))}deg) scale(1.06)`
                    : 'translate(0px, 0px)'
                }}
                className={`relative z-20 mx-auto mt-3 flex w-48 cursor-grab flex-col items-center rounded-xl border-2 bg-slate-900 px-4 py-3 shadow-2xl active:cursor-grabbing ${
                  dragEnv ? '' : 'transition-transform duration-200'
                }`}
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
          {chutes.map(chute => {
            const isHovered = hoverBin === chute.bin;
            return (
              <button
                key={chute.bin}
                type="button"
                disabled={done || !current}
                onClick={() => submitBin(chute.bin)}
                className={`rounded-xl border-2 py-4 font-mono text-xs font-black tracking-wider transition active:scale-95 disabled:opacity-40 ${
                  isHovered ? `${chute.activeClass} -translate-y-1 text-white` : chute.idleClass
                }`}
              >
                <div>CHUTE {chute.bin}</div>
                <div className="mt-0.5 text-[9px] font-bold opacity-75">
                  {isHovered ? 'DROP HERE!' : 'DROP / TAP'}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  // =========================================================================
  // 4. CLEAR JAM / CLEAN VENT FILTER (Physical Drag-Out into Disposal Chute)
  // =========================================================================
  const isVent = taskType === 'clean_vent_filter';
  const blocks = [
    { id: 0, label: isVent ? 'LINT CLUMP' : 'JAMMED PAGE A', x: 14, y: 18, rot: -7 },
    { id: 1, label: isVent ? 'DUST PACK' : 'CRUMPLED SHEET', x: 96, y: 68, rot: 6 },
    { id: 2, label: isVent ? 'FILTER DEBRIS' : 'STUCK TONER', x: 26, y: 112, rot: -4 }
  ];

  const clearBlock = (id: number) => {
    if (cleared.includes(id) || doneRef.current) return;
    sound.play('task_click');
    const next = [...cleared, id];
    setCleared(next);
    if (next.length >= blocks.length) finish();
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between font-mono text-[11px] text-slate-300">
        <span>{isVent ? 'DRAG DEBRIS RIGHT INTO DISPOSAL CHUTE →' : 'YANK JAMMED SHEETS RIGHT TO CLEAR →'}</span>
        <span className="font-black text-emerald-300">
          {cleared.length}/{blocks.length} CLEAR
        </span>
      </div>

      <div
        ref={clearStageRef}
        onPointerMove={e => {
          if (!dragDebris || doneRef.current) return;
          const dx = e.clientX - dragDebris.startX;
          const dy = e.clientY - dragDebris.startY;
          setDragDebris(prev => (prev ? { ...prev, dx, dy } : null));
          const rect = clearStageRef.current?.getBoundingClientRect();
          if (rect && e.clientX > rect.left + rect.width * 0.62) {
            const id = dragDebris.id;
            setDragDebris(null);
            clearBlock(id);
          }
        }}
        onPointerUp={e => {
          if (!dragDebris || doneRef.current) return;
          const rect = clearStageRef.current?.getBoundingClientRect();
          const id = dragDebris.id;
          setDragDebris(null);
          if (rect && e.clientX > rect.left + rect.width * 0.58) {
            clearBlock(id);
          }
        }}
        onPointerCancel={() => setDragDebris(null)}
        className="relative flex h-44 touch-none select-none overflow-hidden rounded-xl border-2 border-slate-700 bg-[#090F1B] shadow-inner"
      >
        {/* Left intake / roller chamber (no overflow-hidden so dragged items glide cleanly into disposal chute!) */}
        <div className="relative flex-1 p-3">
          {/* Spinning vent blades or printer roller bars */}
          {isVent ? (
            <div
              style={{
                animationDuration: `${Math.max(0.5, 4.2 - cleared.length * 1.2)}s`
              }}
              className="pointer-events-none absolute top-1/2 left-1/2 h-32 w-32 -translate-x-1/2 -translate-y-1/2 animate-spin opacity-20"
            >
              <div className="absolute top-1/2 left-0 h-3 w-full -translate-y-1/2 rounded-full bg-cyan-300" />
              <div className="absolute top-0 left-1/2 h-full w-3 -translate-x-1/2 rounded-full bg-cyan-300" />
            </div>
          ) : (
            <div className="pointer-events-none absolute inset-3 flex flex-col justify-between opacity-25">
              {Array.from({ length: 5 }, (_, i) => (
                <div key={i} className="h-2 w-full rounded bg-slate-500" />
              ))}
            </div>
          )}

          {/* Draggable debris / jammed paper items */}
          {blocks.map(b => {
            const isClear = cleared.includes(b.id);
            if (isClear) return null;
            const isDraggingThis = dragDebris?.id === b.id;
            const tx = isDraggingThis ? dragDebris.dx : 0;
            const ty = isDraggingThis ? dragDebris.dy : 0;
            return (
              <div
                key={b.id}
                onPointerDown={e => {
                  if (doneRef.current) return;
                  e.preventDefault();
                  clearStageRef.current?.setPointerCapture(e.pointerId);
                  sound.play('task_click');
                  setDragDebris({ id: b.id, dx: 0, dy: 0, startX: e.clientX, startY: e.clientY });
                }}
                style={{
                  left: b.x,
                  top: b.y,
                  transform: `translate(${tx}px, ${ty}px) rotate(${b.rot + (isDraggingThis ? tx * 0.08 : 0)}deg) ${
                    isDraggingThis ? 'scale(1.08)' : ''
                  }`
                }}
                className={`absolute z-20 flex w-28 cursor-grab items-center justify-center rounded-xl border-2 px-2.5 py-3 text-center font-mono text-[10px] font-black shadow-xl active:cursor-grabbing ${
                  isVent
                    ? 'border-slate-400 bg-slate-700/95 text-slate-100 hover:border-cyan-300'
                    : 'border-amber-300 bg-slate-100 text-slate-900 hover:border-amber-500'
                }`}
              >
                {b.label}
              </div>
            );
          })}

          {cleared.length >= blocks.length && (
            <div className="flex h-full items-center justify-center font-mono text-xs font-black text-emerald-300">
              <Check className="mr-1.5 h-5 w-5" />
              {isVent ? 'AIRFLOW RESTORED ✓' : 'ROLLERS CLEARED ✓'}
            </div>
          )}
        </div>

        {/* Right disposal suction chute */}
        <div
          className={`flex w-28 flex-col items-center justify-center border-l-2 border-dashed px-2 text-center transition ${
            dragDebris
              ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
              : 'border-slate-700 bg-slate-950/80 text-slate-400'
          }`}
        >
          <span className="font-mono text-[10px] font-black tracking-wider">
            {dragDebris ? 'DROP HERE!' : 'DISPOSAL CHUTE'}
          </span>
          <span className="mt-1 font-mono text-lg font-black">→</span>
        </div>
      </div>
    </div>
  );
}
