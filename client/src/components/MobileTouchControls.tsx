import { useRef, useState } from 'react';
import { Crosshair, Hand } from 'lucide-react';
import type { InteractionTarget } from '../engine/interactions';

interface MobileTouchControlsProps {
  visible: boolean;
  isPlaying: boolean;
  interaction: InteractionTarget | null;
  onMoveChange: (mx: number, my: number) => void;
  onAimChange: (angle: number | null) => void;
  onInteractDown: () => void;
  onInteractUp: () => void;
}

const STICK_RADIUS = 44;

export function MobileTouchControls({
  visible,
  isPlaying,
  interaction,
  onMoveChange,
  onAimChange,
  onInteractDown,
  onInteractUp
}: MobileTouchControlsProps) {
  const movePointerIdRef = useRef<number | null>(null);
  const moveCenterRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const [moveKnob, setMoveKnob] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  const aimPointerIdRef = useRef<number | null>(null);
  const aimCenterRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const [aimKnob, setAimKnob] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  if (!visible) return null;

  const updateStick = (
    clientX: number,
    clientY: number,
    center: { x: number; y: number }
  ): { kx: number; ky: number; nx: number; ny: number; mag: number } => {
    const dx = clientX - center.x;
    const dy = clientY - center.y;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(STICK_RADIUS, dist);
    const angle = Math.atan2(dy, dx);
    const kx = dist > 0.5 ? Math.cos(angle) * clamped : 0;
    const ky = dist > 0.5 ? Math.sin(angle) * clamped : 0;
    const nx = clamped / STICK_RADIUS;
    return {
      kx,
      ky,
      nx: dist > 0.5 ? Math.cos(angle) * nx : 0,
      ny: dist > 0.5 ? Math.sin(angle) * nx : 0,
      mag: nx
    };
  };

  return (
    <>
      {/* Left Virtual Movement Joystick */}
      <div
        onPointerDown={e => {
          e.preventDefault();
          e.currentTarget.setPointerCapture(e.pointerId);
          movePointerIdRef.current = e.pointerId;
          const rect = e.currentTarget.getBoundingClientRect();
          moveCenterRef.current = {
            x: rect.left + rect.width / 2,
            y: rect.top + rect.height / 2
          };
          const s = updateStick(e.clientX, e.clientY, moveCenterRef.current);
          setMoveKnob({ x: s.kx, y: s.ky });
          onMoveChange(s.nx, s.ny);
        }}
        onPointerMove={e => {
          if (movePointerIdRef.current !== e.pointerId) return;
          e.preventDefault();
          const s = updateStick(e.clientX, e.clientY, moveCenterRef.current);
          setMoveKnob({ x: s.kx, y: s.ky });
          onMoveChange(s.nx, s.ny);
        }}
        onPointerUp={e => {
          if (movePointerIdRef.current !== e.pointerId) return;
          movePointerIdRef.current = null;
          setMoveKnob({ x: 0, y: 0 });
          onMoveChange(0, 0);
        }}
        onPointerCancel={e => {
          if (movePointerIdRef.current !== e.pointerId) return;
          movePointerIdRef.current = null;
          setMoveKnob({ x: 0, y: 0 });
          onMoveChange(0, 0);
        }}
        className="absolute bottom-12 left-4 z-20 flex h-28 w-28 touch-none items-center justify-center rounded-full border-2 border-cyan-400/45 bg-[#0B0F19]/65 shadow-2xl backdrop-blur-xs"
        aria-label="Movement Joystick"
      >
        <div className="pointer-events-none h-10 w-10 rounded-full border border-cyan-400/30 bg-cyan-500/10" />
        <div
          className="pointer-events-none absolute h-12 w-12 rounded-full border-2 border-cyan-300 bg-cyan-500/35 shadow-lg"
          style={{
            transform: `translate(${moveKnob.x}px, ${moveKnob.y}px)`
          }}
        />
      </div>

      {/* Right Aim Pad + Context [E] Use / Hold Button */}
      <div className="absolute right-4 bottom-24 z-20 max-sm:right-3 max-sm:bottom-40 flex flex-col items-end gap-2.5">
        {isPlaying && interaction && interaction.kind !== 'cctv_close' && (
          <button
            type="button"
            disabled={interaction.cooling}
            onPointerDown={e => {
              e.preventDefault();
              onInteractDown();
            }}
            onPointerUp={e => {
              e.preventDefault();
              onInteractUp();
            }}
            onPointerLeave={onInteractUp}
            onPointerCancel={onInteractUp}
            className={`flex touch-none items-center gap-2 rounded-2xl border-2 px-4 py-3 font-mono text-xs font-black uppercase shadow-2xl transition active:scale-95 disabled:opacity-45 ${
              interaction.kind === 'repair'
                ? 'border-rose-400 bg-rose-500/30 text-rose-100'
                : interaction.kind === 'emergency'
                  ? 'border-amber-400 bg-amber-500/30 text-amber-100'
                  : interaction.kind === 'task'
                    ? 'border-amber-300 bg-amber-400/25 text-amber-100'
                    : 'border-cyan-400 bg-cyan-500/25 text-cyan-100'
            }`}
          >
            <Hand className="h-4 w-4" />
            <span>{interaction.label.replace(/\[[^\]]+\]\s*/, '')}</span>
          </button>
        )}

        {/* Compact Flashlight Aim Joystick */}
        <div
          onPointerDown={e => {
            e.preventDefault();
            e.currentTarget.setPointerCapture(e.pointerId);
            aimPointerIdRef.current = e.pointerId;
            const rect = e.currentTarget.getBoundingClientRect();
            aimCenterRef.current = {
              x: rect.left + rect.width / 2,
              y: rect.top + rect.height / 2
            };
            const s = updateStick(e.clientX, e.clientY, aimCenterRef.current);
            setAimKnob({ x: s.kx * 0.72, y: s.ky * 0.72 });
            if (s.mag > 0.12) onAimChange(Math.atan2(s.ny, s.nx));
          }}
          onPointerMove={e => {
            if (aimPointerIdRef.current !== e.pointerId) return;
            e.preventDefault();
            const s = updateStick(e.clientX, e.clientY, aimCenterRef.current);
            setAimKnob({ x: s.kx * 0.72, y: s.ky * 0.72 });
            if (s.mag > 0.12) onAimChange(Math.atan2(s.ny, s.nx));
          }}
          onPointerUp={e => {
            if (aimPointerIdRef.current !== e.pointerId) return;
            aimPointerIdRef.current = null;
            setAimKnob({ x: 0, y: 0 });
            onAimChange(null);
          }}
          onPointerCancel={e => {
            if (aimPointerIdRef.current !== e.pointerId) return;
            aimPointerIdRef.current = null;
            setAimKnob({ x: 0, y: 0 });
            onAimChange(null);
          }}
          className="relative flex h-20 w-20 touch-none items-center justify-center rounded-full border-2 border-amber-400/45 bg-[#0B0F19]/65 shadow-2xl backdrop-blur-xs"
          aria-label="Flashlight Aim Pad"
        >
          <Crosshair className="pointer-events-none h-4 w-4 text-amber-300/60" />
          <div
            className="pointer-events-none absolute h-9 w-9 rounded-full border-2 border-amber-300 bg-amber-400/30"
            style={{
              transform: `translate(${aimKnob.x}px, ${aimKnob.y}px)`
            }}
          />
        </div>
      </div>
    </>
  );
}
