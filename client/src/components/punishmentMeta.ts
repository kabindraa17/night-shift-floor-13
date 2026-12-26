import type { PunishmentKind } from '@ns13/shared';
import { DoorOpen, Link2, Lock, type LucideIcon } from 'lucide-react';

export const PUNISHMENTS: ReadonlyArray<{
  kind: PunishmentKind;
  label: string;
  hint: string;
  Icon: LucideIcon;
  tone: string;
}> = [
  {
    kind: 'suspend',
    label: 'Suspend',
    hint: 'No abilities until the next meeting',
    Icon: Lock,
    tone: 'border-sky-400/60 bg-sky-500/15 text-sky-100 hover:bg-sky-500/30'
  },
  {
    kind: 'handcuff',
    label: 'Handcuff',
    hint: 'Chained to another player until the next meeting',
    Icon: Link2,
    tone: 'border-amber-400/60 bg-amber-500/15 text-amber-100 hover:bg-amber-500/30'
  },
  {
    kind: 'eject',
    label: 'Eject',
    hint: 'Out for the rest of the shift',
    Icon: DoorOpen,
    tone: 'border-rose-400/60 bg-rose-500/15 text-rose-100 hover:bg-rose-500/30'
  }
];
