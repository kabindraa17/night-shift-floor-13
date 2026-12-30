import { useEffect, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import { sound } from '../../audio/SoundEngine';
import { BATH_NAMES, judgeLift, makeBaths } from './puzzles/filmBaths';

interface DarkroomProps {
  onComplete: () => void;
  onFail: () => void;
}

type FilmPhase = 'ready' | 'dipped' | 'ruined' | 'done';

const RUINED_MS = 1100;

/** Who is in the photo: nobody, someone at the far end of the hall, or someone right in front of the camera. */
type Visitor = 'none' | 'far' | 'near';

const VISITOR_AT = { far: { y: 80, scale: 0.5 }, near: { y: 112, scale: 0.95 } } as const;

const PHOTO_LABEL: Record<Visitor, string> = {
  none: 'A photo of the empty hall',
  far: 'A photo of the hall. A tall man stands at the far end',
  near: 'A photo of the hall. A tall man with no face stands right in front of the camera'
};

function NightPhoto({ strength, visitor }: { strength: number; visitor: Visitor }) {
  const figure = visitor === 'none' ? null : VISITOR_AT[visitor];
  return (
    <svg
      viewBox="0 0 200 120"
      role="img"
      aria-label={PHOTO_LABEL[visitor]}
      className="block w-full rounded-sm border-4 border-[#F5E9DC] bg-[#F5E9DC]"
    >
      <g opacity={strength}>
        <rect width="200" height="120" fill="#2B2320" />
        <path d="M0 0 L78 38 V76 L0 120 Z" fill="#4A3D37" />
        <path d="M200 0 L122 38 V76 L200 120 Z" fill="#40342F" />
        <path d="M0 120 L78 76 H122 L200 120 Z" fill="#6B5A50" />
        <rect x="78" y="38" width="44" height="38" fill="#8D7A6C" />
        <path d="M92 44 H108 V76 H92 Z" fill="#1A1412" />
        <path d="M20 26 L42 36 V98 L20 111 Z M180 26 L158 36 V98 L180 111 Z" fill="#1F1815" />
        <path d="M80 6 H120 L114 13 H86 Z" fill="#F3E6D6" />
        {figure && (
          <g transform={`translate(100 ${figure.y}) scale(${figure.scale})`}>
            <path d="M-5 0 L-4 -36 H4 L5 0 Z" fill="#060403" />
            <path d="M-13 -66 Q0 -74 13 -66 L9 -30 H-9 Z" fill="#060403" />
            <path d="M-12 -64 Q-20 -40 -16 -18 M12 -64 Q20 -40 16 -18" fill="none" stroke="#060403" strokeWidth="5" strokeLinecap="round" />
            <path d="M-3 -68 H3 L0 -52 Z" fill="#EFE3D6" />
            <ellipse cy="-81" rx="7.5" ry="10.5" fill="#F7EFE6" stroke="#060403" strokeWidth="2" />
          </g>
        )}
      </g>
    </svg>
  );
}

export function Darkroom({ onComplete, onFail }: DarkroomProps) {
  const [baths] = useState(() => makeBaths());
  const [bath, setBath] = useState(0);
  const [phase, setPhase] = useState<FilmPhase>('ready');
  const [ruin, setRuin] = useState<'pale' | 'dark'>('dark');
  const [soakMs, setSoakMs] = useState(0);
  const dippedAtRef = useRef(0);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;
  const onFailRef = useRef(onFail);
  onFailRef.current = onFail;

  const cur = baths[bath];
  const done = phase === 'done';
  const liftNow = phase === 'dipped' && judgeLift(cur, soakMs) === 'good';

  const spoil = (how: 'pale' | 'dark') => {
    sound.play('vote_tick_urgent');
    setRuin(how);
    setPhase('ruined');
    onFailRef.current();
  };
  const spoilRef = useRef(spoil);
  spoilRef.current = spoil;

  useEffect(() => {
    if (phase !== 'dipped') return;
    let chimed = false;
    let raf = requestAnimationFrame(function frame() {
      const ms = performance.now() - dippedAtRef.current;
      setSoakMs(ms);
      const state = judgeLift(cur, ms);
      if (state === 'dark') {
        spoilRef.current('dark');
        return;
      }
      if (state === 'good' && !chimed) {
        chimed = true;
        sound.play('vote_tick');
      }
      raf = requestAnimationFrame(frame);
    });
    return () => cancelAnimationFrame(raf);
  }, [phase, cur]);

  // A spoiled print only repeats the bath it was in
  useEffect(() => {
    if (phase !== 'ruined') return;
    const id = window.setTimeout(() => {
      setSoakMs(0);
      setPhase('ready');
    }, RUINED_MS);
    return () => window.clearTimeout(id);
  }, [phase]);

  const act = () => {
    if (phase === 'ready') {
      sound.play('task_click');
      dippedAtRef.current = performance.now();
      setSoakMs(0);
      setPhase('dipped');
      return;
    }
    if (phase !== 'dipped') return;
    const verdict = judgeLift(cur, performance.now() - dippedAtRef.current);
    if (verdict !== 'good') {
      spoil(verdict);
      return;
    }
    sound.play('task_click');
    if (bath + 1 < baths.length) {
      setBath(bath + 1);
      setSoakMs(0);
      setPhase('ready');
      return;
    }
    setPhase('done');
    onCompleteRef.current();
  };

  const name = BATH_NAMES[bath];
  const soak = Math.min(1, soakMs / cur.ruinedMs);
  const readyPct = (cur.readyMs / cur.ruinedMs) * 100;
  // The first bath brings the picture up. The other two only have to keep it.
  const strength = done || bath > 0 ? 1 : Math.min(1, soakMs / cur.readyMs) * 0.95 + 0.05;
  // He steps closer while the print is in the bath, and nobody sees him move
  const visitor: Visitor = done || (bath === 2 && liftNow) ? 'near' : bath === 2 || (bath === 1 && liftNow) ? 'far' : 'none';
  const status = done
    ? 'PHOTO DEVELOPED ✓'
    : phase === 'ruined'
      ? ruin === 'pale'
        ? '✕ TOO EARLY. DO THIS BATH AGAIN'
        : '✕ TOO LATE. DO THIS BATH AGAIN'
      : liftNow
        ? 'LIFT IT OUT NOW!'
        : phase === 'dipped'
          ? 'WAIT FOR THE MARK...'
          : `READY FOR BATH ${bath + 1} OF 3`;

  return (
    <div data-task="darkroom" data-phase={phase} data-bath={bath} data-lift={liftNow} className="space-y-3">
      <div className="rounded-xl border-2 border-red-900 bg-gradient-to-b from-[#5A1013] to-[#22070A] p-3 shadow-inner">
        <ol className="grid grid-cols-3 gap-2">
          {BATH_NAMES.map((label, i) => {
            const isDone = done || i < bath;
            const isNow = !done && i === bath;
            return (
              <li
                key={label}
                aria-current={isNow ? 'step' : undefined}
                className={`flex items-center justify-center gap-1 rounded-md border-2 py-1 font-mono text-[10.5px] font-black ${
                  isNow ? 'border-red-100 bg-red-950 text-white' : isDone ? 'border-red-400/60 bg-black/30 text-red-100' : 'border-dashed border-red-400/40 text-red-200'
                }`}
              >
                {isDone ? <Check className="h-3.5 w-3.5" /> : `${i + 1}.`} {label}
              </li>
            );
          })}
        </ol>

        {/* The tray, with the print lying in it */}
        <div className="mt-3 rounded-lg border-4 border-[#8C8C94] bg-[#1A0507] p-3 shadow-[inset_0_4px_14px_rgba(0,0,0,0.8)]">
          <div className={`relative mx-auto w-52 max-w-full ${phase === 'dipped' ? 'translate-y-1' : '-translate-y-1 shadow-xl'}`}>
            <NightPhoto strength={strength} visitor={visitor} />
            {/* Red lamplight, and the liquid over a print that is in the bath */}
            {!done && <span className="pointer-events-none absolute inset-0 bg-red-700/75 mix-blend-multiply" />}
            {phase === 'dipped' && <span className="pointer-events-none absolute -inset-1.5 rounded bg-red-300/15" />}
            {phase === 'ruined' && (
              <span className={`pointer-events-none absolute inset-0 ${ruin === 'dark' ? 'bg-black/80' : 'bg-[#F5E9DC]/85'}`} />
            )}
          </div>
        </div>

        <p role="status" className={`mt-3 text-center font-mono text-xs font-black ${liftNow ? 'text-white' : 'text-red-100'}`}>
          {status}
        </p>
        <div className="relative mt-2 h-7 overflow-hidden rounded border-2 border-red-200/70 bg-black/60" aria-hidden="true">
          <div
            className="absolute inset-y-0 right-0 flex items-center justify-center border-l-2 border-white bg-[repeating-linear-gradient(45deg,rgba(255,255,255,0.28)_0_5px,transparent_5px_10px)]"
            style={{ left: `${readyPct}%` }}
          >
            <span className="rounded bg-black px-1.5 font-mono text-[10px] font-black text-white">LIFT</span>
          </div>
          <div className="absolute inset-y-0 w-1.5 -translate-x-1/2 bg-white" style={{ left: `${soak * 100}%` }} />
        </div>

        <button
          type="button"
          autoFocus
          aria-disabled={phase === 'ruined' || done}
          onClick={act}
          // Holding Enter down would otherwise dip and lift over and over
          onKeyDown={e => {
            if (e.repeat && e.key === 'Enter') e.preventDefault();
          }}
          className={`mt-3 w-full touch-manipulation rounded-xl border-2 py-3.5 font-mono text-xs font-black tracking-wider select-none focus-visible:outline-2 focus-visible:outline-white ${
            liftNow
              ? 'border-white bg-white text-red-950'
              : phase === 'ruined' || done
                ? 'border-red-400/40 bg-black/30 text-red-200'
                : 'border-red-300 bg-red-900 text-white hover:bg-red-800'
          }`}
        >
          {done ? 'HE IS IN THE PICTURE' : phase === 'ruined' ? 'FRESH PAPER...' : phase === 'dipped' ? 'LIFT THE PRINT OUT' : `DIP THE PRINT: ${name}`}
        </button>
      </div>
      <p className="text-center font-mono text-[10px] text-slate-400">Tap the button, or press Space to dip and lift.</p>
    </div>
  );
}
