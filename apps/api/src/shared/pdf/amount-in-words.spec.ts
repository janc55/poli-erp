import { amountInWords, numberToSpanishWords } from './amount-in-words';

describe('amountInWords', () => {
  it('convierte enteros a literal', () => {
    expect(numberToSpanishWords(0)).toBe('cero');
    expect(numberToSpanishWords(21)).toBe('veintiuno');
    expect(numberToSpanishWords(100)).toBe('cien');
    expect(numberToSpanishWords(1500)).toBe('mil quinientos');
    expect(numberToSpanishWords(1234)).toBe('mil doscientos treinta y cuatro');
    expect(numberToSpanishWords(1_000_000)).toBe('un millón');
  });

  it('genera el literal de comprobante con centavos', () => {
    expect(amountInWords(1500)).toBe(
      'Son: Mil quinientos 00/100 Bolivianos',
    );
    expect(amountInWords(1234.56)).toBe(
      'Son: Mil doscientos treinta y cuatro 56/100 Bolivianos',
    );
    expect(amountInWords(0)).toBe('Son: Cero 00/100 Bolivianos');
    expect(amountInWords(99.999)).toBe(
      'Son: Cien 00/100 Bolivianos',
    );
  });
});
