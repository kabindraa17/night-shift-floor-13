import type { MapProp } from '@ns13/shared';
import { drawFixture, type FixtureProp } from './propsClassic';
import { FURNITURE_ART, type FurniturePropKind } from './propsNew';

const FLAT_KINDS = new Set<MapProp['kind']>(['rug', 'cables', 'helipad_pad', 'pipe_run']);

const ROUND_KINDS = new Set<MapProp['kind']>(['fountain', 'hologram_table', 'bell', 'conference_table', 'telescope', 'plant']);

function isFurniture(kind: MapProp['kind']): kind is FurniturePropKind {
  return kind in FURNITURE_ART;
}

export function drawProp(ctx: CanvasRenderingContext2D, prop: MapProp, timeSec: number): void {
  ctx.save();
  if (!FLAT_KINDS.has(prop.kind)) {
    ctx.fillStyle = 'rgba(2, 6, 23, 0.5)';
    ctx.beginPath();
    if (ROUND_KINDS.has(prop.kind)) {
      const rx = prop.width / 2;
      const ry = prop.height / 2;
      ctx.ellipse(prop.x + rx + 4, prop.y + ry + 8, rx, ry, 0, 0, Math.PI * 2);
    } else {
      ctx.roundRect(prop.x + 4, prop.y + 8, prop.width, prop.height, 9);
    }
    ctx.fill();
  }
  const { kind } = prop;
  if (isFurniture(kind)) {
    FURNITURE_ART[kind](ctx, prop, timeSec);
  } else {
    // The compiler checks that drawFixture handles every remaining kind.
    const fixture: FixtureProp = { ...prop, kind };
    drawFixture(ctx, fixture, timeSec);
  }
  ctx.restore();
}
