import { Mission } from './models';
import { buddyTotals, totals } from './stats';

const done = (id: number, buddyId: Mission['buddyId'], xp: number, gold: number): Mission => ({
  id,
  scheduledDate: `2026-12-0${id}`,
  dueDate: `2026-12-0${id}`,
  workout: { name: 'Upper', exercises: [] },
  status: 'completed',
  buddyId,
  award: { xp, gold },
});

describe('stats', () => {
  const missions = [
    done(1, 'buddy-1', 50, 10),
    done(2, 'buddy-1', 65, 15),
    done(3, 'buddy-2', 55, 10),
    { ...done(4, 'buddy-1', 0, 0), status: 'missed' as const, award: undefined },
  ];

  it('totals completed awards and subtracts purchases from gold only', () => {
    const purchases = [{ itemId: 'lantern' as const, cost: 10, purchasedAt: 0 }];
    expect(totals(missions, purchases)).toEqual({
      missions: 3,
      lifetimeXp: 170,
      lifetimeGold: 35,
      gold: 25,
    });
  });

  it('adds the testing grant to gold on hand, not to lifetime gold', () => {
    const grant = { itemId: 'test-gold-1' as const, cost: -50, purchasedAt: 1 };
    expect(totals(missions, [grant])).toMatchObject({ lifetimeGold: 35, gold: 85 });
  });

  it('gives each buddy only the missions it started: 115 XP is level 2 with 15 toward 3', () => {
    expect(buddyTotals(missions, 'buddy-1')).toEqual({
      xp: 115,
      together: 2,
      level: 2,
      progress: 15,
    });
    expect(buddyTotals(missions, 'buddy-2')).toMatchObject({ xp: 55, together: 1, level: 1 });
  });
});
