export interface ZonedDateParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  dateKey: string;
  dayOfWeek: number;
}

function partsFor(date: Date, timeZone: string) {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });
  const values: Record<string, string> = {};
  for (const part of formatter.formatToParts(date)) {
    if (part.type !== 'literal') values[part.type] = part.value;
  }
  return {
    year: Number(values.year),
    month: Number(values.month),
    day: Number(values.day),
    hour: Number(values.hour),
    minute: Number(values.minute),
    second: Number(values.second),
  };
}

function offsetMs(date: Date, timeZone: string) {
  const parts = partsFor(date, timeZone);
  const asUtc = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second,
  );
  return asUtc - date.getTime();
}

export function zonedDateTimeToUtc(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  timeZone: string,
): Date {
  const guess = Date.UTC(year, month - 1, day, hour, minute);
  let result = new Date(guess - offsetMs(new Date(guess), timeZone));
  const corrected = offsetMs(result, timeZone);
  result = new Date(guess - corrected);
  return result;
}

export function zonedParts(date: Date, timeZone: string): ZonedDateParts {
  const parts = partsFor(date, timeZone);
  return {
    ...parts,
    dateKey: `${parts.year}-${String(parts.month).padStart(2, '0')}-${String(
      parts.day,
    ).padStart(2, '0')}`,
    dayOfWeek: new Date(
      Date.UTC(parts.year, parts.month - 1, parts.day),
    ).getUTCDay(),
  };
}

export function dayBoundsForDateKey(dateKey: string, timeZone: string) {
  const [year, month, day] = dateKey.split('-').map(Number);
  if (!year || !month || !day) {
    throw new Error(`Fecha inválida: ${dateKey}`);
  }
  const start = zonedDateTimeToUtc(year, month, day, 0, 0, timeZone);
  const end = zonedDateTimeToUtc(year, month, day + 1, 0, 0, timeZone);
  return {
    start,
    end,
    dateKey,
    dayOfWeek: new Date(Date.UTC(year, month - 1, day)).getUTCDay(),
  };
}

/** Rango UTC que corresponde al día calendario de la clínica. */
export function zonedDayBounds(date: Date, timeZone: string) {
  const parts = zonedParts(date, timeZone);
  return {
    ...dayBoundsForDateKey(parts.dateKey, timeZone),
    time: `${String(parts.hour).padStart(2, '0')}:${String(parts.minute).padStart(
      2,
      '0',
    )}`,
  };
}

/** Rango UTC de una fecha de calendario sin depender del TZ del servidor. */
export function calendarDateRange(dateKey: string) {
  const [year, month, day] = dateKey.split('-').map(Number);
  return {
    start: new Date(Date.UTC(year, month - 1, day)),
    end: new Date(Date.UTC(year, month - 1, day + 1)),
  };
}

export function normalizedDateKey(input: string, timeZone: string) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(input)) return input;
  const parsed = new Date(input);
  return zonedParts(parsed, timeZone).dateKey;
}
