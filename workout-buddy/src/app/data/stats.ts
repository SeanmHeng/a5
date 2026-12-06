import { levelProgress, LevelProgress } from './rules';
import { BuddyId, Mission, Purchase } from './models';

export interface Totals {
  missions: number;
  lifetimeXp: number;
  lifetimeGold: number;
  /** Lifetime gold less purchases. */
  gold: number;
}

/** Everything derived from stored awards and purchases, never counted separately. */
export function totals(missions: Mission[], purchases: Purchase[]): Totals {
  const done = missions.filter((m) => m.status === 'completed');
  const lifetimeXp = done.reduce((sum, m) => sum + (m.award?.xp ?? 0), 0);
  const lifetimeGold = done.reduce((sum, m) => sum + (m.award?.gold ?? 0), 0);
  const spent = purchases.reduce((sum, p) => sum + p.cost, 0);
  return { missions: done.length, lifetimeXp, lifetimeGold, gold: lifetimeGold - spent };
}

export interface BuddyTotals extends LevelProgress {
  xp: number;
  /** Completed missions started with this buddy. */
  together: number;
}

/** Awards go to the buddy recorded when the mission started. */
export function buddyTotals(missions: Mission[], buddyId: BuddyId): BuddyTotals {
  const together = missions.filter((m) => m.status === 'completed' && m.buddyId === buddyId);
  const xp = together.reduce((sum, m) => sum + (m.award?.xp ?? 0), 0);
  return { xp, together: together.length, ...levelProgress(xp) };
}
