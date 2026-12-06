import { SetRecord } from './models';
import { recordsOf } from './records';

const set = (id: number, missionId: number, weight: number, reps: number): SetRecord => ({
  id,
  missionId,
  exerciseId: 1,
  weight,
  reps,
  unit: 'lb',
  loggedAt: id,
});

describe('recordsOf', () => {
  const names = new Map([[1, 'Bench press']]);

  it('reads 75 × 6 then 80 × 6 as a 90.0 baseline, then a 96.0 PR, +6.0', () => {
    const [first] = recordsOf([set(1, 1, 75, 6)], names);
    expect(first.record).toMatchObject({ stamp: 'Baseline', best: { estimate: 90 } });
    const [later] = recordsOf([set(1, 1, 75, 6), set(2, 2, 80, 6)], names);
    expect(later.record).toMatchObject({ stamp: 'PR', gain: 6, best: { estimate: 96 } });
  });

  it('counts unloaded and high-rep sets as logged only, with no record', () => {
    const [row] = recordsOf([set(1, 1, 0, 10), set(2, 1, 50, 15)], names);
    expect(row).toMatchObject({ record: null, loggedOnly: 2 });
  });
});
