import type { ShiftBotId, ShiftBotProfile } from './types.js';

export const SHIFT_BOTS: readonly ShiftBotProfile[] = [
  { id: 'elena', name: 'Coral', colorName: 'Coral', chassisColor: '#F43F5E', visorGlyph: 'checkmark', accessory: 'clipboard' },
  { id: 'marcus', name: 'Cyan', colorName: 'Cyan', chassisColor: '#06B6D4', visorGlyph: 'audiowave', accessory: 'headphones' },
  { id: 'priya', name: 'Amber', colorName: 'Amber', chassisColor: '#F59E0B', visorGlyph: 'glasses', accessory: 'antenna' },
  { id: 'kenji', name: 'Navy', colorName: 'Navy', chassisColor: '#2563EB', visorGlyph: 'shield', accessory: 'security_cap' },
  { id: 'sora', name: 'Violet', colorName: 'Violet', chassisColor: '#8B5CF6', visorGlyph: 'sparkle', accessory: 'beret' },
  { id: 'devon', name: 'Emerald', colorName: 'Emerald', chassisColor: '#10B981', visorGlyph: 'smile', accessory: 'sprout' },
  { id: 'nadia', name: 'Rose', colorName: 'Rose', chassisColor: '#EC4899', visorGlyph: 'barchart', accessory: 'bow' },
  { id: 'arthur', name: 'Slate', colorName: 'Slate', chassisColor: '#64748B', visorGlyph: 'tools', accessory: 'hardhat' },
  { id: 'vikram', name: 'Burgundy', colorName: 'Burgundy', chassisColor: '#9F1239', visorGlyph: 'scales', accessory: 'bowtie' },
  { id: 'chloe', name: 'Teal', colorName: 'Teal', chassisColor: '#14B8A6', visorGlyph: 'signal', accessory: 'halo' },
  { id: 'tomas', name: 'Orange', colorName: 'Orange', chassisColor: '#EA580C', visorGlyph: 'gear', accessory: 'beanie' },
  { id: 'mei', name: 'Ivory', colorName: 'Ivory', chassisColor: '#E2E8F0', visorGlyph: 'utensils', accessory: 'toque' }
] as const;

export const SHIFT_BOT_MAP: Record<ShiftBotId, ShiftBotProfile> = SHIFT_BOTS.reduce(
  (acc, bot) => {
    acc[bot.id] = bot;
    return acc;
  },
  {} as Record<ShiftBotId, ShiftBotProfile>
);
