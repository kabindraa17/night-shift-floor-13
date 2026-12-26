export type BindableAction =
  | 'moveUp'
  | 'moveDown'
  | 'moveLeft'
  | 'moveRight'
  | 'interact'
  | 'report'
  | 'takedown'
  | 'primary'
  | 'secondary'
  | 'shaft'
  | 'sabotage'
  | 'map'
  | 'emote'
  | 'radio'
  | 'sneak'
  | 'light'
  | 'lure'
  | 'haunt'
  | 'knock'
  | 'write'
  | 'spectate';

export type KeyBindings = Record<BindableAction, string>;

export const ACTION_LABELS: ReadonlyArray<{ action: BindableAction; label: string }> = [
  { action: 'moveUp', label: 'Move up' },
  { action: 'moveDown', label: 'Move down' },
  { action: 'moveLeft', label: 'Move left' },
  { action: 'moveRight', label: 'Move right' },
  { action: 'interact', label: 'Use / hold to repair' },
  { action: 'report', label: 'Report body' },
  { action: 'takedown', label: 'Takedown / stun' },
  { action: 'primary', label: 'Role ability' },
  { action: 'secondary', label: 'Second ability' },
  { action: 'shaft', label: 'Enter / exit vent' },
  { action: 'sabotage', label: 'Sabotage menu' },
  { action: 'map', label: 'Floorplan map' },
  { action: 'emote', label: 'Emote wheel' },
  { action: 'radio', label: 'Walkie-talkie' },
  { action: 'sneak', label: 'Sneak (hold)' },
  { action: 'light', label: 'Flashlight on / off' },
  { action: 'lure', label: 'Plant a lure (killers)' },
  { action: 'haunt', label: 'Flicker lights (ghost)' },
  { action: 'knock', label: 'Knock on a door (ghost)' },
  { action: 'write', label: 'Write on a board (ghost)' },
  { action: 'spectate', label: 'Spectate next (ghost)' }
];

export const DEFAULT_BINDINGS: Readonly<KeyBindings> = {
  moveUp: 'KeyW',
  moveDown: 'KeyS',
  moveLeft: 'KeyA',
  moveRight: 'KeyD',
  interact: 'KeyE',
  report: 'KeyR',
  takedown: 'KeyQ',
  primary: 'KeyF',
  secondary: 'KeyG',
  shaft: 'KeyV',
  sabotage: 'Tab',
  map: 'KeyM',
  emote: 'KeyT',
  radio: 'KeyN',
  sneak: 'ShiftLeft',
  light: 'KeyL',
  lure: 'KeyZ',
  haunt: 'KeyH',
  knock: 'KeyK',
  write: 'KeyB',
  spectate: 'KeyC'
};

const ACTIONS = Object.keys(DEFAULT_BINDINGS) as BindableAction[];

/** The arrow keys always move, whatever WASD is bound to. */
const ARROWS: Record<string, BindableAction> = {
  ArrowUp: 'moveUp',
  ArrowDown: 'moveDown',
  ArrowLeft: 'moveLeft',
  ArrowRight: 'moveRight'
};

/** Keys with a fixed job (menus, cameras, vents, emotes) or that belong to the browser. */
export function isReservedCode(code: string): boolean {
  return (
    code === '' ||
    code === 'Escape' ||
    code === 'Enter' ||
    code in ARROWS ||
    /^(Digit|Numpad)\d$/.test(code) ||
    /^(Meta|Control|Alt|OS|F\d+)/.test(code)
  );
}

export function actionForCode(bindings: KeyBindings, code: string): BindableAction | null {
  if (code in ARROWS) return ARROWS[code];
  return ACTIONS.find(a => bindings[a] === code) ?? null;
}

export function isMoveAction(action: BindableAction | null): boolean {
  return action === 'moveUp' || action === 'moveDown' || action === 'moveLeft' || action === 'moveRight';
}

export type RebindResult =
  | { kind: 'ok'; bindings: KeyBindings }
  | { kind: 'reserved' }
  | { kind: 'conflict'; with: BindableAction };

export function rebind(bindings: KeyBindings, action: BindableAction, code: string): RebindResult {
  if (isReservedCode(code)) return { kind: 'reserved' };
  const holder = ACTIONS.find(a => a !== action && bindings[a] === code);
  if (holder) return { kind: 'conflict', with: holder };
  return { kind: 'ok', bindings: { ...bindings, [action]: code } };
}

/** Gives `action` the key held by `other`, and `other` the key `action` had. */
export function swapBindings(bindings: KeyBindings, action: BindableAction, other: BindableAction): KeyBindings {
  return { ...bindings, [action]: bindings[other], [other]: bindings[action] };
}

/** Actions missing from bindings saved by older versions of the game. */
const ADDED_LATER: ReadonlySet<string> = new Set(['sneak', 'light', 'lure', 'knock', 'write', 'radio']);
const SPARE_KEYS = [...'ZXCVBNMJKLUIOPYGHTFQERWASD'].map(letter => `Key${letter}`);

/**
 * Saved bindings may be stale or hand-edited. A newer action whose default key the player already uses moves to a
 * spare key; any other problem resets the whole set so no action is left without a key.
 */
export function sanitizeBindings(raw: unknown): KeyBindings {
  if (typeof raw !== 'object' || raw === null) return { ...DEFAULT_BINDINGS };
  const source = raw as Partial<Record<BindableAction, unknown>>;
  const out: KeyBindings = { ...DEFAULT_BINDINGS };
  const unsaved: BindableAction[] = [];
  for (const action of ACTIONS) {
    const code = source[action];
    if (typeof code === 'string' && !isReservedCode(code)) out[action] = code;
    else if (code === undefined && ADDED_LATER.has(action)) unsaved.push(action);
  }
  for (const action of unsaved) {
    if (!ACTIONS.some(a => a !== action && out[a] === out[action])) continue;
    const used = new Set(Object.values(out));
    out[action] = SPARE_KEYS.find(code => !used.has(code)) ?? out[action];
  }
  return new Set(Object.values(out)).size === ACTIONS.length ? out : { ...DEFAULT_BINDINGS };
}

const NAMED_KEYS: Record<string, string> = {
  Space: 'SPACE',
  Tab: 'TAB',
  Backspace: 'BKSP',
  ShiftLeft: 'L-SHIFT',
  ShiftRight: 'R-SHIFT',
  CapsLock: 'CAPS',
  Backquote: '`',
  Minus: '-',
  Equal: '=',
  BracketLeft: '[',
  BracketRight: ']',
  Backslash: '\\',
  Semicolon: ';',
  Quote: "'",
  Comma: ',',
  Period: '.',
  Slash: '/'
};

export function keyLabel(code: string): string {
  if (code in NAMED_KEYS) return NAMED_KEYS[code];
  const letter = /^Key([A-Z])$/.exec(code);
  return letter ? letter[1] : code.toUpperCase();
}

export function moveKeysLabel(b: KeyBindings): string {
  const labels = [b.moveUp, b.moveLeft, b.moveDown, b.moveRight].map(keyLabel);
  return labels.join(labels.every(l => l.length === 1) ? '' : '/');
}
