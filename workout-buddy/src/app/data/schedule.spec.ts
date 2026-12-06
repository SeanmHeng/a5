import { rescheduled } from '../mission/mission-machine';
import { Mission, PlanDay } from './models';
import { nextWorkout } from './plan';
import { streak } from './rules';
import { payout } from './rules';
import { overdue, placementsFor, WeekDay, weekOf } from './schedule';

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

describe('overdue days', () => {
  const plans = [{ effectiveFrom: '2026-01-01', week }];
  const TUE = '2026-12-08';
  const mission = (scheduledDate: string, dueDate: string, status: Mission['status']): Mission => ({
    id: 1,
    scheduledDate,
    dueDate,
    workout: upper,
    status,
  });

  it('marks an unstarted workout missed once its day ends, and not rest days or today', () => {
    const missed = overdue(THU, '2026-12-07', plans, []);
    expect(missed.map((m) => [m.dueDate, m.status])).toEqual([
      [MON, 'missed'],
      [TUE, 'missed'],
    ]);
    expect(overdue(MON, MON, plans, [])).toEqual([]);
  });

  it('marks a stored pending workout missed, and leaves finished and active ones alone', () => {
    expect(overdue(TUE, MON, plans, [mission(MON, MON, 'pending')])).toMatchObject([
      { id: 1, status: 'missed' },
    ]);
    for (const status of ['completed', 'active', 'missed'] as const) {
      expect(overdue(TUE, MON, plans, [mission(MON, MON, status)])).toEqual([]);
    }
  });

  it('judges a moved workout on its new day only', () => {
    const moved = [mission(THU, SAT, 'pending')];
    // Thursday has passed but its workout is due Saturday.
    expect(overdue('2026-12-11', THU, plans, moved)).toEqual([]);
    expect(overdue('2026-12-13', THU, plans, moved).map((m) => m.dueDate)).toEqual([
      '2026-12-11',
      SAT,
    ]);
  });

  it('uses the split in force on each day', () => {
    const later = [...plans, { effectiveFrom: TUE, week: week.map(() => null) }];
    expect(overdue(THU, MON, later, []).map((m) => m.dueDate)).toEqual([MON]);
  });

  it('resets the next payout to 55 XP after a miss, and rest days keep the streak', () => {
    const done = (id: number, dueDate: string): Mission => ({
      ...mission(dueDate, dueDate, 'completed'),
      id,
    });
    const gold = { completionGold: 10, prBonus: 0 };
    // Monday done, Tuesday missed: the run is broken, so the next completion is the first again.
    const missed = overdue(THU, MON, plans, [done(1, MON)]) as Mission[];
    expect(payout(streak([done(1, MON), ...missed]) + 1, gold).xp).toBe(55);
    // Thursday after a rest Wednesday still extends Monday and Tuesday's run.
    expect(streak([done(1, MON), done(2, TUE)])).toBe(2);
    expect(payout(streak([done(1, MON), done(2, TUE)]) + 1, gold).xp).toBe(65);
  });
});
