import type { ShiftBotId } from '@ns13/shared';
import type { PersonLook } from './types';

const SKIN = {
  deep: '#6B4430',
  brown: '#8D5A3C',
  tan: '#B87A52',
  olive: '#CF9A6E',
  light: '#E8B98F',
  fair: '#F2CDB0'
} as const;

/**
 * What each character looks like. The main color comes from the shared profile and is always the
 * biggest area of cloth, because players call each other by color. Everything else is here to
 * give every outline its own shape.
 */
export const LOOKS: Record<ShiftBotId, PersonLook> = {
  // Nurse
  elena: {
    outfit: 'scrubs', hair: 'bun', hairColor: '#3B2219', skin: SKIN.olive, headwear: 'none', headwearColor: '#FFFFFF',
    prop: 'clipboard', face: [], height: 0.97, shoulders: 8.6, belly: 0, legs: '#C92F4B', shoes: '#F1F5F9', accent: '#E2E8F0', under: '#FFE4E6'
  },
  // IT tech
  marcus: {
    outfit: 'hoodie', hair: 'short', hairColor: '#1C1512', skin: SKIN.brown, headwear: 'headphones', headwearColor: '#E2E8F0',
    prop: 'laptop', face: ['glasses', 'stubble'], height: 1.1, shoulders: 8.8, belly: 0, legs: '#334155', shoes: '#F8FAFC', accent: '#ECFEFF', under: '#0E7490'
  },
  // Electrician
  priya: {
    outfit: 'work_jacket', hair: 'braid', hairColor: '#2A1A14', skin: SKIN.tan, headwear: 'hard_hat', headwearColor: '#F8FAFC',
    prop: 'cable', face: [], height: 0.98, shoulders: 9.4, belly: 0, legs: '#475569', shoes: '#78350F', accent: '#F8FAFC', under: '#1E293B'
  },
  // Security guard
  kenji: {
    outfit: 'uniform', hair: 'short', hairColor: '#171717', skin: SKIN.light, headwear: 'peaked_cap', headwearColor: '#1E3A8A',
    prop: 'radio', face: [], height: 1.06, shoulders: 11.4, belly: 0.4, legs: '#1E3A8A', shoes: '#111827', accent: '#FACC15', under: '#0F172A'
  },
  // Receptionist
  sora: {
    outfit: 'blazer', hair: 'bob', hairColor: '#111827', skin: SKIN.fair, headwear: 'headset', headwearColor: '#CBD5E1',
    prop: 'coffee', face: [], height: 0.92, shoulders: 8.2, belly: 0, legs: '#5B35B8', shoes: '#1E1B4B', accent: '#FDE68A', under: '#F8FAFC'
  },
  // Gardener
  devon: {
    outfit: 'overalls', hair: 'curly', hairColor: '#6B3A1E', skin: SKIN.light, headwear: 'bucket_hat', headwearColor: '#E7D3A1',
    prop: 'watering_can', face: [], height: 1, shoulders: 9, belly: 0, legs: '#0C9468', shoes: '#4D7C0F', accent: '#FDE68A', under: '#D1FAE5'
  },
  // Night radio host
  nadia: {
    outfit: 'dress', hair: 'afro', hairColor: '#2B1712', skin: SKIN.deep, headwear: 'none', headwearColor: '#FBCFE8',
    prop: 'microphone', face: [], height: 0.98, shoulders: 8, belly: 0, legs: SKIN.deep, shoes: '#FBCFE8', accent: '#FDE68A', under: '#FCE7F3'
  },
  // Plumber
  arthur: {
    outfit: 'coveralls', hair: 'balding', hairColor: '#A8A29E', skin: SKIN.fair, headwear: 'none', headwearColor: '#475569',
    prop: 'wrench', face: ['moustache'], height: 0.95, shoulders: 10.4, belly: 3, legs: '#64748B', shoes: '#292524', accent: '#F97316', under: '#F1F5F9'
  },
  // Bellhop
  vikram: {
    outfit: 'bellhop', hair: 'swept', hairColor: '#211815', skin: SKIN.tan, headwear: 'pillbox', headwearColor: '#9F1239',
    prop: 'suitcase', face: [], height: 1.03, shoulders: 8.8, belly: 0, legs: '#4C0519', shoes: '#0F172A', accent: '#FBBF24', under: '#FEF3C7'
  },
  // Window cleaner
  chloe: {
    outfit: 'overalls', hair: 'ponytail', hairColor: '#D9A441', skin: SKIN.fair, headwear: 'none', headwearColor: '#0F766E',
    prop: 'squeegee', face: [], height: 1.05, shoulders: 8.6, belly: 0, legs: '#0F9384', shoes: '#164E63', accent: '#F8FAFC', under: '#F0FDFA'
  },
  // Courier
  tomas: {
    outfit: 'puffer', hair: 'short', hairColor: '#5B3A24', skin: SKIN.olive, headwear: 'bike_helmet', headwearColor: '#F8FAFC',
    prop: 'parcel', face: ['stubble'], height: 1.01, shoulders: 10.6, belly: 1.4, legs: '#1F2937', shoes: '#F8FAFC', accent: '#FED7AA', under: '#1F2937'
  },
  // Cook
  mei: {
    outfit: 'chef_jacket', hair: 'short', hairColor: '#1F1A17', skin: SKIN.light, headwear: 'toque', headwearColor: '#FFFFFF',
    prop: 'ladle', face: [], height: 0.89, shoulders: 9.6, belly: 1.6, legs: '#94A3B8', shoes: '#1F2937', accent: '#DC2626', under: '#334155'
  },
  // Fire warden
  red: {
    outfit: 'fire_coat', hair: 'short', hairColor: '#7C2D12', skin: SKIN.brown, headwear: 'fire_helmet', headwearColor: '#B91C1C',
    prop: 'extinguisher', face: [], height: 1.05, shoulders: 11.2, belly: 0.8, legs: '#292524', shoes: '#111827', accent: '#FEF08A', under: '#7F1D1D'
  },
  // Janitor
  lime: {
    outfit: 'tabard', hair: 'locs', hairColor: '#2B1B14', skin: SKIN.deep, headwear: 'headscarf', headwearColor: '#F8FAFC',
    prop: 'mop', face: [], height: 0.97, shoulders: 9.2, belly: 1.8, legs: '#4D7C0F', shoes: '#F8FAFC', accent: '#FDE047', under: '#65A30D'
  },
  // Dock worker
  yellow: {
    outfit: 'raincoat', hair: 'short', hairColor: '#44403C', skin: SKIN.olive, headwear: 'hood', headwearColor: '#FACC15',
    prop: 'lantern', face: ['beard'], height: 1.05, shoulders: 10.4, belly: 0.8, legs: '#1E3A5F', shoes: '#14532D', accent: '#A16207', under: '#1E293B'
  },
  // Archivist
  charcoal: {
    outfit: 'cardigan', hair: 'long', hairColor: '#E5E7EB', skin: SKIN.light, headwear: 'none', headwearColor: '#2D3748',
    prop: 'files', face: ['glasses'], height: 0.95, shoulders: 8.4, belly: 0.4, legs: '#1F2937', shoes: '#7F1D1D', accent: '#F87171', under: '#E2E8F0'
  },
  // Handyman
  brown: {
    outfit: 'work_jacket', hair: 'short', hairColor: '#8A3B12', skin: SKIN.fair, headwear: 'beanie', headwearColor: '#D6A35C',
    prop: 'toolbox', face: ['beard'], height: 1.04, shoulders: 11, belly: 2, legs: '#5B4636', shoes: '#292524', accent: '#FCD9A5', under: '#F5E6CC'
  },
  // Laundry attendant
  sky: {
    outfit: 'apron_dress', hair: 'pixie', hairColor: '#B4532A', skin: SKIN.fair, headwear: 'none', headwearColor: '#F8FAFC',
    prop: 'towels', face: [], height: 0.89, shoulders: 8.4, belly: 0.8, legs: '#E2E8F0', shoes: '#0C4A6E', accent: '#F8FAFC', under: '#F8FAFC'
  }
};
