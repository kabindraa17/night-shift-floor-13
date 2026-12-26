import type { ArenaTheme } from '@ns13/shared';

export const INK = '#0B0F19';

export interface ThemePalette {
  /** Color behind and beyond the baked map. */
  void: string;
  /** Building mass around and under the rooms. */
  slab: string;
  slabRim: string;
  wallTop: string;
  wallRim: string;
  wallFace: string;
  baseboard: string;
  /** Used where a room has no accent of its own. */
  accent: string;
}

export const THEME_PALETTES: Record<ArenaTheme, ThemePalette> = {
  lobby: {
    void: '#060A14',
    slab: '#111A2A',
    slabRim: '#263449',
    wallTop: '#52637A',
    wallRim: '#94A3B8',
    wallFace: '#26334A',
    baseboard: '#131C2C',
    accent: '#38BDF8'
  },
  archive: {
    void: '#0A0908',
    slab: '#1C1916',
    slabRim: '#3A332B',
    wallTop: '#6E665A',
    wallRim: '#A89C88',
    wallFace: '#3A342D',
    baseboard: '#1D1915',
    accent: '#F59E0B'
  },
  skybridge: {
    void: '#050A18',
    slab: '#15233A',
    slabRim: '#3E6791',
    wallTop: '#5D7FA6',
    wallRim: '#B4D3F2',
    wallFace: '#27405F',
    baseboard: '#132136',
    accent: '#38BDF8'
  },
  corporate: {
    void: '#090912',
    slab: '#1C1B2A',
    slabRim: '#3D3A55',
    wallTop: '#77728F',
    wallRim: '#BDB7D6',
    wallFace: '#3B3750',
    baseboard: '#1C1A29',
    accent: '#A78BFA'
  },
  rooftop: {
    void: '#040D10',
    slab: '#14282B',
    slabRim: '#37605F',
    wallTop: '#5F8A88',
    wallRim: '#B5DAD4',
    wallFace: '#27474A',
    baseboard: '#112426',
    accent: '#34D399'
  }
};

function parse(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.replace(/./g, '$&$&') : h;
  const n = Number.parseInt(full.slice(0, 6), 16);
  return Number.isNaN(n) ? [128, 128, 128] : [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgba(hex: string, alpha: number): string {
  const [r, g, b] = parse(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
}

/** Blends two hex colors; t = 0 gives `a`, t = 1 gives `b`. */
export function mix(a: string, b: string, t: number): string {
  const ca = parse(a);
  const cb = parse(b);
  return `rgb(${ca.map((v, i) => Math.round(v + (cb[i] - v) * t)).join(', ')})`;
}

/** Stable pseudo-random value in [0, 1) so baked art looks the same every time. */
export function hash(seed: number): number {
  let x = (seed ^ 0x9e3779b9) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b) >>> 0;
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35) >>> 0;
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}

export function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}
