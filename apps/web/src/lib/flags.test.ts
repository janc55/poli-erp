import { describe, expect, it } from 'vitest';
import { resolveFiscalInvoicingFlag } from './flags';

describe('resolveFiscalInvoicingFlag', () => {
  it('solo habilita valores explícitos', () => {
    expect(resolveFiscalInvoicingFlag('true')).toBe(true);
    expect(resolveFiscalInvoicingFlag('1')).toBe(true);
    expect(resolveFiscalInvoicingFlag('false')).toBe(false);
    expect(resolveFiscalInvoicingFlag(undefined)).toBe(false);
  });
});
