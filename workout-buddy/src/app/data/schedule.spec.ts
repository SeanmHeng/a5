import { rescheduled } from '../mission/mission-machine';
import { Mission, PlanDay } from './models';
import { nextWorkout } from './plan';
import { streak } from './rules';
import { placementsFor, WeekDay, weekOf } from './schedule';

// The acceptance example: Upper on Monday and Thursday, Lower on Tuesday and Friday.
const day = (presetId: number, name: string): PlanDay => ({ presetId, name, exercises: [] });
const upper = day(1, 'Upper');
const lower = day(2, 'Lower');
const week = [upper, lower, null, upper, lower, null, null];
const MON = '2026-12-07';
const THU = '2026-12-10';
const SAT = '2026-12-12';

const view = (today: string, missions: Mission[] = []) =>
  weekOf(today, week, '2026-01-01', missions);
const on = (days: WeekDay[], date: string) => days.find((d) => d.date === date)!;
const names = (days: WeekDay[]) => days.map((d) => d.slot?.workout.name ?? '-').join();

describe('moving and swapping', () => {
  it('moves Thursday to Saturday, which frees Thursday and still reads Upper next Thursday', () => {
    const thursday = on(view(MON), THU);
    expect(thursday.options.map((o) => o.date)).toContain(SAT);
    const saturday = thursday.options.find((o) => o.date === SAT)!;
    expect(saturday.with).toBeUndefined();

    const moved = rescheduled([], placementsFor(thursday.slot!, saturday), MON).map(
      (m, id) => ({ ...m, id: id + 1 }) as Mission,
    );
    const after = view(MON, moved);
    expect(names(after)).toBe('Upper,Lower,-,-,Lower,Upper,-');
    expect(on(after, THU).movedTo).toEqual({ date: SAT, name: 'Upper' });
    expect(on(after, THU).options.length).toBe(0);
    // The Thursday after reads the template again.
    expect(nextWorkout(week, '2026-12-16', undefined, moved)).toEqual({
      date: '2026-12-17',
      name: 'Upper',
    });
    // Before it, Upper is next on Saturday.
    expect(nextWorkout(week, '2026-12-08', undefined, moved)).toEqual({
      date: '2026-12-11',
      name: 'Lower',
    });

    const done = moved.map((m): Mission => ({ ...m, status: 'completed' }));
    expect(streak(done)).toBe(1);
  });

  it('swaps two pending workouts and keeps each one’s identity', () => {
    const monday = on(view(MON), MON);
    const tuesday = monday.options.find((o) => o.with)!;
    expect(tuesday.date).toBe('2026-12-08');
    const changed = rescheduled([], placementsFor(monday.slot!, tuesday), MON);
    expect(changed.map((m) => [m.scheduledDate, m.dueDate, m.workout.name])).toEqual([
      [MON, '2026-12-08', 'Upper'],
      ['2026-12-08', MON, 'Lower'],
    ]);
  });

  it('offers only today and later days, and none to a started or finished day', () => {
    const days = view('2026-12-09'); // Wednesday
    expect(on(days, MON).locked).toBe('This day has passed.');
    expect(on(days, THU).options.map((o) => o.date)).toEqual([
      '2026-12-09',
      '2026-12-11',
      SAT,
      '2026-12-13',
    ]);

    const started = {
      id: 1,
      scheduledDate: THU,
      dueDate: THU,
      workout: upper,
      status: 'active' as const,
    };
    const after = view('2026-12-09', [started]);
    expect(on(after, THU).locked).toBe('Started, so it stays here.');
    // Nothing can be swapped onto it either.
    expect(on(after, '2026-12-11').options.map((o) => o.date)).not.toContain(THU);
    expect(on(view('2026-12-09', [{ ...started, status: 'completed' }]), THU).locked).toContain(
      'Completed',
    );
  });

  it('explains why when no day is eligible', () => {
    const sunday = weekOf(
      '2026-12-13',
      [null, null, null, null, null, null, upper],
      '2026-01-01',
      [],
    );
    expect(on(sunday, '2026-12-13').locked).toContain('No open day left');
  });

  it('refuses a workout that started, a past day, or a day already taken', () => {
    const started: Mission = {
      id: 1,
      scheduledDate: THU,
      dueDate: THU,
      workout: upper,
      status: 'active',
    };
    expect(() =>
      rescheduled([started], [{ scheduledDate: THU, workout: upper, dueDate: SAT }], MON),
    ).toThrow();
    expect(() =>
      rescheduled([], [{ scheduledDate: THU, workout: upper, dueDate: MON }], '2026-12-09'),
    ).toThrow();
    const taken: Mission = {
      id: 2,
      scheduledDate: SAT,
      dueDate: SAT,
      workout: lower,
      status: 'pending',
    };
    expect(() =>
      rescheduled([taken], [{ scheduledDate: THU, workout: upper, dueDate: SAT }], MON),
    ).toThrow();
  });
});
