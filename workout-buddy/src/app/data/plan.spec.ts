import { buildPlan, nextWorkout, presetsFromPlans } from './plan';

const exercise = (name: string, restSeconds = 90) => ({ name, sets: 3, restSeconds });

describe('buildPlan', () => {
  const drafts = [
    { name: ' Upper ', exercises: [exercise(' Bench press '), exercise('Row', 60)] },
    { name: 'Push', exercises: [exercise('bench PRESS', 180)] },
  ];

  it('shares one exercise between presets, ignoring case and outer spaces', () => {
    const built = buildPlan(drafts, [0, null, 1]);
    expect(built.exercises).toEqual([
      { id: 1, name: 'Bench press', nameKey: 'bench press' },
      { id: 2, name: 'Row', nameKey: 'row' },
    ]);
    expect(built.presets[0]).toMatchObject({ id: 1, name: 'Upper', nameKey: 'upper' });
    expect(built.presets[1].exercises).toEqual([{ exerciseId: 1, sets: 3, restSeconds: 180 }]);
  });

  it('gives each day its own copy of the preset, and keeps unplaced presets', () => {
    const { presets, week } = buildPlan(drafts, [0, null, null, 0]);
    expect(presets.length).toBe(2);
    expect(week[0]).toEqual({ presetId: 1, name: 'Upper', exercises: presets[0].exercises });
    expect(week[3]).toEqual(week[0]);
    expect(week[0]!.exercises[0]).not.toBe(week[3]!.exercises[0]);
    expect(week[1]).toBeNull();
  });
});

describe('nextWorkout', () => {
  const day = { presetId: 1, name: 'Upper', exercises: [] };

  it('looks past today, across the week and year boundary', () => {
    // 2026-12-31 is a Thursday; only Thursday trains, so the next is a week on.
    const week = [null, null, null, day, null, null, null];
    expect(nextWorkout(week, '2026-12-31')).toEqual({ date: '2027-01-07', name: 'Upper' });
    expect(nextWorkout(week, '2026-12-30')).toEqual({ date: '2026-12-31', name: 'Upper' });
    expect(nextWorkout(Array(7).fill(null), '2026-12-31')).toBeUndefined();
  });
});

describe('plan edits', () => {
  const day = (name: string) => ({ presetId: 1, name, exercises: [] });

  it('reads the later version once its date arrives', () => {
    const later = { effectiveFrom: '2026-12-14', week: Array(7).fill(day('New')) };
    const week = Array(7).fill(day('Old'));
    expect(nextWorkout(week, '2026-12-12', later)?.name).toBe('Old');
    expect(nextWorkout(week, '2026-12-13', later)?.name).toBe('New');
  });

  it('keeps stored IDs and numbers only what is new', () => {
    const drafts = [
      { id: 2, name: 'Upper', exercises: [exercise('Row'), exercise('Squat')] },
      { name: 'New', exercises: [] },
    ];
    const built = buildPlan(drafts, [0], [{ id: 7, name: 'Row', nameKey: 'row' }], 4);
    expect(built.presets.map((p) => p.id)).toEqual([2, 5]);
    expect(built.exercises.map((e) => e.id)).toEqual([7, 8]);
  });
});

describe('presetsFromPlans', () => {
  it('shares matching days and numbers a name reused for other exercises', () => {
    const upper = { name: 'Upper', exercises: [{ exerciseId: 1, sets: 3, restSeconds: 90 }] };
    const other = { name: 'upper', exercises: [{ exerciseId: 2, sets: 2, restSeconds: 60 }] };
    const { presets, plans } = presetsFromPlans([
      { effectiveFrom: '2026-01-01', week: [upper, null, other, upper] },
    ]);
    expect(presets.map((p) => p.name)).toEqual(['Upper', 'upper (2)']);
    expect(plans[0].week.map((day) => day?.presetId ?? null)).toEqual([1, null, 2, 1]);
  });
});
