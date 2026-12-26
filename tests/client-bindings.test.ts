import { describe, expect, it } from 'vitest';
import {
  DEFAULT_BINDINGS,
  actionForCode,
  keyLabel,
  moveKeysLabel,
  rebind,
  sanitizeBindings,
  swapBindings
} from '../client/src/settings/bindings';

describe('key bindings', () => {
  it('has no conflicts by default', () => {
    expect(new Set(Object.values(DEFAULT_BINDINGS)).size).toBe(Object.keys(DEFAULT_BINDINGS).length);
  });

  it('rebinds a free key and stops answering to the old one', () => {
    const res = rebind(DEFAULT_BINDINGS, 'interact', 'Space');
    if (res.kind !== 'ok') throw new Error(res.kind);
    expect(actionForCode(res.bindings, 'Space')).toBe('interact');
    expect(actionForCode(res.bindings, 'KeyE')).toBeNull();
  });

  it('reports which action already holds a key, and can swap them', () => {
    expect(rebind(DEFAULT_BINDINGS, 'interact', 'KeyR')).toEqual({ kind: 'conflict', with: 'report' });
    const swapped = swapBindings(DEFAULT_BINDINGS, 'interact', 'report');
    expect(swapped.interact).toBe('KeyR');
    expect(swapped.report).toBe('KeyE');
  });

  it('accepts the key an action already has', () => {
    expect(rebind(DEFAULT_BINDINGS, 'map', 'KeyM').kind).toBe('ok');
  });

  it.each(['Escape', 'Digit1', 'ArrowUp', 'MetaLeft', 'F5'])('refuses reserved key %s', code => {
    expect(rebind(DEFAULT_BINDINGS, 'map', code).kind).toBe('reserved');
  });

  it('always moves with the arrow keys', () => {
    expect(actionForCode({ ...DEFAULT_BINDINGS, moveUp: 'KeyI' }, 'ArrowUp')).toBe('moveUp');
  });

  it('falls back to defaults when saved bindings are broken', () => {
    expect(sanitizeBindings(null)).toEqual(DEFAULT_BINDINGS);
    expect(sanitizeBindings({ interact: 5, map: 'Escape' })).toEqual(DEFAULT_BINDINGS);
    expect(sanitizeBindings({ interact: 'KeyR' })).toEqual(DEFAULT_BINDINGS);
    expect(sanitizeBindings({ interact: 'KeyX' }).interact).toBe('KeyX');
  });

  it('keeps a returning player\'s keys when a newer action wants one of them', () => {
    const { knock: _knock, write: _write, ...older } = DEFAULT_BINDINGS;
    const res = sanitizeBindings({ ...older, interact: 'KeyK', map: 'KeyB' });
    expect(res).toMatchObject({ interact: 'KeyK', map: 'KeyB', report: 'KeyR' });
    expect(new Set(Object.values(res)).size).toBe(Object.keys(DEFAULT_BINDINGS).length);
  });

  it('labels keys for prompts', () => {
    expect(keyLabel('KeyE')).toBe('E');
    expect(keyLabel('Space')).toBe('SPACE');
    expect(moveKeysLabel(DEFAULT_BINDINGS)).toBe('WASD');
    expect(moveKeysLabel({ ...DEFAULT_BINDINGS, moveUp: 'Space' })).toBe('SPACE/A/S/D');
  });
});
