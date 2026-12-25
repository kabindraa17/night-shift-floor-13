import { useEffect, useState } from 'react';
import { Ghost, ShieldAlert, Skull, Zap } from 'lucide-react';
import type { KillAnimationStyle, ShiftBotId } from '@ns13/shared';
import { actionForCode, isMoveAction, moveKeysLabel } from '../settings/bindings';
import { getSettings, useReducedMotion, useSettings } from '../settings/settings';
import { BotAvatar } from './BotAvatar';
import { KillAnimationCanvas } from './KillAnimationCanvas';

export interface EliminatedCutsceneData {
  attackerBotId: ShiftBotId;
  attackerName: string;
  victimBotId: ShiftBotId;
  victimName: string;
  cause: 'takedown' | 'stun' | 'misfire';
  killStyle: KillAnimationStyle;
  perspective: 'killer' | 'victim';
}

interface EliminatedCutsceneProps {
  data: EliminatedCutsceneData | null;
  onDismiss: () => void;
}

const STYLE_LABELS: Record<KillAnimationStyle, string> = {
  blade_slash: 'ENERGY BLADE',
  wire_snare: 'GRAPPLE SNARE',
  shock_baton: 'OVERCHARGE ZAP',
  visor_beam: 'PLASMA VISOR'
};

function isFleeKey(code: string): boolean {
  const action = actionForCode(getSettings().bindings, code);
  return isMoveAction(action) || action === 'shaft';
}

export function EliminatedCutscene({ data, onDismiss }: EliminatedCutsceneProps) {
  const [canSkip, setCanSkip] = useState(false);
  const { bindings } = useSettings();
  const calm = useReducedMotion();

  const isKillerView = data?.perspective === 'killer';
  const durationMs = isKillerView ? 1200 : 2500;
  const unlockMs = isKillerView ? 420 : 650;

  useEffect(() => {
    if (!data) return;
    setCanSkip(false);
    let skipReady = false;
    const unlockTimer = window.setTimeout(() => {
      skipReady = true;
      setCanSkip(true);
    }, unlockMs);
    const autoCloseTimer = window.setTimeout(() => onDismiss(), durationMs);
    const onKey = (e: KeyboardEvent) => {
      if (!skipReady) return;
      if (
        e.code === 'Space' ||
        e.code === 'Escape' ||
        e.code === 'Enter' ||
        (isKillerView && isFleeKey(e.code))
      ) {
        onDismiss();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(unlockTimer);
      window.clearTimeout(autoCloseTimer);
      window.removeEventListener('keydown', onKey);
    };
  }, [data, onDismiss, durationMs, unlockMs, isKillerView]);

  if (!data) return null;

  const isStun = data.cause === 'stun';
  const isMisfire = data.cause === 'misfire';
  const accentColor = isStun ? '#38BDF8' : isMisfire ? '#F59E0B' : '#F43F5E';

  const headline = isKillerView
    ? isStun
      ? 'THREAT NEUTRALIZED!'
      : 'TAKEDOWN!'
    : isStun
      ? 'NEUTRALIZED'
      : isMisfire
        ? 'SUIT OVERLOAD'
        : 'ELIMINATED';

  const subtitle = isKillerView
    ? `${data.victimName} eliminated · ${STYLE_LABELS[data.killStyle]}`
    : isMisfire
      ? 'Your Stun Shot misfired on an innocent Employee!'
      : isStun
        ? `Stunned by Night Guard ${data.attackerName}`
        : `Taken down by ${data.attackerName}`;

  return (
    <div
      onClick={() => {
        if (canSkip) onDismiss();
      }}
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden backdrop-blur-sm ${
        isKillerView ? 'bg-[#05070E]/75' : 'bg-[#05070E]/92'
      }`}
    >
      {/* Radial comic spotlight */}
      <div
        className="pointer-events-none absolute inset-0 opacity-45"
        style={{
          background: `radial-gradient(circle at 50% 48%, ${accentColor}38 0%, rgba(5, 7, 14, 0.96) 66%)`
        }}
      />

      {/* Moment-of-impact bright flash */}
      <div
        className="ns13-cutscene-flash pointer-events-none absolute inset-0"
        style={{ backgroundColor: accentColor }}
      />

      {/* Cinematic horizontal stage */}
      <div className="relative z-10 flex w-full max-w-2xl flex-col items-center px-4">
        <div
          className="relative w-full overflow-hidden rounded-2xl border-y-4 bg-[#070B14] shadow-[0_0_90px_rgba(0,0,0,0.95)]"
          style={{ borderColor: accentColor }}
        >
          {calm ? (
            <div className="flex items-center justify-center gap-10 py-10">
              <BotAvatar botId={data.attackerBotId} size={96} />
              <BotAvatar botId={data.victimBotId} size={96} dead />
            </div>
          ) : (
            <KillAnimationCanvas
              attackerBotId={data.attackerBotId}
              victimBotId={data.victimBotId}
              cause={data.cause}
              killStyle={data.killStyle}
              durationMs={durationMs}
            />
          )}
          <span
            className="pointer-events-none absolute top-2.5 right-3 rounded-md border px-2 py-0.5 font-mono text-[10px] font-black tracking-widest uppercase"
            style={{
              borderColor: `${accentColor}66`,
              backgroundColor: 'rgba(5, 8, 17, 0.8)',
              color: accentColor
            }}
          >
            {STYLE_LABELS[data.killStyle]}
          </span>
        </div>

        {/* Slammed Headline */}
        <div className="ns13-title-slam mt-5 flex items-center gap-3">
          {isStun || isMisfire ? (
            <Zap className="h-8 w-8" style={{ color: accentColor }} />
          ) : isKillerView ? (
            <Skull className="h-8 w-8" style={{ color: accentColor }} />
          ) : (
            <ShieldAlert className="h-8 w-8" style={{ color: accentColor }} />
          )}
          <h2
            className="font-mono text-3xl font-black tracking-[0.16em] sm:text-5xl"
            style={{
              color: accentColor,
              textShadow: `0 0 28px ${accentColor}99, 0 4px 12px rgba(0,0,0,0.9)`
            }}
          >
            {headline}
          </h2>
        </div>

        <p className="mt-1.5 font-mono text-sm font-bold text-slate-200">{subtitle}</p>

        {!isKillerView && (
          <div className="mt-4 inline-flex items-center gap-2 rounded-full border border-cyan-400/35 bg-cyan-500/10 px-4 py-1.5 font-mono text-xs font-semibold text-cyan-200">
            <Ghost className="h-4 w-4 text-cyan-300" />
            Entering Ghost Mode — float through walls &amp; finish your tasks!
          </div>
        )}

        <p className="mt-3 font-mono text-[11px] text-slate-400">
          {canSkip
            ? isKillerView
              ? `Move (${moveKeysLabel(bindings)}) or click to flee immediately`
              : 'Click anywhere or press Space to continue'
            : '...'}
        </p>
      </div>
    </div>
  );
}
