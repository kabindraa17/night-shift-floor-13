import { memo } from 'react';
import { getPlayableArena, type MapId } from '@ns13/shared';

/** Miniature floorplan drawn straight from the map blueprint, so it can never go out of date. */
export const MapThumbnail = memo(function MapThumbnail({ mapId, className = '' }: { mapId: MapId; className?: string }) {
  const arena = getPlayableArena(mapId);
  return (
    <svg
      viewBox={`0 0 ${arena.width} ${arena.height}`}
      className={`rounded-md border border-slate-800 bg-[#060A14] ${className}`}
      aria-hidden="true"
    >
      {arena.rooms.map(r => (
        <rect key={r.id} x={r.x} y={r.y} width={r.width} height={r.height} fill={r.accent ?? '#38BDF8'} fillOpacity={0.22} />
      ))}
      {arena.walls.map(w => (
        <line
          key={w.id}
          x1={w.x1}
          y1={w.y1}
          x2={w.x2}
          y2={w.y2}
          stroke={w.kind === 'GLASS' ? '#38BDF8' : '#CBD5E1'}
          strokeWidth={arena.width / 110}
          strokeLinecap="round"
        />
      ))}
      {arena.bellPos && <circle cx={arena.bellPos.x} cy={arena.bellPos.y} r={arena.width / 45} fill="#F43F5E" />}
    </svg>
  );
});
