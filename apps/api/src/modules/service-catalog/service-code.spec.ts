import { ServiceArea } from '@poli-erp/database';
import {
  SERVICE_AREA_PREFIX,
  generateServiceCode,
  isServiceCode,
} from './service-code';

describe('service code', () => {
  it('uses the expected prefix for every area', () => {
    expect(SERVICE_AREA_PREFIX[ServiceArea.LABORATORY]).toBe('LAB');
    expect(SERVICE_AREA_PREFIX[ServiceArea.IMAGING]).toBe('IMG');
    expect(SERVICE_AREA_PREFIX[ServiceArea.CONSULTATION]).toBe('CON');
    expect(SERVICE_AREA_PREFIX[ServiceArea.PROCEDURE]).toBe('PRO');
    expect(SERVICE_AREA_PREFIX[ServiceArea.OTHER]).toBe('OTR');
  });

  it('generates a code with area prefix and six safe characters', () => {
    for (let index = 0; index < 100; index += 1) {
      const code = generateServiceCode(ServiceArea.LABORATORY);
      expect(code).toMatch(/^LAB-[A-HJ-NP-Z2-9]{6}$/);
      expect(isServiceCode(code)).toBe(true);
      expect(code.slice(4)).not.toMatch(/[01IO]/);
    }
  });

  it('generates different codes on successive calls', () => {
    const codes = new Set(
      Array.from({ length: 50 }, () =>
        generateServiceCode(ServiceArea.CONSULTATION),
      ),
    );
    expect(codes.size).toBeGreaterThan(1);
  });
});
