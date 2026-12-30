import type { ChatMessage } from '@ns13/shared';

/** Which chat messages show as speech bubbles, for how long, and where they fit. */

export interface HeardLine {
  message: ChatMessage;
  untilMs: number;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface PlacedBubble extends Rect {
  line: HeardLine;
  /** How many lines of text there is room for. The rest is in the chat log. */
  maxLines: number;
  /** The point above the speaker's name that the bubble belongs to. */
  toX: number;
  toY: number;
}

export interface Speaker {
  x: number;
  /** Top of their name tag. */
  y: number;
}

const BASE_MS = 3500;
const PER_CHAR_MS = 45;

const CHAR_W = 6.6;
const LINE_H = 16;
const PAD_X = 20;
const PAD_Y = 12;
const GAP = 5;
/** Covering a face is as bad as standing about this many face widths further from the speaker. */
const FACE_COST = 0.9;

/** Longer messages stay longer: 3.5 seconds for one word, about 10 for the longest message. */
export function readingMs(text: string): number {
  return BASE_MS + text.length * PER_CHAR_MS;
}

/** Adds messages that just arrived. A person has one bubble, so their newest message replaces the last. */
export function hear(heard: readonly HeardLine[], arrived: readonly ChatMessage[], nowMs: number): HeardLine[] {
  const spoken = arrived.filter(m => m.channel === 'living');
  const next = [...heard, ...spoken.map(message => ({ message, untilMs: nowMs + readingMs(message.text) }))];
  return next.filter(
    (line, i) => line.untilMs > nowMs && !next.slice(i + 1).some(l => l.message.senderId === line.message.senderId)
  );
}

interface BubbleSize {
  w: number;
  h: number;
  lines: number;
}

/** A size the text is sure to fit in, so nothing has to be measured before it is placed. */
export function bubbleSize(text: string, maxWidth: number, maxLines = Infinity): BubbleSize {
  const w = Math.min(maxWidth, Math.max(56, Math.ceil(text.length * CHAR_W) + PAD_X));
  const perLine = Math.max(1, Math.floor((w - PAD_X) / CHAR_W));
  // Words that do not fit leave a gap at the end of a line, so a wrapped text needs some spare room.
  const needed = text.length <= perLine ? 1 : Math.ceil((text.length * 1.15) / perLine);
  const lines = Math.min(needed, maxLines);
  return { w, h: lines * LINE_H + PAD_Y, lines };
}

const overlaps = (a: Rect, b: Rect): boolean =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

function findPlace(
  speaker: Speaker,
  size: BubbleSize,
  taken: readonly Rect[],
  faces: readonly Rect[],
  bounds: { w: number; h: number }
): Rect | null {
  const clampX = (x: number): number => Math.max(4, Math.min(bounds.w - size.w - 4, x));
  const slides = [0, -0.25, 0.25, -0.5, 0.5, -0.9, 0.9, -1.5, 1.5].map(s => clampX(speaker.x - size.w / 2 + s * size.w));
  const faceCost = FACE_COST * (faces[0]?.w ?? 0);
  let best: Rect | null = null;
  let bestCost = Infinity;
  for (let y = speaker.y - GAP - size.h; y >= 2; y -= 6) {
    for (const x of slides) {
      const rect = { x, y, w: size.w, h: size.h };
      const aside = Math.max(0, x - speaker.x, speaker.x - (x + size.w));
      const cost = Math.hypot(aside, speaker.y - y - size.h) + faceCost * faces.filter(f => overlaps(rect, f)).length;
      if (cost < bestCost && !taken.some(t => overlaps(rect, t))) {
        best = rect;
        bestCost = cost;
      }
    }
  }
  return best;
}

/**
 * Puts each bubble close above its speaker without covering a name or another bubble, and off faces if it can.
 * Older bubbles are placed first so they stay put. When the newest finds no room, the oldest makes way.
 * If it has the car to itself and still does not fit, it is cut short, since the log has all of it.
 */
export function placeBubbles(
  heard: readonly HeardLine[],
  speakers: ReadonlyMap<string, Speaker>,
  names: readonly Rect[],
  faces: readonly Rect[],
  bounds: { w: number; h: number },
  maxBubbles: number
): PlacedBubble[] {
  const widths = [Math.min(230, bounds.w * 0.62), Math.min(380, bounds.w - 8)];
  let lines = heard.filter(l => speakers.has(l.message.senderId)).slice(-maxBubbles);
  while (lines.length > 0) {
    const placed: PlacedBubble[] = [];
    for (const line of lines) {
      const speaker = speakers.get(line.message.senderId);
      if (!speaker) continue;
      const { text } = line.message;
      const sizes = widths.map(w => bubbleSize(text, w));
      if (lines.length === 1) sizes.push(...[3, 2, 1].map(n => bubbleSize(text, widths[1], n)));
      for (const size of sizes) {
        const place = findPlace(speaker, size, [...names, ...placed], faces, bounds);
        if (!place) continue;
        placed.push({ ...place, line, maxLines: size.lines, toX: speaker.x, toY: speaker.y });
        break;
      }
    }
    if (placed.some(p => p.line === lines[lines.length - 1])) return placed;
    lines = lines.slice(1);
  }
  return [];
}
