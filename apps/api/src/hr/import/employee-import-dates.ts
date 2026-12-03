import { normalizeText } from '@uie/contracts';

/** A typed month matches when it is at least 3 letters of one full English name (OQ-164). */
const MONTH_NAMES = [
  'january',
  'february',
  'march',
  'april',
  'may',
  'june',
  'july',
  'august',
  'september',
  'october',
  'november',
  'december',
] as const;

/** 15-03-2022, 15/03/2022 or 15.03.2022: one separator used twice, day first, four-digit year (OQ-157). */
const NUMERIC_DATE = /^(\d{1,2})([-/.])(\d{1,2})\2(\d{4})$/;

/** 15-Mar-2022, 15 March 2022, 15-Sept-2022: day, English month name, four-digit year (OQ-162). */
const NAMED_DATE = /^(\d{1,2})[-/. ]+([A-Za-z]{3,9})[-/. ,]+(\d{4})$/;

function pad(value: number, length: number): string {
  return String(value).padStart(length, '0');
}

function num(value: string | undefined): number {
  return Number(value ?? '');
}

function monthOfName(name: string): number | null {
  const lower = name.toLowerCase();

  if (lower.length < 3) {
    return null;
  }

  const index = MONTH_NAMES.findIndex((month) => month.startsWith(lower));

  return index < 0 ? null : index + 1;
}

/** YYYY-MM-DD for a real calendar date, else null. Year 0 is refused: the database has no year 0. */
function toIso(year: number, month: number, day: number): string | null {
  if (year < 1) {
    return null;
  }

  const date = new Date(0);

  date.setUTCFullYear(year, month - 1, day);

  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }

  return `${pad(year, 4)}-${pad(month, 2)}-${pad(day, 2)}`;
}

/**
 * Date of joining text -> YYYY-MM-DD, or null when it cannot be read (OQ-157, OQ-162, OQ-164).
 * Day always comes first, the year always has four digits (a two-digit year is never guessed),
 * and the date must exist. Blank text is the caller's business: no date, no issue.
 */
export function parseJoiningDate(text: string): string | null {
  const value = normalizeText(text);
  const numeric = NUMERIC_DATE.exec(value);

  if (numeric !== null) {
    return toIso(num(numeric[4]), num(numeric[3]), num(numeric[1]));
  }

  const named = NAMED_DATE.exec(value);

  if (named !== null) {
    const month = monthOfName(named[2] ?? '');

    return month === null ? null : toIso(num(named[3]), month, num(named[1]));
  }

  return null;
}

/** YYYY-MM-DD -> DD-MM-YYYY, the form the import grid shows and sends back. */
export function isoToDayFirst(iso: string): string {
  return `${iso.slice(8, 10)}-${iso.slice(5, 7)}-${iso.slice(0, 4)}`;
}
