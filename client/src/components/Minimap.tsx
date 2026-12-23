import { Map as MapIcon, X } from 'lucide-react';
import type { ArenaBlueprint, Vec2 } from '@ns13/shared';

interface MinimapProps {
  open: boolean;
  arena: ArenaBlueprint;
  playerPos: Vec2 | null;
  aimAngle: number;
  cctvCamerasActive: boolean;
  onToggle: () => void;
}

export function Minimap({
  open,
  arena,
  playerPos,
  aimAngle,
  cctvCamerasActive,
  onToggle
}: MinimapProps) {
  if (!open) {
    return (
      <button
        type="button"
        onClick={onToggle}
        title="Open Minimap (M)"
        className="absolute right-3 bottom-3 z-20 inline-flex items-center gap-1.5 rounded-xl border border-night-border bg-night-panel/90 px-3 py-2 font-mono text-xs font-bold text-slate-200 shadow-xl backdrop-blur-xs transition hover:border-cyan-400"
      >
        <MapIcon className="h-4 w-4 text-cyan-400" />
        <span>Map (M)</span>
      </button>
    );
  }

  return (
    <div className="absolute right-3 bottom-3 z-20 w-[230px] overflow-hidden rounded-xl border border-night-border bg-night-panel/95 p-2 shadow-2xl backdrop-blur-xs sm:w-[270px]">
      <div className="mb-1.5 flex items-center justify-between px-1">
        <span className="truncate font-mono text-[10px] font-bold uppercase tracking-wider text-cyan-300">
          {arena.name}
        </span>
        <button
          type="button"
          onClick={onToggle}
          aria-label="Hide minimap"
          className="grid h-5 w-5 place-items-center rounded text-slate-400 hover:bg-slate-800 hover:text-white"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <svg
        viewBox={`0 0 ${arena.width} ${arena.height}`}
        className="w-full rounded-lg border border-night-border bg-[#070B14]"
      >
        {/* Rooms */}
        {arena.rooms.map(room => (
          <g key={room.id}>
            <rect
              x={room.x}
              y={room.y}
              width={room.width}
              height={room.height}
              fill={room.floorColor}
              stroke="rgba(148,163,184,0.12)"
              strokeWidth={8}
            />
            <text
              x={room.x + room.width / 2}
              y={room.y + room.height / 2 + 12}
              textAnchor="middle"
              fill="rgba(226,232,240,0.45)"
              fontSize={38}
              fontFamily="ui-monospace, monospace"
              fontWeight={700}
            >
              {room.name.split(' ')[0].toUpperCase()}
            </text>
          </g>
        ))}

        {/* SOLID & GLASS walls */}
        {arena.walls.map(wall => (
          <line
            key={wall.id}
            x1={wall.x1}
            y1={wall.y1}
            x2={wall.x2}
            y2={wall.y2}
            stroke={wall.kind === 'GLASS' ? '#38BDF8' : '#64748B'}
            strokeWidth={wall.kind === 'GLASS' ? 12 : 16}
            strokeDasharray={wall.kind === 'GLASS' ? '26 16' : undefined}
            strokeLinecap="round"
          />
        ))}

        {/* Emergency Bell */}
        {arena.bellPos && (
          <circle cx={arena.bellPos.x} cy={arena.bellPos.y} r={24} fill="#EF4444" stroke="#0B0F19" strokeWidth={8} />
        )}

        {/* Security CCTV Desk */}
        {arena.cctvDeskPos && (
          <rect
            x={arena.cctvDeskPos.x - 26}
            y={arena.cctvDeskPos.y - 26}
            width={52}
            height={52}
            rx={10}
            fill="#06B6D4"
            stroke="#0B0F19"
            strokeWidth={8}
          />
        )}

        {/* Hallway CCTV cameras */}
        {arena.cctvCameras.map(cam => (
          <circle
            key={cam.id}
            cx={cam.x}
            cy={cam.y}
            r={18}
            fill={cctvCamerasActive ? '#EF4444' : '#94A3B8'}
            stroke="#0B0F19"
            strokeWidth={6}
          />
        ))}

        {/* Local player dot + aim direction */}
        {playerPos && (
          <g transform={`translate(${playerPos.x}, ${playerPos.y})`}>
            <line
              x1={0}
              y1={0}
              x2={Math.cos(aimAngle) * 78}
              y2={Math.sin(aimAngle) * 78}
              stroke="#22D3EE"
              strokeWidth={14}
              strokeLinecap="round"
            />
            <circle r={30} fill="#FFFFFF" stroke="#06B6D4" strokeWidth={12} />
          </g>
        )}
      </svg>

      <div className="mt-1.5 flex items-center justify-between px-1 font-mono text-[9.5px] text-slate-400">
        <span>● You</span>
        <span className="text-rose-400">● Bell</span>
        <span className="text-cyan-400">■ CCTV</span>
        <span className="text-sky-400">┅ Glass</span>
      </div>
    </div>
  );
}
