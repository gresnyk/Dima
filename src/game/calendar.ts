import { STARTING_YEAR } from './techData';

const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
export const DAYS_PER_YEAR = 365;

export interface CalendarDate {
  year: number;
  month: number; // 0..11
  day: number; // 1..31
}

/**
 * Deterministic 365-day daily calendar starting Jan 1, 1978 (totalDay = 0).
 */
export function getCalendarFromDay(totalDay: number): CalendarDate {
  const safeDay = Math.max(0, Math.floor(totalDay));
  const year = STARTING_YEAR + Math.floor(safeDay / DAYS_PER_YEAR);
  let rem = safeDay % DAYS_PER_YEAR;
  let month = 0;
  for (let m = 0; m < 12; m++) {
    const dim = DAYS_IN_MONTH[m];
    if (rem < dim) {
      month = m;
      break;
    }
    rem -= dim;
  }
  return { year, month, day: rem + 1 };
}

/**
 * Converts a legacy week counter (48 weeks/year) to an approximate totalDay
 * when hydrating older saves that lack totalDay.
 */
export function legacyWeekToTotalDay(totalWeek: number): number {
  const safe = Math.max(0, Math.floor(totalWeek));
  return Math.round((safe / 48) * DAYS_PER_YEAR);
}

/**
 * Formats process node sizes cleanly, rendering <= 1.0nm nodes as Angstroms (10Å, 7Å, 5Å).
 */
export function formatNodeSize(nm: number): string {
  if (nm <= 1.05) {
    const angstrom = Math.round(nm * 10);
    return `${angstrom}Å`;
  }
  if (Number.isInteger(nm)) {
    return `${nm}nm`;
  }
  return `${nm.toFixed(1)}nm`;
}
