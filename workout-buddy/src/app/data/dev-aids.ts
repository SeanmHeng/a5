import { LocalDate } from './models';

// Testing aids from Profile. They live in localStorage so `today()` can read them without waiting.

const PRETEND = 'pretendToday';
const SHORT_REST = 'shortRest';
export const SHORT_REST_SECONDS = 10;

/** The date to treat as today, or `null` for the real one. */
export function pretendDate(): LocalDate | null {
  return localStorage.getItem(PRETEND);
}

export function setPretendDate(date: LocalDate | null): void {
  if (date) localStorage.setItem(PRETEND, date);
  else localStorage.removeItem(PRETEND);
}

/** Every rest lasts `SHORT_REST_SECONDS`, whatever the exercise says. */
export function shortRest(): boolean {
  return localStorage.getItem(SHORT_REST) === 'on';
}

export function setShortRest(on: boolean): void {
  if (on) localStorage.setItem(SHORT_REST, 'on');
  else localStorage.removeItem(SHORT_REST);
}
