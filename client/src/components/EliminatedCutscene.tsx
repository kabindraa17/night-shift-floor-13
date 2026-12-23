import { useEffect, useState, type CSSProperties } from 'react';
import { Ghost, ShieldAlert, Zap } from 'lucide-react';
import type { ShiftBotId } from '@ns13/shared';
import { BotAvatar } from './BotAvatar';

export interface EliminatedCutsceneData {
  attackerBotId: ShiftBotId;
  attackerName: string;
  victimBotId: ShiftBotId;
  victimName: string;
  cause: 'takedown' | 'stun' | 'misfire';
}

interface EliminatedCutsceneProps {
  data: EliminatedCutsceneData | null;
  onDismiss: () => void;
}

const FLYING_PAPERS: Array<{ px: string; py: string; pr: string; delay: string }> = [
  { px: '90px', py: '-75px', pr: '140deg', delay: '0ms' },
  { px: '125px', py: '-22px', pr: '-115deg', delay: '30ms' },
  { px: '62px', py: '-105px', pr: '210deg', delay: '50ms' },
  { px: '110px', py: '45px', pr: '95deg', delay: '20ms' },
  { px: '-35px', py: '-90px', pr: '-160deg', delay: '40ms' },
  { px: '85px', py: '68px', pr: '-85deg', delay: '60ms' }
];

export function EliminatedCutscene({ data, onDismiss }: EliminatedCutsceneProps) {
  const [canSkip, setCanSkip] = useState(false);

  useEffect(() => {
    if (!data) return;
    setCanSkip(false);
    const unlockTimer = window.setTimeout(() => setCanSkip(true), 650);
    const autoCloseTimer = window.setTimeout(() => onDismiss(), 2600);
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'Escape' || e.code === 'Enter') {
        onDismiss();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(unlockTimer);
      window.clearTimeout(autoCloseTimer);
      window.removeEventListener('keydown', onKey);
    };
  }, [data, onDismiss]);

  if (!data) return null;

  const isStun = data.cause === 'stun';
  const isMisfire = data.cause === 'misfire';
  const accentColor = isStun ? '#38BDF8' : isMisfire ? '#F59E0B' : '#F43F5E';

  const headline = isStun ? 'NEUTRALIZED' : isMisfire ? 'SUIT OVERLOAD' : 'ELIMINATED';
  const subtitle = isMisfire
    ? 'Your Stun Shot misfired on an innocent Employee!'
    : isStun
      ? `Stunned by Night Guard ${data.attackerName}`
      : `Taken down by ${data.attackerName}`;

  return (
    <div
      onClick={() => {
        if (canSkip) onDismiss();
      }}
      className="fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden bg-[#05070E]/92 backdrop-blur-sm"
    >
      {/* Radial comic speed lines + spotlight */}
      <div
        className="pointer-events-none absolute inset-0 opacity-45"
        style={{
          background: `radial-gradient(circle at 50% 48%, ${accentColor}38 0%, rgba(5, 7, 14, 0.96) 66%)`
        }}
      />
      <div
        className="pointer-events-none absolute inset-0 opacity-20"
        style={{
          backgroundImage: `repeating-conic-gradient(from 0deg at 50% 48%, ${accentColor}40 0deg 3deg, transparent 3deg 15deg)`
        }}
      />

      {/* Moment-of-impact bright flash */}
      <div
        className="ns13-cutscene-flash pointer-events-none absolute inset-0"
        style={{ backgroundColor: accentColor }}
      />

      {/* Cinematic horizontal stage */}
      <div className="relative z-10 flex w-full max-w-2xl flex-col items-center px-6">
        {/* Stage Letterbox */}
        <div
          className="relative flex h-56 w-full items-center justify-center overflow-hidden rounded-2xl border-y-2 bg-[#090D18]/90 shadow-[0_0_80px_rgba(0,0,0,0.9)]"
          style={{ borderColor: `${accentColor}88` }}
        >
          {/* Stage floor shadow */}
          <div className="pointer-events-none absolute bottom-10 h-6 w-80 rounded-full bg-black/70 blur-md" />

          {/* Attacker & Victim choreography */}
          <div className="relative flex items-center justify-center gap-10">
            {!isMisfire && (
              <div className="ns13-lunge-attacker relative z-20 flex flex-col items-center">
                <BotAvatar botId={data.attackerBotId} size={118} />
              </div>
            )}

            {/* Energy slash / electric arc SVG */}
            <svg
              viewBox="0 0 180 140"
              className="ns13-slash-sweep pointer-events-none absolute left-1/2 top-1/2 z-30 h-44 w-56 -translate-x-1/2 -translate-y-1/2"
            >
              {isStun || isMisfire ? (
                <>
                  <path
                    d="M 18 74 L 62 34 L 76 68 L 128 24 L 116 66 L 164 58 L 110 112 L 96 80 L 42 108 Z"
                    fill={accentColor}
                    opacity="0.88"
                  />
                  <path
                    d="M 28 74 L 66 44 L 82 70 L 124 36 L 112 68 L 152 62"
                    fill="none"
                    stroke="#FFFFFF"
                    strokeWidth="4"
                    strokeLinecap="round"
                  />
                </>
              ) : (
                <>
                  <path
                    d="M 16 112 Q 86 58 164 18 Q 108 78 36 124 Z"
                    fill={accentColor}
                    opacity="0.92"
                  />
                  <path
                    d="M 28 114 Q 90 66 156 26"
                    fill="none"
                    stroke="#FFF1F2"
                    strokeWidth="5"
                    strokeLinecap="round"
                  />
                  <circle cx="96" cy="68" r="24" fill="#FFF1F2" opacity="0.35" />
                </>
              )}
            </svg>

            {/* Victim Shift-Bot jolting and tipping over */}
            <div className="ns13-jolt-victim relative z-10 flex flex-col items-center">
              <BotAvatar botId={data.victimBotId} size={112} dead />
              {/* Flying office papers */}
              {FLYING_PAPERS.map((p, idx) => (
                <div
                  key={idx}
                  className="ns13-paper-fly pointer-events-none absolute left-1/2 top-1/2 h-4 w-3 rounded-[2px] border border-slate-400 bg-slate-100 shadow"
                  style={
                    {
                      '--px': p.px,
                      '--py': p.py,
                      '--pr': p.pr,
                      animationDelay: p.delay
                    } as CSSProperties
                  }
                />
              ))}
            </div>
          </div>
        </div>

        {/* Slammed Headline */}
        <div className="ns13-title-slam mt-6 flex items-center gap-3">
          {isStun || isMisfire ? (
            <Zap className="h-8 w-8" style={{ color: accentColor }} />
          ) : (
            <ShieldAlert className="h-8 w-8" style={{ color: accentColor }} />
          )}
          <h2
            className="font-mono text-4xl font-black tracking-[0.18em] sm:text-5xl"
            style={{
              color: accentColor,
              textShadow: `0 0 28px ${accentColor}99, 0 4px 12px rgba(0,0,0,0.9)`
            }}
          >
            {headline}
          </h2>
        </div>

        <p className="mt-2 font-mono text-sm font-bold text-slate-200">{subtitle}</p>

        <div className="mt-5 inline-flex items-center gap-2 rounded-full border border-cyan-400/35 bg-cyan-500/10 px-4 py-1.5 font-mono text-xs font-semibold text-cyan-200">
          <Ghost className="h-4 w-4 text-cyan-300" />
          Entering Ghost Mode — float through walls &amp; finish your tasks!
        </div>

        <p className="mt-3 font-mono text-[11px] text-slate-500">
          {canSkip ? 'Click anywhere or press Space to continue' : '...'}
        </p>
      </div>
    </div>
  );
}
