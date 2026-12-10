import { randomInt } from 'crypto';
import { ServiceArea } from '@poli-erp/database';

export const SERVICE_AREA_PREFIX: Record<ServiceArea, string> = {
  [ServiceArea.LABORATORY]: 'LAB',
  [ServiceArea.IMAGING]: 'IMG',
  [ServiceArea.CONSULTATION]: 'CON',
  [ServiceArea.PROCEDURE]: 'PRO',
  [ServiceArea.OTHER]: 'OTR',
};

// Sin 0/O ni 1/I/L para evitar confusiones al dictar o transcribir.
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const RANDOM_LENGTH = 6;

export function generateServiceCode(area: ServiceArea): string {
  let suffix = '';
  for (let index = 0; index < RANDOM_LENGTH; index += 1) {
    suffix += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
  }
  return `${SERVICE_AREA_PREFIX[area]}-${suffix}`;
}

export function isServiceCode(value: string): boolean {
  return /^(LAB|IMG|CON|PRO|OTR)-[A-HJ-NP-Z2-9]{6}$/.test(value);
}
