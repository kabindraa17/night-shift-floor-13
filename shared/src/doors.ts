import type { ArenaBlueprint, WallSegment } from './types.js';

interface Interval {
  start: number;
  end: number;
}

function mergeIntervals(intervals: Interval[]): Interval[] {
  if (intervals.length <= 1) return intervals;
  const sorted = [...intervals].sort((a, b) => a.start - b.start);
  const merged: Interval[] = [{ ...sorted[0] }];
  for (let i = 1; i < sorted.length; i++) {
    const cur = sorted[i];
    const last = merged[merged.length - 1];
    if (cur.start <= last.end + 1) {
      last.end = Math.max(last.end, cur.end);
    } else {
      merged.push({ ...cur });
    }
  }
  return merged;
}

function collectGaps(spanStart: number, spanEnd: number, covered: Interval[]): Interval[] {
  const clipped: Interval[] = [];
  for (const iv of covered) {
    const s = Math.max(spanStart, iv.start);
    const e = Math.min(spanEnd, iv.end);
    if (e > s) clipped.push({ start: s, end: e });
  }
  const merged = mergeIntervals(clipped);
  const gaps: Interval[] = [];
  let cursor = spanStart;
  for (const iv of merged) {
    if (iv.start - cursor >= 20) {
      gaps.push({ start: cursor, end: iv.start });
    }
    cursor = Math.max(cursor, iv.end);
  }
  if (spanEnd - cursor >= 20) {
    gaps.push({ start: cursor, end: spanEnd });
  }
  return gaps;
}

/**
 * Computes SOLID doorway seal segments along all 4 perimeter edges of a room zone.
 * Any uncovered gap >= 20px along a room's boundary becomes a magnetic lockdown door.
 */
export function computeRoomDoorways(arena: ArenaBlueprint, roomId: string): WallSegment[] {
  const room = arena.rooms.find(r => r.id === roomId);
  if (!room) return [];

  const xMin = room.x;
  const xMax = room.x + room.width;
  const yMin = room.y;
  const yMax = room.y + room.height;

  const topCov: Interval[] = [];
  const bottomCov: Interval[] = [];
  const leftCov: Interval[] = [];
  const rightCov: Interval[] = [];

  for (const w of arena.walls) {
    const isHorizontal = Math.abs(w.y1 - w.y2) <= 1;
    const isVertical = Math.abs(w.x1 - w.x2) <= 1;

    if (isHorizontal) {
      const y = (w.y1 + w.y2) * 0.5;
      const start = Math.min(w.x1, w.x2);
      const end = Math.max(w.x1, w.x2);
      if (Math.abs(y - yMin) <= 1) topCov.push({ start, end });
      if (Math.abs(y - yMax) <= 1) bottomCov.push({ start, end });
    }
    if (isVertical) {
      const x = (w.x1 + w.x2) * 0.5;
      const start = Math.min(w.y1, w.y2);
      const end = Math.max(w.y1, w.y2);
      if (Math.abs(x - xMin) <= 1) leftCov.push({ start, end });
      if (Math.abs(x - xMax) <= 1) rightCov.push({ start, end });
    }
  }

  const doors: WallSegment[] = [];

  collectGaps(xMin, xMax, topCov).forEach((gap, i) => {
    doors.push({
      id: `lock_${roomId}_top_${i}`,
      x1: gap.start,
      y1: yMin,
      x2: gap.end,
      y2: yMin,
      kind: 'SOLID'
    });
  });

  collectGaps(xMin, xMax, bottomCov).forEach((gap, i) => {
    doors.push({
      id: `lock_${roomId}_bottom_${i}`,
      x1: gap.start,
      y1: yMax,
      x2: gap.end,
      y2: yMax,
      kind: 'SOLID'
    });
  });

  collectGaps(yMin, yMax, leftCov).forEach((gap, i) => {
    doors.push({
      id: `lock_${roomId}_left_${i}`,
      x1: xMin,
      y1: gap.start,
      x2: xMin,
      y2: gap.end,
      kind: 'SOLID'
    });
  });

  collectGaps(yMin, yMax, rightCov).forEach((gap, i) => {
    doors.push({
      id: `lock_${roomId}_right_${i}`,
      x1: xMax,
      y1: gap.start,
      x2: xMax,
      y2: gap.end,
      kind: 'SOLID'
    });
  });

  return doors;
}

/**
 * Deduplicates and returns all interior doorway openings across the entire arena
 * for architectural door-frame, jamb, and caution-threshold rendering.
 */
export function computeAllDoorways(arena: ArenaBlueprint): WallSegment[] {
  const seen = new Set<string>();
  const out: WallSegment[] = [];

  for (const room of arena.rooms) {
    const doors = computeRoomDoorways(arena, room.id);
    for (const d of doors) {
      const a = `${Math.round(Math.min(d.x1, d.x2))},${Math.round(Math.min(d.y1, d.y2))}`;
      const b = `${Math.round(Math.max(d.x1, d.x2))},${Math.round(Math.max(d.y1, d.y2))}`;
      const key = `${a}|${b}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(d);
    }
  }

  return out;
}
