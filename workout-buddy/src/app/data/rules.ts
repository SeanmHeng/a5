import { Award, GoldBreakdown, Mission, SetRecord } from './models';
import { convert } from './units';

const BASE_XP = 50;
const FULL_COMPLETION_GOLD = 10;
const PR_BONUS = 5;
const EXTRA_XP = 25;
const EXTRA_GOLD = 5;
export const XP_PER_LEVEL = 100;
export const MAX_SCORED_REPS = 10;

/** `min(2.0, 1.0 + 0.1 × streak)`, worked in tenths so the result has no rounding drift. */
export function multiplier(streak: number): number {
  return Math.min(20, 10 + streak) / 10;
}

/** `countedSets` caps each exercise at its planned sets. `prs` is the exercises that set a PR. */
export function missionGold(countedSets: number, plannedSets: number, prs: number): GoldBreakdown {
  const share = countedSets / plannedSets;
  return {
    percent: Math.round(100 * share),
    completionGold: Math.max(1, Math.round(FULL_COMPLETION_GOLD * share)),
    prBonus: PR_BONUS * prs,
  };
}

/** An extra mission pays flat gold, plus any PR bonus. */
export function extraGold(prs: number): GoldBreakdown {
  return { completionGold: EXTRA_GOLD, prBonus: PR_BONUS * prs };
}

export function extraPayout(gold: GoldBreakdown): Award {
  return { xp: EXTRA_XP, gold: gold.completionGold + gold.prBonus, breakdown: gold };
}

/** `streak` includes the mission being completed. */
export function payout(streak: number, gold: GoldBreakdown): Award {
  const bonus = multiplier(streak);
  return {
    xp: Math.round(BASE_XP * bonus),
    gold: gold.completionGold + gold.prBonus,
    multiplier: bonus,
    breakdown: gold,
  };
}

/**
 * Completed scheduled missions in a row, in due-date order. Only a missed mission breaks the run,
 * and extra missions don't count.
 */
export function streak(missions: Mission[]): number {
  return missions
    .filter((m) => m.scheduledDate !== undefined)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
    .reduce((run, { status }) => {
      if (status === 'missed') return 0;
      return status === 'completed' ? run + 1 : run;
    }, 0);
}

export interface LevelProgress {
  level: number;
  /** XP earned toward the next level, out of `XP_PER_LEVEL`. */
  progress: number;
}

export function levelProgress(totalXp: number): LevelProgress {
  return { level: 1 + Math.floor(totalXp / XP_PER_LEVEL), progress: totalXp % XP_PER_LEVEL };
}

/** Estimated one-rep max, or `null` for a set that is logged only. */
export function estimateOneRepMax(weight: number, reps: number): number | null {
  if (weight <= 0 || reps < 1 || reps > MAX_SCORED_REPS) return null;
  if (reps === 1) return weight;
  // Epley, load × (1 + reps / 30), with the division last so equal estimates compare as equal.
  return (weight * (30 + reps)) / 30;
}

/** The set's estimate, or `null` when logged only. Estimates are in lb whatever unit the set was logged in, so switching units can't create a PR. */
export function estimateOf({ weight, unit, reps }: SetRecord): number | null {
  return estimateOneRepMax(convert(weight, unit, 'lb'), reps);
}

export interface ScoredSet {
  set: SetRecord;
  estimate: number;
}

export interface StrengthRecord {
  baseline: ScoredSet;
  best: ScoredSet;
  /** Change in the best estimate since the baseline. */
  gain: number;
  /** `PR` once a session after the baseline session has beaten it. */
  stamp: 'Baseline' | 'PR';
}

/**
 * The record for one exercise. Pass only that exercise's sets from completed missions.
 * Returns `null` when none of them can be scored.
 */
export function strengthRecord(sets: SetRecord[]): StrengthRecord | null {
  const scored: ScoredSet[] = [...sets]
    .sort((a, b) => a.loggedAt - b.loggedAt)
    .flatMap((set) => {
      const estimate = estimateOf(set);
      return estimate === null ? [] : [{ set, estimate }];
    });
  if (scored.length === 0) return null;

  // Only a strictly higher estimate replaces the current best, so ties keep the earliest source.
  const higher = (a: ScoredSet, b: ScoredSet) => (b.estimate > a.estimate ? b : a);
  const firstSession = scored[0].set.missionId;
  const baseline = scored.filter((s) => s.set.missionId === firstSession).reduce(higher);
  const best = scored.reduce(higher, baseline);

  return {
    baseline,
    best,
    gain: best.estimate - baseline.estimate,
    stamp: best.set.missionId === firstSession ? 'Baseline' : 'PR',
  };
}

/**
 * Whether a session beats the best estimate from earlier completed sessions of one exercise.
 * With nothing scored earlier, the session is a baseline, not a PR.
 */
export function earnsPr(earlier: SetRecord[], session: SetRecord[]): boolean {
  const record = strengthRecord(earlier);
  if (!record) return false;
  return session.some((s) => (estimateOf(s) ?? 0) > record.best.estimate);
}
