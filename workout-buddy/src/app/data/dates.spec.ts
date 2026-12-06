import {
  addDays,
  parseLocalDate,
  startOfWeek,
  toLocalDate,
  today,
  weekDates,
  weekdayIndex,
} from './dates';
import { setPretendDate } from './dev-aids';

describe('dates', () => {
  afterEach(() => {
    vi.useRealTimers();
    setPretendDate(null);
  });

  it('formats the local day at both ends of it', () => {
    expect(toLocalDate(new Date(2026, 0, 5, 0, 0))).toBe('2026-01-05');
    expect(toLocalDate(new Date(2026, 0, 5, 23, 59, 59))).toBe('2026-01-05');
  });

  it('reads today from the local clock', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 31, 23, 30));
    expect(today()).toBe('2026-12-31');
  });

  it('reads the pretend date until it is cleared', () => {
    setPretendDate('2030-02-03');
    expect(today()).toBe('2030-02-03');
    setPretendDate(null);
    expect(today()).toBe(toLocalDate(new Date()));
  });

  it('parses a date back to the same local day', () => {
    const date = parseLocalDate('2026-03-01');
    expect([date.getFullYear(), date.getMonth(), date.getDate()]).toEqual([2026, 2, 1]);
  });

  it('crosses month boundaries', () => {
    expect(addDays('2026-01-31', 1)).toBe('2026-02-01');
    expect(addDays('2026-05-01', -1)).toBe('2026-04-30');
    expect(addDays('2026-02-28', 1)).toBe('2026-03-01');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
  });

  it('crosses year boundaries', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2027-01-01', -1)).toBe('2026-12-31');
  });

  it('counts every day once across a year, including clock changes', () => {
    let date = '2026-01-01';
    const seen = new Set<string>();
    for (let i = 0; i < 365; i++) {
      seen.add(date);
      date = addDays(date, 1);
    }
    expect(seen.size).toBe(365);
    expect(date).toBe('2027-01-01');
  });

  it('numbers weekdays from Monday', () => {
    expect(weekdayIndex('2026-12-07')).toBe(0); // Monday
    expect(weekdayIndex('2026-12-10')).toBe(3); // Thursday
    expect(weekdayIndex('2026-12-13')).toBe(6); // Sunday
  });

  it('starts weeks on Monday', () => {
    expect(startOfWeek('2026-12-07')).toBe('2026-12-07');
    expect(startOfWeek('2026-12-13')).toBe('2026-12-07');
    expect(startOfWeek('2026-12-14')).toBe('2026-12-14');
  });

  it('lists a week that spans two years', () => {
    expect(weekDates('2027-01-01')).toEqual([
      '2026-12-28',
      '2026-12-29',
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
      '2027-01-03',
    ]);
  });
});
