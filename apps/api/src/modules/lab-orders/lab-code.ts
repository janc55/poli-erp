import { randomInt } from 'crypto';

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateLabExamCode(): string {
  let suffix = '';
  for (let index = 0; index < 6; index += 1) {
    suffix += ALPHABET[randomInt(ALPHABET.length)];
  }
  return `EXA-${suffix}`;
}

export function isValidLoinc(value?: string | null): boolean {
  if (!value) return true;
  return /^\d{1,7}-\d$/.test(value.trim());
}
