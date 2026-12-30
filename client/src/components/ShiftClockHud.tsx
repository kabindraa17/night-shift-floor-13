import { OFFER_HOURS, SHIFT_CLOCK_CONSTANTS, SHIFT_HOURS, formatShiftTime, type ShiftClockView } from '@ns13/shared';
import { BatteryLow, BatteryMedium, DoorClosed, MoonStar } from 'lucide-react';

interface ShiftClockHudProps {
  clock: ShiftClockView | null;
  taskBarPct: number;
  /** Hidden for ghosts and for roles with night vision, whose sight does not use the battery. */
  batteryPct: number | null;
  sealedRoomName: string | null;
  /** The next elevator in The Offer, or null in modes with a task quota. */
  nextElevator: string | null;
}

export function ShiftClockHud({ clock, taskBarPct, batteryPct, sealedRoomName, nextElevator }: ShiftClockHudProps) {
  if (!clock) return null;

  const event = clock.thirteenthHourSec > 0;
  const quotaMet = taskBarPct >= SHIFT_CLOCK_CONSTANTS.QUOTA_PCT;
  const BatteryIcon = batteryPct !== null && batteryPct < 50 ? BatteryLow : BatteryMedium;

  return (
    <div
      className={`rounded-xl border-2 px-2.5 py-2 font-mono shadow-2xl backdrop-blur-sm ${
        event ? 'border-rose-500/80 bg-rose-950/90' : 'border-slate-700/90 bg-[#0B101D]/90'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span
          className={`inline-flex items-center gap-1.5 text-sm font-black tracking-wider ${
            event ? 'text-rose-200' : 'text-slate-100'
          }`}
        >
          <MoonStar className={`h-4 w-4 ${event ? 'animate-pulse text-rose-400' : 'text-indigo-300'}`} />
          {event ? `13TH HOUR · ${clock.thirteenthHourSec}s` : formatShiftTime(clock.hour, clock.minute)}
        </span>
        {batteryPct !== null && (
          <span
            title="Flashlight battery: drains in dark rooms, recharges in lit ones"
            className={`inline-flex items-center gap-1 text-[10.5px] font-bold ${
              batteryPct < 25 ? 'text-rose-300' : batteryPct < 50 ? 'text-amber-300' : 'text-slate-300'
            }`}
          >
            <BatteryIcon className="h-3.5 w-3.5" />
            {batteryPct}%
          </span>
        )}
      </div>

      <p className={`mt-1 text-[10px] leading-snug ${event ? 'text-rose-200/90' : 'text-slate-400'}`}>
        {event ? 'No meetings, no cameras. Doors slam at random.' : nextElevator ? OFFER_HOURS[clock.hour] : SHIFT_HOURS[clock.hour]?.headline}
      </p>

      {event && sealedRoomName ? (
        <p className="mt-1 inline-flex items-center gap-1 text-[10px] font-bold text-rose-100">
          <DoorClosed className="h-3 w-3" />
          {sealedRoomName} is sealed
        </p>
      ) : nextElevator ? (
        <p className="mt-1 text-[10px] font-bold text-amber-200">Next elevator: {nextElevator}</p>
      ) : (
        <p className={`mt-1 text-[10px] font-bold ${quotaMet ? 'text-emerald-300' : 'text-amber-200'}`}>
          6 AM quota: {Math.floor(taskBarPct)}/{SHIFT_CLOCK_CONSTANTS.QUOTA_PCT}%{quotaMet ? ' met' : ''}
        </p>
      )}
    </div>
  );
}
