import type { ShiftBotId, ShiftBotProfile } from './types.js';

export const SHIFT_BOTS: readonly ShiftBotProfile[] = [
  { id: 'elena', name: 'Coral', colorName: 'Coral', chassisColor: '#F43F5E', job: 'Nurse' },
  { id: 'marcus', name: 'Cyan', colorName: 'Cyan', chassisColor: '#06B6D4', job: 'IT Tech' },
  { id: 'priya', name: 'Amber', colorName: 'Amber', chassisColor: '#F59E0B', job: 'Electrician' },
  { id: 'kenji', name: 'Navy', colorName: 'Navy', chassisColor: '#2563EB', job: 'Security Guard' },
  { id: 'sora', name: 'Violet', colorName: 'Violet', chassisColor: '#8B5CF6', job: 'Receptionist' },
  { id: 'devon', name: 'Emerald', colorName: 'Emerald', chassisColor: '#10B981', job: 'Gardener' },
  { id: 'nadia', name: 'Rose', colorName: 'Rose', chassisColor: '#EC4899', job: 'Radio Host' },
  { id: 'arthur', name: 'Slate', colorName: 'Slate', chassisColor: '#64748B', job: 'Plumber' },
  { id: 'vikram', name: 'Burgundy', colorName: 'Burgundy', chassisColor: '#9F1239', job: 'Bellhop' },
  { id: 'chloe', name: 'Teal', colorName: 'Teal', chassisColor: '#14B8A6', job: 'Window Cleaner' },
  { id: 'tomas', name: 'Orange', colorName: 'Orange', chassisColor: '#EA580C', job: 'Courier' },
  { id: 'mei', name: 'Ivory', colorName: 'Ivory', chassisColor: '#E2E8F0', job: 'Cook' },
  { id: 'red', name: 'Red', colorName: 'Red', chassisColor: '#DC2626', job: 'Fire Warden' },
  { id: 'lime', name: 'Lime', colorName: 'Lime', chassisColor: '#84CC16', job: 'Janitor' },
  { id: 'yellow', name: 'Yellow', colorName: 'Yellow', chassisColor: '#FACC15', job: 'Dock Worker' },
  { id: 'charcoal', name: 'Charcoal', colorName: 'Charcoal', chassisColor: '#2D3748', job: 'Archivist' },
  { id: 'brown', name: 'Brown', colorName: 'Brown', chassisColor: '#92400E', job: 'Handyman' },
  { id: 'sky', name: 'Sky', colorName: 'Sky', chassisColor: '#38BDF8', job: 'Laundry Attendant' }
] as const;

export const SHIFT_BOT_MAP: Record<ShiftBotId, ShiftBotProfile> = SHIFT_BOTS.reduce(
  (acc, bot) => {
    acc[bot.id] = bot;
    return acc;
  },
  {} as Record<ShiftBotId, ShiftBotProfile>
);
