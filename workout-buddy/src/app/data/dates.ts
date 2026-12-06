import { pretendDate } from './dev-aids';
import { LocalDate } from './models';

// Every calculation uses local calendar fields. `toISOString()` and `new Date('YYYY-MM-DD')`
// both go through UTC and can land on the wrong day.

export function toLocalDate(date: Date): LocalDate {
  const year = String(date.getFullYear()).padStart(4, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** Returns noon local time on that day, which stays clear of daylight-saving shifts. */
export function parseLocalDate(date: LocalDate): Date {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(year, month - 1, day, 12);
}

/** The local day, or the one chosen with "Pretend today is" on Profile. */
export function today(): LocalDate {
  return pretendDate() ?? toLocalDate(new Date());
}

export function addDays(date: LocalDate, days: number): LocalDate {
  const result = parseLocalDate(date);
  result.setDate(result.getDate() + days);
  return toLocalDate(result);
}

/** 0 is Monday, 6 is Sunday. */
export function weekdayIndex(date: LocalDate): number {
  return (parseLocalDate(date).getDay() + 6) % 7;
}

/** The Monday of that date's week. */
export function startOfWeek(date: LocalDate): LocalDate {
  return addDays(date, -weekdayIndex(date));
}

/** The seven days of that date's week, Monday to Sunday. */
export function weekDates(date: LocalDate): LocalDate[] {
  const monday = startOfWeek(date);
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}
