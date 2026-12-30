import { useRef, useState } from 'react';
import { Check, Sparkles } from 'lucide-react';
import { sound } from '../../audio/SoundEngine';

interface DragToTargetProps {
  variant: string;
  onComplete: () => void;
  onFail: () => void;
}

const SORT_ITEMS = [
  { id: 'hr', label: 'HR DOSSIER', sub: 'CONFIDENTIAL', bin: 'HR', color: '#38BDF8' },
  { id: 'ops', label: 'OPS MEMO', sub: 'FLOOR 13', bin: 'OPS', color: '#F59E0B' },
  { id: 'sec', label: 'SEC AUDIT', sub: 'PRIORITY', bin: 'SEC', color: '#10B981' }
] as const;

export function DragToTarget({ variant, onComplete, onFail }: DragToTargetProps) {
  const [done, setDone] = useState(false);
  const doneRef = useRef(false);

  // Sort Mail physical drag-and-drop state
  const sortStageRef = useRef<HTMLDivElement | null>(null);
  const [sortIdx, setSortIdx] = useState(0);
  const [sortError, setSortError] = useState(false);
  const [dragEnv, setDragEnv] = useState<{ dx: number; dy: number; startX: number; startY: number } | null>(null);
  const [hoverBin, setHoverBin] = useState<'HR' | 'OPS' | 'SEC' | null>(null);

  // Printer jam drag-out state
  const clearStageRef = useRef<HTMLDivElement | null>(null);
  const [cleared, setCleared] = useState<number[]>([]);
  const [dragSheet, setDragSheet] = useState<{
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
  // 1. SORT INCOMING MAIL (Physical Drag-and-Drop Envelopes into Chutes)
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
  // 2. CLEAR PRINTER JAM (Physical Drag-Out into Disposal Chute)
  // =========================================================================
  const blocks = [
    { id: 0, label: 'JAMMED PAGE A', x: 14, y: 18, rot: -7 },
    { id: 1, label: 'CRUMPLED SHEET', x: 96, y: 68, rot: 6 },
    { id: 2, label: 'STUCK TONER', x: 26, y: 112, rot: -4 }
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
        <span>YANK JAMMED SHEETS RIGHT TO CLEAR →</span>
        <span className="font-black text-emerald-300">
          {cleared.length}/{blocks.length} CLEAR
        </span>
      </div>

      <div
        ref={clearStageRef}
        onPointerMove={e => {
          if (!dragSheet || doneRef.current) return;
          const dx = e.clientX - dragSheet.startX;
          const dy = e.clientY - dragSheet.startY;
          setDragSheet(prev => (prev ? { ...prev, dx, dy } : null));
          const rect = clearStageRef.current?.getBoundingClientRect();
          if (rect && e.clientX > rect.left + rect.width * 0.62) {
            const id = dragSheet.id;
            setDragSheet(null);
            clearBlock(id);
          }
        }}
        onPointerUp={e => {
          if (!dragSheet || doneRef.current) return;
          const rect = clearStageRef.current?.getBoundingClientRect();
          const id = dragSheet.id;
          setDragSheet(null);
          if (rect && e.clientX > rect.left + rect.width * 0.58) {
            clearBlock(id);
          }
        }}
        onPointerCancel={() => setDragSheet(null)}
        className="relative flex h-44 touch-none select-none overflow-hidden rounded-xl border-2 border-slate-700 bg-[#090F1B] shadow-inner"
      >
        {/* Left intake / roller chamber (no overflow-hidden so dragged items glide cleanly into disposal chute!) */}
        <div className="relative flex-1 p-3">
          {/* Printer roller bars */}
          <div className="pointer-events-none absolute inset-3 flex flex-col justify-between opacity-25">
            {Array.from({ length: 5 }, (_, i) => (
              <div key={i} className="h-2 w-full rounded bg-slate-500" />
            ))}
          </div>

          {/* Draggable jammed paper items */}
          {blocks.map(b => {
            const isClear = cleared.includes(b.id);
            if (isClear) return null;
            const isDraggingThis = dragSheet?.id === b.id;
            const tx = isDraggingThis ? dragSheet.dx : 0;
            const ty = isDraggingThis ? dragSheet.dy : 0;
            return (
              <div
                key={b.id}
                onPointerDown={e => {
                  if (doneRef.current) return;
                  e.preventDefault();
                  clearStageRef.current?.setPointerCapture(e.pointerId);
                  sound.play('task_click');
                  setDragSheet({ id: b.id, dx: 0, dy: 0, startX: e.clientX, startY: e.clientY });
                }}
                style={{
                  left: b.x,
                  top: b.y,
                  transform: `translate(${tx}px, ${ty}px) rotate(${b.rot + (isDraggingThis ? tx * 0.08 : 0)}deg) ${
                    isDraggingThis ? 'scale(1.08)' : ''
                  }`
                }}
                className="absolute z-20 flex w-28 cursor-grab items-center justify-center rounded-xl border-2 border-amber-300 bg-slate-100 px-2.5 py-3 text-center font-mono text-[10px] font-black text-slate-900 shadow-xl hover:border-amber-500 active:cursor-grabbing"
              >
                {b.label}
              </div>
            );
          })}

          {cleared.length >= blocks.length && (
            <div className="flex h-full items-center justify-center font-mono text-xs font-black text-emerald-300">
              <Check className="mr-1.5 h-5 w-5" />
              ROLLERS CLEARED ✓
            </div>
          )}
        </div>

        {/* Right disposal suction chute */}
        <div
          className={`flex w-28 flex-col items-center justify-center border-l-2 border-dashed px-2 text-center transition ${
            dragSheet
              ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
              : 'border-slate-700 bg-slate-950/80 text-slate-400'
          }`}
        >
          <span className="font-mono text-[10px] font-black tracking-wider">
            {dragSheet ? 'DROP HERE!' : 'DISPOSAL CHUTE'}
          </span>
          <span className="mt-1 font-mono text-lg font-black">→</span>
        </div>
      </div>
    </div>
  );
}
