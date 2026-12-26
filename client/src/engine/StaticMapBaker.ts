import { arenaLayoutKey, type ArenaBlueprint } from '@ns13/shared';
import { drawDecal } from './art/decals';
import { drawExterior } from './art/exterior';
import { drawRoomFloor } from './art/floors';
import { drawDoorPosts, drawDoorways, drawWalls } from './art/walls';

/**
 * Pre-bakes the entire static 2.5D map architecture (themed exterior, floor materials, decals,
 * doorways and extruded walls) once per floor layout into an offscreen canvas so rendering runs at 60fps.
 */
export class StaticMapBaker {
  private cachedLayout: string | null = null;
  private canvas: HTMLCanvasElement | null = null;

  getBakedCanvas(arena: ArenaBlueprint): HTMLCanvasElement {
    const layout = arenaLayoutKey(arena);
    if (this.cachedLayout === layout && this.canvas) {
      return this.canvas;
    }

    const canvas = document.createElement('canvas');
    canvas.width = arena.width;
    canvas.height = arena.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Failed to create offscreen static map canvas');
    }

    drawExterior(ctx, arena);
    for (const room of arena.rooms) drawRoomFloor(ctx, room, arena);
    for (const decal of arena.decals ?? []) drawDecal(ctx, decal);
    drawDoorways(ctx, arena);
    drawWalls(ctx, arena);
    drawDoorPosts(ctx, arena);

    this.cachedLayout = layout;
    this.canvas = canvas;
    return canvas;
  }
}
