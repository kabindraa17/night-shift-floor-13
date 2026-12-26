import { AlertTriangle, Star } from 'lucide-react';
import { MAP_CATALOG, getMapRecommendation, type MapId } from '@ns13/shared';
import { MapThumbnail } from './MapThumbnail';

interface MapPickerProps {
  mapId: MapId;
  effectivePlayers: number;
  disabled: boolean;
  onPick: (mapId: MapId) => void;
}

export function MapPicker({ mapId, effectivePlayers, disabled, onPick }: MapPickerProps) {
  const mapRec = getMapRecommendation(mapId, effectivePlayers);

  return (
    <div>
      <span className="text-[11px] text-slate-400">
        Map Selection (evaluated for {effectivePlayers} players)
      </span>
      <div className="mt-1 grid grid-cols-1 gap-1.5">
        {MAP_CATALOG.map(m => {
          const rec = getMapRecommendation(m.id, effectivePlayers);
          const selected = mapId === m.id;
          return (
            <button
              key={m.id}
              type="button"
              disabled={disabled}
              onClick={() => onPick(m.id)}
              className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-left transition ${
                selected
                  ? 'border-cyan-400 bg-cyan-500/10'
                  : 'border-night-border bg-night-bg/80 hover:border-slate-600'
              } disabled:cursor-default`}
            >
              <MapThumbnail mapId={m.id} className="h-11 w-16 shrink-0" />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <p className="truncate font-bold text-white">{m.name}</p>
                  <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-slate-300 uppercase">
                    {m.sizeClass} · {m.roomCount}R · {m.cctvCount} Cam
                  </span>
                  {m.hasGlassWalls && (
                    <span className="rounded bg-sky-500/20 px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-sky-300">
                      GLASS
                    </span>
                  )}
                {rec.recommended && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-300">
                    <Star className="h-2.5 w-2.5 fill-current" />
                    Recommended
                  </span>
                )}
                {rec.crowdedWarning && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-300">
                    <AlertTriangle className="h-2.5 w-2.5" />
                    Chaos Mode
                  </span>
                )}
                </div>
                <p className="mt-0.5 truncate text-[10.5px] text-slate-400">{m.subtitle}</p>
              </div>
            </button>
          );
        })}
      </div>

      {mapRec.crowdedWarning && (
        <div className="mt-2 flex items-start gap-2 rounded-lg border border-amber-400/45 bg-amber-500/15 px-2.5 py-2 text-[11px] font-semibold text-amber-200">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
          <span>Crowded / Chaos Mode — Small map selected with {effectivePlayers} players!</span>
        </div>
      )}
    </div>
  );
}
