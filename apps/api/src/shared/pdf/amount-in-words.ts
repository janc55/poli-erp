const UNITS = [
  'cero',
  'uno',
  'dos',
  'tres',
  'cuatro',
  'cinco',
  'seis',
  'siete',
  'ocho',
  'nueve',
  'diez',
  'once',
  'doce',
  'trece',
  'catorce',
  'quince',
  'dieciséis',
  'diecisiete',
  'dieciocho',
  'diecinueve',
];

const TWENTIES = [
  'veinte',
  'veintiuno',
  'veintidós',
  'veintitrés',
  'veinticuatro',
  'veinticinco',
  'veintiséis',
  'veintisiete',
  'veintiocho',
  'veintinueve',
];

const TENS = [
  '',
  '',
  'veinte',
  'treinta',
  'cuarenta',
  'cincuenta',
  'sesenta',
  'setenta',
  'ochenta',
  'noventa',
];

const HUNDREDS = [
  '',
  'ciento',
  'doscientos',
  'trescientos',
  'cuatrocientos',
  'quinientos',
  'seiscientos',
  'setecientos',
  'ochocientos',
  'novecientos',
];

function under100(value: number): string {
  if (value < 20) return UNITS[value];
  if (value < 30) return TWENTIES[value - 20];
  const tens = Math.floor(value / 10);
  const units = value % 10;
  return units === 0 ? TENS[tens] : `${TENS[tens]} y ${UNITS[units]}`;
}

function under1000(value: number): string {
  if (value === 100) return 'cien';
  if (value < 100) return under100(value);
  const hundreds = Math.floor(value / 100);
  const rest = value % 100;
  return rest === 0
    ? HUNDREDS[hundreds]
    : `${HUNDREDS[hundreds]} ${under100(rest)}`;
}

/** Convierte un entero no negativo a su literal en español. */
export function numberToSpanishWords(value: number): string {
  const number = Math.floor(Math.abs(value));
  if (number === 0) return 'cero';
  if (number < 1000) return under1000(number);
  if (number < 1_000_000) {
    const thousands = Math.floor(number / 1000);
    const rest = number % 1000;
    const prefix = thousands === 1 ? 'mil' : `${numberToSpanishWords(thousands)} mil`;
    return rest === 0 ? prefix : `${prefix} ${under1000(rest)}`;
  }
  const millions = Math.floor(number / 1_000_000);
  const rest = number % 1_000_000;
  const prefix =
    millions === 1 ? 'un millón' : `${numberToSpanishWords(millions)} millones`;
  return rest === 0 ? prefix : `${prefix} ${numberToSpanishWords(rest)}`;
}

/**
 * Literal de un importe para comprobantes:
 * "Son: Mil quinientos 00/100 Bolivianos".
 */
export function amountInWords(
  amount: number,
  currencyName = 'Bolivianos',
): string {
  const safe = Number.isFinite(amount) ? Math.abs(amount) : 0;
  const integer = Math.floor(safe);
  let cents = Math.round((safe - integer) * 100);
  let whole = integer;
  if (cents === 100) {
    whole += 1;
    cents = 0;
  }
  const words = numberToSpanishWords(whole);
  const capitalized = words.charAt(0).toUpperCase() + words.slice(1);
  return `Son: ${capitalized} ${String(cents).padStart(2, '0')}/100 ${currencyName}`;
}
