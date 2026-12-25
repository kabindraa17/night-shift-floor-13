import { useSyncExternalStore } from 'react';
import { DEFAULT_BINDINGS, keyLabel, sanitizeBindings, type BindableAction, type KeyBindings } from './bindings';

export type MotionPreference = 'system' | 'reduced' | 'full';

export interface Settings {
  bindings: KeyBindings;
  motion: MotionPreference;
  uiScale: number;
  /** Adds the color's name to player labels. */
  colorNames: boolean;
}

export const UI_SCALE_MIN = 0.8;
export const UI_SCALE_MAX = 1.3;

const STORAGE_KEY = 'ns13.settings';
const motionQuery =
  typeof window !== 'undefined' && window.matchMedia
    ? window.matchMedia('(prefers-reduced-motion: reduce)')
    : null;

function sanitize(raw: unknown): Settings {
  const s = (typeof raw === 'object' && raw !== null ? raw : {}) as Partial<Record<keyof Settings, unknown>>;
  return {
    bindings: sanitizeBindings(s.bindings),
    motion: s.motion === 'reduced' || s.motion === 'full' ? s.motion : 'system',
    uiScale:
      typeof s.uiScale === 'number' && Number.isFinite(s.uiScale)
        ? Math.min(UI_SCALE_MAX, Math.max(UI_SCALE_MIN, s.uiScale))
        : 1,
    colorNames: s.colorNames === true
  };
}

function load(): Settings {
  try {
    return sanitize(JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? 'null'));
  } catch {
    return sanitize(null);
  }
}

let current: Settings = load();
const listeners = new Set<() => void>();

/** For code outside React, such as the canvas renderer. Components should use `useSettings`. */
export function getSettings(): Settings {
  return current;
}

export function isReducedMotion(): boolean {
  return current.motion === 'reduced' || (current.motion === 'system' && Boolean(motionQuery?.matches));
}

/** Label of the key bound to an action, for prompts such as `[E]`. */
export function keyFor(action: BindableAction): string {
  return keyLabel(current.bindings[action]);
}

function applyToDocument(): void {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.reducedMotion = String(isReducedMotion());
  document.documentElement.style.setProperty('--ns13-ui-scale', String(current.uiScale));
}

export function updateSettings(patch: Partial<Settings>): void {
  current = sanitize({ ...current, ...patch });
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(current));
  } catch {
    // Settings still apply for this session when storage is unavailable
  }
  applyToDocument();
  for (const fn of listeners) fn();
}

export function resetBindings(): void {
  updateSettings({ bindings: { ...DEFAULT_BINDINGS } });
}

function subscribe(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function useSettings(): Settings {
  return useSyncExternalStore(subscribe, getSettings);
}

export function useReducedMotion(): boolean {
  return useSyncExternalStore(subscribe, isReducedMotion);
}

motionQuery?.addEventListener('change', () => {
  applyToDocument();
  for (const fn of listeners) fn();
});
applyToDocument();
