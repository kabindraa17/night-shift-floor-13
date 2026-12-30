/** Where people stand in the elevator. Everything is in pixels from the top left of the car. */

export interface Spot {
  /** Middle of the person. */
  x: number;
  /** Top of the square the person is drawn in. */
  top: number;
  size: number;
  /** 0 is the back row. */
  row: number;
}

export interface CrowdLayout {
  spots: Spot[];
  rows: number;
  /** Room for one person in a row, so names of neighbours never touch. */
  spacing: number;
}

export const NARROW_CAR = 480;
/** Room for one line of a name tag. */
export const TAG_LINE = 16;

/** Enough for most names in full. */
export const NAME_WIDTH = 104;

const MAX_SIZE = 420;
/** Neighbours stand closer than their own width, so shoulders overlap. */
const SHOULDER = 0.46;
/** How much of a person shows above the row in front. */
const FACE = 0.33;
/** The front row is cut off at the shins by the edge of the picture, as if you stood right by them. */
const CROPPED = 0.12;
const TAG_LINES_BETWEEN_ROWS = 1.5;

/** How many people stand in each row, back row first. */
export function rowSizes(count: number, narrow: boolean): number[] {
  if (count <= 0) return [];
  if (count === 1) return [1];
  const rows = count > (narrow ? 6 : 8) ? 3 : 2;
  const base = Math.floor(count / rows);
  const extra = count % rows;
  return Array.from({ length: rows }, (_, i) => base + (i < extra ? 1 : 0));
}

/**
 * How far each row moves sideways, in places, so that everyone looks out between two people in front.
 * Rows that take turns having an even and an odd number of people do that by themselves.
 */
export function rowShifts(sizes: readonly number[]): number[] {
  if (sizes.every((n, row) => (n + row) % 2 === sizes[0] % 2)) return sizes.map(() => 0);
  return sizes.map((n, row) => ((n + row) % 2 === 0 ? 0.25 : -0.25));
}

/** Roughly where someone's face is in the square they are drawn in. */
export function faceOf({ x, top, size }: Spot): { x: number; y: number; w: number; h: number } {
  return { x: x - size * 0.15, y: top + size * 0.14, w: size * 0.3, h: size * 0.26 };
}

/** A small offset that stays the same for the same place, so the rows do not look drawn with a ruler. */
function unevenness(index: number): number {
  return ((index * 7 + 3) % 5) / 2 - 1;
}

export function layoutCrowd(count: number, width: number, height: number): CrowdLayout {
  const sizes = rowSizes(count, width < NARROW_CAR);
  const rows = sizes.length;
  if (rows === 0 || width <= 0 || height <= 0) return { spots: [], rows: 0, spacing: 0 };

  const between = TAG_LINE * TAG_LINES_BETWEEN_ROWS;
  const headroom = Math.min(110, height * 0.23) + TAG_LINE;
  const fits = (height - headroom - between * (rows - 1)) / (1 - CROPPED + FACE * (rows - 1));
  // Every other row is shifted by half a place, so the widest row needs that much more room.
  const widest = Math.max(...sizes) + (rows > 1 ? 0.5 : 0);
  const size = Math.max(40, Math.min(MAX_SIZE, fits, width / widest / SHOULDER));
  // In a low picture people get small, but their names still need room.
  const spacing = Math.min(Math.max(size * 0.72, NAME_WIDTH), (width * 0.98) / widest);
  const step = size * FACE + between;
  const frontTop = height - size * (1 - CROPPED);

  const shifts = rowShifts(sizes);

  const spots: Spot[] = [];
  sizes.forEach((inRow, row) => {
    for (let i = 0; i < inRow; i++) {
      const uneven = unevenness(spots.length);
      spots.push({
        x: width / 2 + (i - (inRow - 1) / 2 + shifts[row]) * spacing,
        top: frontTop - step * (rows - 1 - row) + (uneven * TAG_LINE) / 4,
        size,
        row
      });
    }
  });
  return { spots, rows, spacing };
}
