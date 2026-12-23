import crypto from 'node:crypto';

export type RandomInt = (maxExclusive: number) => number;

export const cryptoRandomInt: RandomInt = (maxExclusive: number): number => {
  if (maxExclusive <= 1) return 0;
  return crypto.randomInt(maxExclusive);
};

/**
 * Fisher-Yates shuffle returning a new array without mutating input.
 */
export function shuffle<T>(arr: readonly T[], r: RandomInt = cryptoRandomInt): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = r(i + 1);
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

export function chance(probability: number, r: RandomInt = cryptoRandomInt): boolean {
  return r(1000) < probability * 1000;
}
