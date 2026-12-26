import { useEffect } from 'react';
import {
  GHOST_CONSTANTS,
  GHOST_WORDS,
  NIGHT_CONSTANTS,
  doorwayToKnock,
  nearestWhiteboard,
  type ArenaBlueprint,
  type PlayerPrivateState,
  type Vec2
} from '@ns13/shared';
import { DoorOpen, MoveUp, PenLine, X, Zap, type LucideIcon } from 'lucide-react';
import type { GameActions } from '../net/gameActions';
import { keyLabel } from '../settings/bindings';
import { useSettings } from '../settings/settings';

interface GhostPanelProps {
  arena: ArenaBlueprint;
  privateState: PlayerPrivateState;
  position: Vec2 | null;
  /** Moves the panel clear of the on-screen joysticks. */
  aboveJoystick: boolean;
  pickerOpen: boolean;
  onPickerChange: (open: boolean) => void;
  actions: GameActions;
}

const PX_PER_METRE = 40;

interface HauntButtonProps {
  Icon: LucideIcon;
  label: string;
  keyCap: string;
  cost: number;
  waitSec: number;
  disabled: boolean;
  title: string;
  onClick: () => void;
}

function HauntButton({ Icon, label, keyCap, cost, waitSec, disabled, title, onClick }: HauntButtonProps) {
  return (
    <button
      type="button"
      disabled={disabled}
      title={title}
      onClick={e => {
        e.currentTarget.blur();
        onClick();
      }}
      className="flex min-h-14 flex-1 touch-manipulation flex-col items-center justify-center rounded-lg border border-violet-400/60 bg-violet-950/80 px-1 py-1.5 font-mono text-violet-100 transition hover:bg-violet-900 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
    >
      <span className="flex items-center gap-1 text-[11px] max-sm:flex-col max-sm:gap-0.5 font-black">
        <Icon className="h-3.5 w-3.5" />
        {label}
      </span>
      <span className="mt-0.5 text-[10px] font-bold whitespace-nowrap text-violet-300">
        {waitSec > 0 ? `${Math.ceil(waitSec)}s` : `[${keyCap}] ${cost}`}
      </span>
    </button>
  );
}

export function GhostPanel({
  arena,
  privateState,
  position,
  aboveJoystick,
  pickerOpen,
  onPickerChange,
  actions
}: GhostPanelProps) {
  const { bindings } = useSettings();
  const energy = privateState.night.ghostEnergy;
  const wait = privateState.night.ghostWaitSec;
  const board = position ? nearestWhiteboard(arena, position) : null;
  const boardInReach = board !== null && board.dist <= GHOST_CONSTANTS.WRITE_REACH;

  useEffect(() => {
    if (pickerOpen && !boardInReach) onPickerChange(false);
  }, [pickerOpen, boardInReach, onPickerChange]);

  useEffect(() => () => onPickerChange(false), [onPickerChange]);

  // Null when the host has turned haunting off
  if (energy === null) return null;

  const cost = NIGHT_CONSTANTS.GHOST_COST;
  const flickerWait = Math.max(wait, privateState.hauntCooldownSec ?? 0);
  const doorInReach = position !== null && doorwayToKnock(arena, position) !== null;
  const canWrite = boardInReach && wait <= 0 && energy >= cost.write;

  let boardHint: { text: string; angle: number } | null = null;
  if (board && position && !boardInReach) {
    const cx = board.prop.x + board.prop.width / 2;
    const cy = board.prop.y + board.prop.height / 2;
    const roomName = arena.rooms.find(
      r => cx >= r.x && cx <= r.x + r.width && cy >= r.y && cy <= r.y + r.height
    )?.name;
    boardHint = {
      text: `Whiteboard: ${roomName ? `${roomName}, ` : ''}${Math.max(1, Math.round(board.dist / PX_PER_METRE))} m`,
      angle: Math.atan2(cy - position.y, cx - position.x) + Math.PI / 2
    };
  }

  return (
    <div
      className={`absolute z-20 rounded-xl border-2 border-violet-400/45 bg-[#0B0F19]/92 p-2 shadow-2xl ${
        aboveJoystick
          ? 'bottom-60 left-3 w-48 sm:bottom-48 sm:left-1/2 sm:w-64 sm:-translate-x-1/2 [@media(max-height:500px)]:bottom-3!'
          : 'bottom-24 left-1/2 w-64 -translate-x-1/2'
      }`}
    >
      {pickerOpen && boardInReach && (
        <div className="absolute inset-x-0 bottom-full mb-2 rounded-xl border-2 border-violet-400/60 bg-[#0B0F19]/97 p-2 shadow-2xl">
          <div className="mb-1.5 flex items-center justify-between font-mono text-[11px] font-bold text-violet-200">
            <span>Write one word</span>
            <button
              type="button"
              aria-label="Close"
              onClick={() => onPickerChange(false)}
              className="rounded p-1.5 text-slate-400 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {GHOST_WORDS.map(word => (
              <button
                key={word}
                type="button"
                disabled={!canWrite}
                onClick={() => {
                  actions.night({ kind: 'ghost_write', word });
                  onPickerChange(false);
                }}
                className="min-h-9 touch-manipulation rounded-md border border-slate-500 bg-slate-100 font-mono text-[10.5px] font-black text-red-700 transition hover:bg-white active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {word}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="mb-1 flex items-center justify-between font-mono text-[10px] font-black tracking-wider text-violet-200 uppercase">
        <span>Ghost energy</span>
        <span>
          {energy}/{NIGHT_CONSTANTS.GHOST_ENERGY_MAX}
        </span>
      </div>
      <div
        role="meter"
        aria-label="Ghost energy"
        aria-valuemin={0}
        aria-valuemax={NIGHT_CONSTANTS.GHOST_ENERGY_MAX}
        aria-valuenow={energy}
        className="mb-2 h-2 overflow-hidden rounded-full bg-slate-800"
      >
        <div
          className="h-full rounded-full bg-violet-400 transition-[width] duration-300 motion-reduce:transition-none"
          style={{ width: `${(energy / NIGHT_CONSTANTS.GHOST_ENERGY_MAX) * 100}%` }}
        />
      </div>

      <div className="flex gap-1.5">
        <HauntButton
          Icon={Zap}
          label="Flicker"
          keyCap={keyLabel(bindings.haunt)}
          cost={cost.flicker}
          waitSec={flickerWait}
          disabled={flickerWait > 0 || energy < cost.flicker}
          title="Flicker the lights around you"
          onClick={actions.haunt}
        />
        <HauntButton
          Icon={DoorOpen}
          label="Knock"
          keyCap={keyLabel(bindings.knock)}
          cost={cost.knock}
          waitSec={wait}
          disabled={wait > 0 || energy < cost.knock || !doorInReach}
          title={doorInReach ? 'Knock on the nearest door' : 'No door close enough'}
          onClick={() => actions.night({ kind: 'ghost_knock' })}
        />
        <HauntButton
          Icon={PenLine}
          label="Write"
          keyCap={keyLabel(bindings.write)}
          cost={cost.write}
          waitSec={wait}
          disabled={!canWrite}
          title={boardInReach ? 'Write a word on this whiteboard' : 'Move to a whiteboard first'}
          onClick={() => onPickerChange(!pickerOpen)}
        />
      </div>

      <div className="mt-1.5 flex items-center justify-center gap-1 truncate font-mono text-[10px] text-slate-400">
        {boardHint ? (
          <>
            <MoveUp className="h-3 w-3 shrink-0" style={{ transform: `rotate(${boardHint.angle}rad)` }} />
            <span className="truncate">{boardHint.text}</span>
          </>
        ) : (
          <span>{energy < cost.flicker ? 'Finish tasks to earn energy' : board ? 'Whiteboard in reach' : ''}</span>
        )}
      </div>
    </div>
  );
}
