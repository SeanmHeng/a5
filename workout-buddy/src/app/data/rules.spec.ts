import { SetRecord } from './models';
import {
  earnsPr,
  estimateOneRepMax,
  extraGold,
  extraPayout,
  levelProgress,
  missionGold,
  multiplier,
  payout,
  streak,
  strengthRecord,
} from './rules';

let nextId = 1;

function set(missionId: number, weight: number, reps: number, loggedAt = nextId): SetRecord {
  return { id: nextId++, missionId, exerciseId: 1, weight, reps, unit: 'lb', loggedAt };
}

describe('multiplier and payout', () => {
  it('adds a tenth per streak step and caps at 2', () => {
    expect([0, 1, 3, 9, 10, 25].map(multiplier)).toEqual([1, 1.1, 1.3, 1.9, 2, 2]);
  });

  it('pays the PRD examples', () => {
    const full = missionGold(8, 8, 0);
    expect(payout(1, full)).toMatchObject({ xp: 55, gold: 10, multiplier: 1.1 });
    expect(payout(5, full)).toMatchObject({ xp: 75, gold: 10, multiplier: 1.5 });
    expect(payout(10, full)).toMatchObject({ xp: 100, gold: 10, multiplier: 2 });
    expect(payout(11, full)).toMatchObject({ xp: 100, gold: 10, multiplier: 2 });
  });
});

describe('missionGold', () => {
  it('scales completion gold by the share of planned sets', () => {
    expect(missionGold(6, 8, 0)).toEqual({ percent: 75, completionGold: 8, prBonus: 0 });
  });

  it('pays at least 1', () => {
    expect(missionGold(1, 30, 0).completionGold).toBe(1);
  });

  it('adds 5 per PR on top, unscaled', () => {
    expect(payout(1, missionGold(8, 8, 1)).gold).toBe(15);
    expect(payout(1, missionGold(4, 8, 2)).gold).toBe(15);
  });
});

describe('earnsPr across units', () => {
  const kg = (weight: number): SetRecord => ({ ...set(2, weight, 5), unit: 'kg' });

  it('treats the same load in kg as equal, and a heavier one as a PR', () => {
    const earlier = [set(1, 100, 5)];
    expect(earnsPr(earlier, [kg(45.3)])).toBe(false);
    expect(earnsPr(earlier, [kg(45.4)])).toBe(true);
  });
});

describe('earnsPr', () => {
  it('gives a first scored session no PR', () => {
    expect(earnsPr([], [set(1, 75, 6)])).toBe(false);
    expect(earnsPr([set(1, 0, 8)], [set(2, 75, 6)])).toBe(false);
  });

  it('needs a strictly better estimate than every earlier session', () => {
    const earlier = [set(1, 75, 6), set(2, 80, 6)];
    expect(earnsPr(earlier, [set(3, 80, 6)])).toBe(false);
    expect(earnsPr(earlier, [set(3, 78, 6)])).toBe(false);
    expect(earnsPr(earlier, [set(3, 85, 6)])).toBe(true);
  });
});

describe('levelProgress', () => {
  it('starts a new buddy at level 1', () => {
    expect(levelProgress(0)).toEqual({ level: 1, progress: 0 });
  });

  it('adds a level every 100 XP', () => {
    expect(levelProgress(99)).toEqual({ level: 1, progress: 99 });
    expect(levelProgress(100)).toEqual({ level: 2, progress: 0 });
    expect(levelProgress(115)).toEqual({ level: 2, progress: 15 });
  });
});

describe('estimateOneRepMax', () => {
  it('uses Epley for 2 to 10 reps', () => {
    expect(estimateOneRepMax(75, 6)).toBe(90);
    expect(estimateOneRepMax(60, 2)).toBe(64);
    expect(estimateOneRepMax(60, 10)).toBe(80);
  });

  it('scores a single at its actual load', () => {
    expect(estimateOneRepMax(100, 1)).toBe(100);
  });

  it('does not score unloaded or higher-rep sets', () => {
    expect(estimateOneRepMax(0, 5)).toBeNull();
    expect(estimateOneRepMax(0, 1)).toBeNull();
    expect(estimateOneRepMax(50, 11)).toBeNull();
  });
});

describe('strengthRecord', () => {
  it('has no record without a scorable set', () => {
    expect(strengthRecord([])).toBeNull();
    expect(strengthRecord([set(1, 0, 8), set(1, 40, 15)])).toBeNull();
  });

  it('takes the best set of the first session as the baseline', () => {
    const best = set(1, 75, 6);
    const record = strengthRecord([set(1, 65, 6), best, set(1, 70, 6)])!;
    expect(record.baseline.set).toBe(best);
    expect(record.best.set).toBe(best);
    expect(record.gain).toBe(0);
    expect(record.stamp).toBe('Baseline');
  });

  it('reports the PRD example as a PR of 96.0, up 6.0', () => {
    const first = set(1, 75, 6);
    const later = set(2, 80, 6);
    const record = strengthRecord([first, later])!;
    expect(record.baseline.estimate.toFixed(1)).toBe('90.0');
    expect(record.best.estimate.toFixed(1)).toBe('96.0');
    expect(record.gain.toFixed(1)).toBe('6.0');
    expect(record.best.set).toBe(later);
    expect(record.stamp).toBe('PR');
  });

  it('keeps the baseline when later sessions are weaker', () => {
    const record = strengthRecord([set(1, 75, 6), set(2, 60, 6)])!;
    expect(record.best.set.missionId).toBe(1);
    expect(record.stamp).toBe('Baseline');
  });

  it('keeps the earliest source on a tie', () => {
    // 75 × 6 and 90 for a single both estimate 90.
    const first = set(1, 75, 6);
    const record = strengthRecord([first, set(2, 90, 1)])!;
    expect(record.best.set).toBe(first);
    expect(record.stamp).toBe('Baseline');
  });

  it('skips a first session that has nothing to score', () => {
    const record = strengthRecord([set(1, 0, 8), set(2, 75, 6)])!;
    expect(record.baseline.set.missionId).toBe(2);
    expect(record.stamp).toBe('Baseline');
  });

  it('orders sessions by log time, not array order', () => {
    const record = strengthRecord([set(2, 80, 6, 200), set(1, 75, 6, 100)])!;
    expect(record.baseline.set.missionId).toBe(1);
    expect(record.stamp).toBe('PR');
  });
});

describe('extra missions', () => {
  it('pay flat XP and gold, plus any PR bonus', () => {
    expect(extraPayout(extraGold(1))).toEqual({
      xp: 25,
      gold: 10,
      breakdown: { completionGold: 5, prBonus: 5 },
    });
  });

  it('neither count toward the streak nor break it', () => {
    const day = { dueDate: '2000-01-01', workout: { name: 'Upper', exercises: [] } };
    expect(
      streak([
        { ...day, id: 1, scheduledDate: '2000-01-01', status: 'completed' },
        { ...day, id: 2, status: 'completed' },
        { ...day, id: 3, status: 'missed' },
      ]),
    ).toBe(1);
  });
});
