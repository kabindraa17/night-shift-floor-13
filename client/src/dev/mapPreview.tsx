import { createRoot } from 'react-dom/client';
import { EMPTY_SABOTAGE, MAP_CATALOG, ELEVATOR_LOBBY_ARENA, getPlayableArena, type ArenaBlueprint } from '@ns13/shared';
import { Minimap } from '../components/Minimap';
import { StaticMapBaker } from '../engine/StaticMapBaker';
import { drawProp } from '../engine/art/props';
import { drawEmoteBubble, drawHaunt, HAUNT_MS } from '../engine/art/effects';
import '../index.css';
import { FIXTURE_ARENA } from './fixtureArena';

/**
 * Dev-only view of a map with the real baker and prop art but no darkness.
 * ?map=<id|lobby|fixture>  ?t=<sec> freezes animation  ?view=minimap shows the floorplan panel
 */
const params = new URLSearchParams(window.location.search);
const id = params.get('map') ?? 'basement_b2';
const known = MAP_CATALOG.find(m => m.id === id);
const arena: ArenaBlueprint = known
  ? getPlayableArena(known.id)
  : id === 'lobby'
    ? ELEVATOR_LOBBY_ARENA
    : FIXTURE_ARENA;

const root = document.getElementById('root') as HTMLElement;

if (params.get('view') === 'minimap') {
  createRoot(root).render(
    <Minimap
      open
      arena={arena}
      playerPos={arena.spawnPoints[0] ?? null}
      aimAngle={0}
      cctvCamerasActive={false}
      privateState={null}
      sabotage={{ ...EMPTY_SABOTAGE }}
      clock={null}
      floorChange={null}
      onToggle={() => undefined}
    />
  );
} else {
  const canvas = document.createElement('canvas');
  canvas.width = arena.width;
  canvas.height = arena.height;
  root.append(canvas);
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
  const startedAt = performance.now();
  const baked = new StaticMapBaker().getBakedCanvas(arena);
  console.log(`baked ${arena.id} in ${Math.round(performance.now() - startedAt)}ms`);
  const frozen = params.get('t');
  const low = arena.props.filter(p => !p.tall);
  const tall = arena.props.filter(p => p.tall).sort((a, b) => a.y + a.height - (b.y + b.height));

  const draw = (nowMs: number) => {
    const t = frozen === null ? nowMs / 1000 : Number(frozen);
    ctx.drawImage(baked, 0, 0);
    for (const p of [...low, ...tall]) drawProp(ctx, p, t);
    if (arena === FIXTURE_ARENA) {
      drawEmoteBubble(ctx, 1060, 760, 'suspicious', (t * 1000) % 2500);
      drawHaunt(ctx, 1060, 760, (t * 1000) % HAUNT_MS);
    }
    if (frozen === null) requestAnimationFrame(draw);
  };
  draw(performance.now());
}
