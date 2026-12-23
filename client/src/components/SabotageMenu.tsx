import type { ArenaBlueprint, SabotageKind } from '@ns13/shared';
import { AlertTriangle, Lock, X, ZapOff } from 'lucide-react';

interface SabotageMenuProps {
  open: boolean;
  arena: ArenaBlueprint;
  cooldownSec: number;
  activeSabotage: SabotageKind | null;
  onTrigger: (kind: SabotageKind, roomId?: string) => void;
  onClose: () => void;
}

/**
 * Interactive Among Us–style Floorplan Sabotage Map:
 * Click Power, Meltdown, or Room Lockdown icons directly on the facility blueprint!
 */
export function SabotageMenu({
  open,
  arena,
  cooldownSec,
  activeSabotage,
  onTrigger,
  onClose
}: SabotageMenuProps) {
  if (!open) return null;

  const blocked = cooldownSec > 0 || activeSabotage !== null;

  const fire = (kind: SabotageKind, roomId?: string) => {
    if (blocked) return;
    onTrigger(kind, roomId);
    onClose();
  };

  const powerNode = arena.sabotageNodes.find(n => n.kind === 'power');
  const meltdownNode = arena.sabotageNodes.find(n => n.kind === 'meltdown_a');

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-30 flex items-center justify-center bg-[#09040C]/80 p-4 backdrop-blur-sm"
    >
      <div
        onClick={e => e.stopPropagation()}
        className="w-full max-w-3xl overflow-hidden rounded-2xl border-2 border-rose-500/60 bg-[#140B14]/95 p-4 shadow-2xl"
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-mono text-sm font-black tracking-widest text-rose-300 uppercase">
              Sabotage Tactical Map — {arena.name}
            </h3>
            <p className="font-mono text-[11px] text-slate-400">
              {activeSabotage
                ? `Active sabotage in progress (${activeSabotage})`
                : cooldownSec > 0
                  ? `Sabotage systems recharging (${Math.ceil(cooldownSec)}s)`
                  : 'Click an icon directly on the floorplan to trigger Blackout, Meltdown, or Room Lockdown'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-rose-500/40 bg-rose-950/60 p-2 text-rose-200 hover:bg-rose-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Quick Top Action Bar */}
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={blocked}
            onClick={() => fire('power')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/60 bg-amber-500/15 px-3 py-1.5 font-mono text-xs font-black text-amber-200 transition hover:bg-amber-500/30 disabled:opacity-40"
          >
            <ZapOff className="h-3.5 w-3.5" />
            POWER OUTAGE
          </button>
          <button
            type="button"
            disabled={blocked}
            onClick={() => fire('meltdown')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-400/60 bg-rose-500/20 px-3 py-1.5 font-mono text-xs font-black text-rose-100 transition hover:bg-rose-500/35 disabled:opacity-40"
          >
            <AlertTriangle className="h-3.5 w-3.5" />
            SERVER MELTDOWN
          </button>
          <span className="ml-auto inline-flex items-center gap-1 font-mono text-[10.5px] text-slate-400">
            <Lock className="h-3 w-3 text-violet-400" />
            Click any room below to seal doors (10s)
          </span>
        </div>

        {/* Interactive SVG Floorplan */}
        <div className="relative overflow-hidden rounded-xl border border-rose-900/60 bg-[#0A070F]">
          <svg
            viewBox={`0 0 ${arena.width} ${arena.height}`}
            className="h-auto max-h-[60vh] w-full"
          >
            {arena.rooms.map(room => (
              <g
                key={room.id}
                onClick={() => fire('lockdown', room.id)}
                className={blocked ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'}
              >
                <rect
                  x={room.x}
                  y={room.y}
                  width={room.width}
                  height={room.height}
                  fill="#1A1224"
                  stroke="rgba(244, 63, 94, 0.35)"
                  strokeWidth={5}
                  className="transition hover:fill-[#2D1633]"
                />
                <text
                  x={room.x + room.width / 2}
                  y={room.y + room.height / 2 - 22}
                  textAnchor="middle"
                  fill="rgba(248, 250, 252, 0.78)"
                  fontSize={Math.max(24, Math.round(arena.width / 66))}
                  fontWeight="800"
                  fontFamily="ui-monospace, SFMono-Regular, monospace"
                >
                  {room.name.toUpperCase()}
                </text>
                {/* Clickable Lock pill badge inside every room */}
                <rect
                  x={room.x + room.width / 2 - 74}
                  y={room.y + room.height / 2 + 4}
                  width={148}
                  height={44}
                  rx={12}
                  fill="rgba(139, 92, 246, 0.35)"
                  stroke="#A78BFA"
                  strokeWidth={4}
                />
                <text
                  x={room.x + room.width / 2}
                  y={room.y + room.height / 2 + 31}
                  textAnchor="middle"
                  fill="#EDE9FE"
                  fontSize={24}
                  fontWeight="900"
                  fontFamily="ui-monospace, SFMono-Regular, monospace"
                >
                  🔒 LOCK
                </text>
              </g>
            ))}

            {arena.walls.map(w => (
              <line
                key={w.id}
                x1={w.x1}
                y1={w.y1}
                x2={w.x2}
                y2={w.y2}
                stroke={w.kind === 'GLASS' ? '#38BDF8' : '#64748B'}
                strokeWidth={10}
                strokeLinecap="round"
                pointerEvents="none"
              />
            ))}

            {/* Power Outage Map Pin */}
            {powerNode && (
              <g
                onClick={e => {
                  e.stopPropagation();
                  fire('power');
                }}
                className={blocked ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'}
              >
                <circle cx={powerNode.x} cy={powerNode.y} r={54} fill="#F59E0B" stroke="#0B0F19" strokeWidth={10} />
                <text
                  x={powerNode.x}
                  y={powerNode.y + 8}
                  textAnchor="middle"
                  dominantBaseline="middle"
                  fill="#0B0F19"
                  fontSize={52}
                  fontWeight="900"
                >
                  ⚡
                </text>
              </g>
            )}

            {/* Server Meltdown Map Pin */}
            {meltdownNode && (
              <g
                onClick={e => {
                  e.stopPropagation();
                  fire('meltdown');
                }}
                className={blocked ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'}
              >
                <circle cx={meltdownNode.x} cy={meltdownNode.y} r={54} fill="#F43F5E" stroke="#FFF1F2" strokeWidth={10} />
                <text
                  x={meltdownNode.x}
                  y={meltdownNode.y + 8}
                  textAnchor="middle"
                  dominantBaseline="middle"
                  fill="#FFF1F2"
                  fontSize={48}
                  fontWeight="900"
                >
                  ☢
                </text>
              </g>
            )}
          </svg>
        </div>
      </div>
    </div>
  );
}
