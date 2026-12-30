import { describe, expect, it } from 'vitest';
import { TASK_DEFS } from '@ns13/shared';
import { LIFT_WINDOW_MS, judgeLift, makeBaths } from '../client/src/components/tasks/puzzles/filmBaths';
import { LOG_START_MIN, handAngles, hourText, makeNightLog, minuteText, turnDial } from '../client/src/components/tasks/puzzles/nightLog';
import {
  HOLD_DEG_PER_SEC,
  OPEN_VALVE,
  PIPE_COUNT,
  SHUT_DEG,
  pickRattlingPipe,
  settleValve,
  turnBetween,
  turnValve,
  type Valve
} from '../client/src/components/tasks/puzzles/pipeValve';
import { PANELS, fewestFlips, flipSwitch, makePanel, neighboursOf } from '../client/src/components/tasks/puzzles/tripSwitches';

/** A repeatable stand-in for Math.random. */
function seeded(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}
const many = <T,>(make: (rnd: () => number) => T, count = 400): T[] => {
  const rnd = seeded(13);
  return Array.from({ length: count }, () => make(rnd));
};

describe('night log', () => {
  it('always needs correcting, and stays inside the shift', () => {
    const puzzles = many(makeNightLog);
    for (const p of puzzles) {
      expect(p.errorMin).not.toBe(0);
      expect(p.shownMin - p.errorMin).toBe(p.realMin);
      expect(p.realMin).toBeGreaterThan(LOG_START_MIN);
      for (const t of [p.realMin, p.shownMin]) {
        expect(t % 5).toBe(0);
        expect(t).toBeGreaterThanOrEqual(0);
        expect(t).toBeLessThan(360);
      }
    }
    expect(puzzles.some(p => p.errorMin > 0)).toBe(true);
    expect(puzzles.some(p => p.errorMin < 0)).toBe(true);
    for (const edge of [0, 0.999999]) expect(makeNightLog(() => edge).realMin).toBeLessThanOrEqual(355);
  });

  it('can be dialled in from the starting time', () => {
    for (const { realMin } of many(makeNightLog)) {
      let t = LOG_START_MIN;
      while (Math.floor(t / 60) !== Math.floor(realMin / 60)) t = turnDial(t, 'hour', 1);
      for (let i = 0; i < 12 && t !== realMin; i++) t = turnDial(t, 'minute', -1);
      expect(t).toBe(realMin);
    }
  });

  it('wraps its dials and reads as a clock', () => {
    expect(turnDial(0, 'hour', -1)).toBe(300);
    expect(turnDial(300, 'hour', 1)).toBe(0);
    expect(turnDial(60, 'minute', -1)).toBe(115);
    expect(`${hourText(5)}:${minuteText(5)}`).toBe('12:05');
    expect(`${hourText(205)}:${minuteText(205)}`).toBe('3:25');
    expect(handAngles(210)).toEqual({ hour: 105, minute: 180 });
  });
});

describe('trip switches', () => {
  it('has a different panel for every step of the task', () => {
    expect(PANELS).toHaveLength(TASK_DEFS.trip_switches.steps);
    expect(new Set(PANELS.map(p => `${p.cols}x${p.rows}`)).size).toBe(PANELS.length);
  });

  it.each(PANELS)('is never already solved and always solvable in the promised flips ($cols x $rows)', shape => {
    for (const panel of many(rnd => makePanel(shape, rnd), 60)) {
      expect(panel).toHaveLength(shape.cols * shape.rows);
      expect(panel.every(Boolean)).toBe(false);
      const flips = fewestFlips(shape, panel) ?? [];
      expect(flips).toHaveLength(shape.flips);
      expect(flips.reduce((on, i) => flipSwitch(shape, on, i), panel).every(Boolean)).toBe(true);
    }
  });

  it.each(PANELS)('can still be finished after any flips a player makes ($cols x $rows)', shape => {
    const rnd = seeded(7);
    let on = makePanel(shape, rnd);
    for (let i = 0; i < 25; i++) {
      on = flipSwitch(shape, on, Math.floor(rnd() * on.length));
      expect(fewestFlips(shape, on)).not.toBeNull();
    }
  });

  it('wires neighbours both ways and never across an edge', () => {
    for (const shape of PANELS) {
      for (let i = 0; i < shape.cols * shape.rows; i++) {
        for (const n of neighboursOf(shape, i)) expect(neighboursOf(shape, n)).toContain(i);
      }
    }
    expect(neighboursOf(PANELS[0], 2)).toEqual([1, 5]);
  });
});

describe('pipe valve', () => {
  /** Holds the turn button in a repeating on/off rhythm until the valve shuts or bangs. */
  const play = (onMs: number, offMs: number) => {
    let valve: Valve = OPEN_VALVE;
    for (let ms = 0; ms < 60_000; ms += 20) {
      valve = settleValve(valve, 20);
      if (ms % (onMs + offMs) < onMs) {
        const res = turnValve(valve, (HOLD_DEG_PER_SEC * 20) / 1000);
        if (res.banged) return 'bang';
        valve = res.valve;
      }
      if (valve.turned >= SHUT_DEG) return ms / 1000;
    }
    return 'never';
  };

  it('bangs when rushed and shuts in a few seconds when eased', () => {
    expect(play(60_000, 0)).toBe('bang');
    const sec = play(1000, 800);
    expect(sec).toBeGreaterThan(TASK_DEFS.quiet_pipes.minStepSec);
    expect(sec).toBeLessThan(8);
    expect(play(150, 300)).toBeTypeOf('number');
  });

  it('loses only part of the work to a bang', () => {
    const { valve, banged } = turnValve({ turned: 300, noise: 95 }, 20);
    expect(banged).toBe(true);
    expect(valve.noise).toBe(0);
    expect(valve.turned).toBeGreaterThan(200);
    expect(turnValve({ turned: 10, noise: 99 }, 20).valve.turned).toBe(0);
  });

  it('ignores turning the wrong way and follows the pointer past the top', () => {
    expect(turnValve({ turned: 50, noise: 5 }, -30).valve).toEqual({ turned: 50, noise: 5 });
    expect(turnBetween(170, -170)).toBe(20);
    expect(turnBetween(-170, 170)).toBe(-20);
  });

  it('can pick any pipe', () => {
    expect(new Set(many(pickRattlingPipe)).size).toBe(PIPE_COUNT);
    expect(pickRattlingPipe(() => 0.999999)).toBe(PIPE_COUNT - 1);
  });
});

describe('film baths', () => {
  it('always leaves time to lift the print, and never starts ready', () => {
    for (const baths of many(makeBaths)) {
      expect(baths).toHaveLength(3);
      for (const b of baths) {
        expect(judgeLift(b, 0)).toBe('pale');
        expect(judgeLift(b, b.readyMs - 1)).toBe('pale');
        expect(judgeLift(b, b.readyMs)).toBe('good');
        expect(judgeLift(b, b.readyMs + LIFT_WINDOW_MS - 1)).toBe('good');
        expect(judgeLift(b, b.ruinedMs)).toBe('dark');
      }
      // Done well, it takes at least as long as the server asks for
      expect(baths.reduce((sum, b) => sum + b.readyMs, 0) / 1000).toBeGreaterThan(TASK_DEFS.develop_photo.minStepSec);
    }
  });
});
