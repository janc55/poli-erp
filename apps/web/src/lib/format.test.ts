import { describe, expect, it } from 'vitest';
import { calculateAge, formatCurrency, statusLabel } from './format';

describe('format helpers', () => {
  it('formats amounts in Bolivianos with two decimals', () => {
    expect(formatCurrency(1500)).toContain('1.500,00');
    expect(formatCurrency(1500)).toContain('Bs');
  });

  it('returns a dash for empty amounts', () => {
    expect(formatCurrency(null)).toBe('—');
  });

  it('calculates age without future birthdays', () => {
    const today = new Date();
    const birthDate = new Date(today.getFullYear() - 30, today.getMonth(), today.getDate());
    expect(calculateAge(birthDate)).toBe(30);
  });

  it('falls back to the raw status when there is no label', () => {
    expect(statusLabel('UNKNOWN_STATUS')).toBe('UNKNOWN_STATUS');
  });
});
