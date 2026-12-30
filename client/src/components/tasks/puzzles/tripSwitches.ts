export interface PanelShape {
  cols: number;
  rows: number;
  /** The fewest flips that clear a fresh panel. */
  flips: number;
}

/** One panel per task step. Each room has its own layout. */
export const PANELS: readonly PanelShape[] = [
  { cols: 3, rows: 2, flips: 2 },
  { cols: 4, rows: 2, flips: 3 },
  { cols: 3, rows: 3, flips: 3 }
];

/** The switches beside, above and below one switch. */
export function neighboursOf({ cols, rows }: PanelShape, i: number): number[] {
  const col = i % cols;
  const row = Math.floor(i / cols);
  const out: number[] = [];
  if (row > 0) out.push(i - cols);
  if (col > 0) out.push(i - 1);
  if (col < cols - 1) out.push(i + 1);
  if (row < rows - 1) out.push(i + cols);
  return out;
}

/** Flips a switch and every neighbour wired to it. */
export function flipSwitch(shape: PanelShape, on: readonly boolean[], i: number): boolean[] {
  const hit = [i, ...neighboursOf(shape, i)];
  return on.map((v, j) => (hit.includes(j) ? !v : v));
}

/**
 * The smallest set of switches that turns everything on, or null if nothing does.
 * Order and repeats do not matter, so trying every set once is enough (512 at most).
 */
export function fewestFlips(shape: PanelShape, on: readonly boolean[]): number[] | null {
  let best: number[] | null = null;
  for (let set = 0; set < 1 << on.length; set++) {
    const flips = on.map((_, i) => i).filter(i => set & (1 << i));
    if (best && flips.length >= best.length) continue;
    if (flips.reduce<boolean[]>((state, i) => flipSwitch(shape, state, i), [...on]).every(Boolean)) best = flips;
  }
  return best;
}

/** Starts from a finished panel and flips switches backwards, so there is always a way to finish it. */
export function makePanel(shape: PanelShape, rnd: () => number = Math.random): boolean[] {
  const size = shape.cols * shape.rows;
  for (;;) {
    let on = Array.from({ length: size }, () => true);
    for (let n = 0; n < shape.flips; n++) on = flipSwitch(shape, on, Math.floor(rnd() * size));
    // Flips can cancel out, which would leave a panel that is too easy or already finished
    if (fewestFlips(shape, on)?.length === shape.flips) return on;
  }
}
