import type { ArenaBlueprint, FloorChangeView, PlayerPrivateState, RoomZone, SabotageState, ShiftClockView, Vec2 } from '@ns13/shared';
import { Map as MapIcon, X } from 'lucide-react';
import { THEME_PALETTES, mix } from '../engine/art/palette';
import { keyLabel } from '../settings/bindings';
import { useSettings } from '../settings/settings';
import { FloorChangeMarks } from './ElevatorNotice';

interface MinimapProps {
  open: boolean;
  arena: ArenaBlueprint;
  playerPos: Vec2 | null;
  aimAngle: number;
  cctvCamerasActive: boolean;
  privateState: PlayerPrivateState | null;
  sabotage: SabotageState;
  clock: ShiftClockView | null;
  /** Doorway changes to point out, or null when there is nothing new. */
  floorChange: FloorChangeView | null;
  onToggle: () => void;
}

/** Splits a room name over up to three lines and picks the largest size that fits the room. */
function fitLabel(room: RoomZone, maxSize: number): { lines: string[]; size: number } {
  const words = room.name.toUpperCase().split(' ');
  const fits = (lines: string[]): number =>
    Math.min(
      maxSize,
      ...lines.map(l => (room.width * 0.92) / (l.length * 0.62)),
      (room.height * 0.8) / (lines.length * 1.1)
    );
  let best = { lines: [words.join(' ')], size: 0 };
  best.size = fits(best.lines);
  for (let count = 2; count <= Math.min(3, words.length); count++) {
    const target = Math.ceil(words.join(' ').length / count);
    const lines: string[] = [];
    let cur = '';
    for (const w of words) {
      const next = cur ? `${cur} ${w}` : w;
      if (cur && next.length > target && lines.length < count - 1) {
        lines.push(cur);
        cur = w;
      } else {
        cur = next;
      }
    }
    lines.push(cur);
    const size = fits(lines);
    if (size > best.size) best = { lines, size };
  }
  return best;
}

export function Minimap({
  open,
  arena,
  playerPos,
  aimAngle,
  cctvCamerasActive,
  privateState,
  sabotage,
  clock,
  floorChange,
  onToggle
}: MinimapProps) {
  const mapKey = keyLabel(useSettings().bindings.map);
  const offer = privateState?.night.offer;
  const remainingTasks =
    privateState?.tasks.filter(t => !t.completed && t.nextNodeId !== null) ?? [];

  if (!open) {
    return (
      <button
        type="button"
        onClick={onToggle}
        className="absolute top-3 right-3 z-20 inline-flex items-center gap-2 rounded-xl border-2 border-slate-700 bg-[#0B101D]/92 px-3 py-2 font-mono text-xs font-black text-slate-100 shadow-2xl transition hover:border-cyan-400"
      >
        <MapIcon className="h-4 w-4 text-cyan-400" />
        <span>MAP [{mapKey}]</span>
        {sabotage.kind && (
          <span className="h-2.5 w-2.5 animate-ping rounded-full bg-rose-500" />
        )}
      </button>
    );
  }

  return (
    <div
      onClick={onToggle}
      className="fixed inset-0 z-30 flex items-center justify-center bg-[#04070F]/70 p-4 backdrop-blur-xs"
    >
      <div
        onClick={e => e.stopPropagation()}
        className="w-full max-w-3xl overflow-hidden rounded-2xl border-2 border-cyan-500/45 bg-[#0B101D]/95 p-4 shadow-2xl"
      >
        <div className="mb-3 flex items-center justify-between gap-2">
          <div>
            <h3 className="font-mono text-sm font-black tracking-widest text-cyan-200 uppercase">
              {arena.name} — Tactical Floorplan
            </h3>
            <p className="font-mono text-[10.5px] text-slate-400">
              Yellow ! = Your Tasks · {offer ? 'Amber = Elevator · Red = Ringing phone' : 'Red ! = Active Emergency'} · Cyan Dot = Your Location · Press [{mapKey}] to close
            </p>
            {floorChange && (
              <p className="font-mono text-[10.5px] text-amber-200">Green ring = New doorway · Red cross = Walled off</p>
            )}
          </div>
          <button
            type="button"
            onClick={onToggle}
            className="rounded-xl border border-slate-700 bg-slate-900 p-2 text-slate-300 transition hover:border-cyan-400 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <svg
          viewBox={`0 0 ${arena.width} ${arena.height}`}
          className="h-auto max-h-[68vh] w-full rounded-xl border border-slate-800 bg-[#070B14]"
        >
          {/* Rooms are filled in their signage color; corridors stay neutral so routes stand out */}
          {arena.rooms.map(room => {
            const isLocked =
              (sabotage.kind === 'lockdown' && sabotage.lockedRoomId === room.id) ||
              clock?.sealedRoomId === room.id;
            const isDark = clock?.darkRoomIds.includes(room.id) ?? false;
            const corridor = room.kind === 'corridor';
            const accent = room.accent ?? THEME_PALETTES[arena.theme].accent;
            const base = corridor ? '#2C374A' : mix(room.floorColor, accent, 0.24);
            return (
              <rect
                key={room.id}
                x={room.x}
                y={room.y}
                width={room.width}
                height={room.height}
                fill={isLocked ? '#5B1626' : isDark ? '#030509' : base}
                stroke={isLocked ? '#F43F5E' : 'none'}
                strokeWidth={10}
              />
            );
          })}

          {/* Solid walls are pale lines; glass is a dashed blue you can see through */}
          {arena.walls.map(w => {
            const glass = w.kind === 'GLASS';
            return (
              <g key={w.id} strokeLinecap="round">
                <line x1={w.x1} y1={w.y1} x2={w.x2} y2={w.y2} stroke={glass ? '#0C4A6E' : '#A3B1C6'} strokeWidth={12} />
                {glass && (
                  <line
                    x1={w.x1}
                    y1={w.y1}
                    x2={w.x2}
                    y2={w.y2}
                    stroke="#7DD3FC"
                    strokeWidth={8}
                    strokeDasharray="26 20"
                  />
                )}
              </g>
            );
          })}

          {floorChange && <FloorChangeMarks change={floorChange} />}

          {/* Hallway CCTV cameras */}
          {arena.cctvCameras.map(cam => (
            <circle
              key={cam.id}
              cx={cam.x}
              cy={cam.y}
              r={15}
              fill={cctvCamerasActive ? '#EF4444' : '#475569'}
              stroke="#0B0F19"
              strokeWidth={4}
            />
          ))}

          {/* Labels sit above the walls. Narrow corridors are left unlabeled rather than unreadable. */}
          {arena.rooms.map(room => {
            const corridor = room.kind === 'corridor';
            const { lines, size } = fitLabel(room, arena.width / (corridor ? 78 : 56));
            if (corridor && size < arena.width / 110) return null;
            const isDark = clock?.darkRoomIds.includes(room.id) ?? false;
            const cx = room.x + room.width / 2;
            const cy = room.y + room.height / 2 - ((lines.length - 1) * size * 1.1) / 2;
            return (
              <text
                key={room.id}
                textAnchor="middle"
                dominantBaseline="middle"
                fill={isDark ? '#FB7185' : corridor ? '#94A3B8' : '#F1F5F9'}
                stroke="#070B14"
                strokeWidth={size * 0.2}
                strokeLinejoin="round"
                paintOrder="stroke"
                fontSize={size}
                fontWeight="800"
                fontFamily="ui-monospace, SFMono-Regular, monospace"
              >
                {lines.map((l, i) => (
                  <tspan key={l} x={cx} y={cy + i * size * 1.1}>
                    {l}
                  </tspan>
                ))}
              </text>
            );
          })}

          {/* The Offer: the elevator, and the phone that is ringing */}
          {offer && (
            <circle
              cx={offer.elevator.x}
              cy={offer.elevator.y}
              r={offer.elevator.boardingSec !== null ? 60 : 34}
              fill="#FBBF24"
              stroke="#0B0F19"
              strokeWidth={8}
            />
          )}
          {offer?.phones
            .filter(p => p.state === 'ringing')
            .map(p => (
              <circle key={p.id} cx={p.x} cy={p.y} r={42} fill="#E11D48" stroke="#FFE4E6" strokeWidth={10} />
            ))}

          {/* Emergency Bell */}
          {arena.bellPos && !offer && (
            <g>
              <circle cx={arena.bellPos.x} cy={arena.bellPos.y} r={24} fill="#EF4444" stroke="#0B0F19" strokeWidth={6} />
            </g>
          )}

          {/* CCTV Desk */}
          {arena.cctvDeskPos && (
            <rect
              x={arena.cctvDeskPos.x - 24}
              y={arena.cctvDeskPos.y - 20}
              width={48}
              height={40}
              rx={8}
              fill="#06B6D4"
              stroke="#0B0F19"
              strokeWidth={6}
            />
          )}

          {/* Yellow ! pins for player's active next task nodes */}
          {remainingTasks.map(t => {
            const node = arena.taskNodes.find(n => n.id === t.nextNodeId);
            if (!node) return null;
            return (
              <g key={t.taskType}>
                <circle
                  cx={node.x}
                  cy={node.y}
                  r={38}
                  fill="#FACC15"
                  stroke="#0B0F19"
                  strokeWidth={8}
                />
                <text
                  x={node.x}
                  y={node.y + 4}
                  textAnchor="middle"
                  dominantBaseline="middle"
                  fill="#0B0F19"
                  fontSize={44}
                  fontWeight="900"
                  fontFamily="ui-monospace, SFMono-Regular, monospace"
                >
                  !
                </text>
              </g>
            );
          })}

          {/* Flashing Red ! pins for active Sabotage repair terminals */}
          {(sabotage.kind === 'power' || sabotage.kind === 'meltdown') &&
            arena.sabotageNodes.map(sn => {
              const active =
                (sabotage.kind === 'power' && sn.kind === 'power') ||
                (sabotage.kind === 'meltdown' && (sn.kind === 'meltdown_a' || sn.kind === 'meltdown_b'));
              if (!active) return null;
              return (
                <g key={sn.id}>
                  <circle
                    cx={sn.x}
                    cy={sn.y}
                    r={48}
                    fill="rgba(244, 63, 94, 0.35)"
                  />
                  <circle
                    cx={sn.x}
                    cy={sn.y}
                    r={34}
                    fill="#F43F5E"
                    stroke="#FFF1F2"
                    strokeWidth={7}
                  />
                  <text
                    x={sn.x}
                    y={sn.y + 4}
                    textAnchor="middle"
                    dominantBaseline="middle"
                    fill="#FFF1F2"
                    fontSize={42}
                    fontWeight="900"
                    fontFamily="ui-monospace, SFMono-Regular, monospace"
                  >
                    !
                  </text>
                </g>
              );
            })}

          {/* Local Player Live Marker + Aim Vector */}
          {playerPos && (
            <g>
              <line
                x1={playerPos.x}
                y1={playerPos.y}
                x2={playerPos.x + Math.cos(aimAngle) * 110}
                y2={playerPos.y + Math.sin(aimAngle) * 110}
                stroke="#38BDF8"
                strokeWidth={10}
                strokeLinecap="round"
              />
              <circle
                cx={playerPos.x}
                cy={playerPos.y}
                r={30}
                fill="#22D3EE"
                stroke="#0B0F19"
                strokeWidth={8}
              />
            </g>
          )}
        </svg>
      </div>
    </div>
  );
}
