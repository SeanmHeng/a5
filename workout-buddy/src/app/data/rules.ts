import { Award, SetRecord } from './models';

const BASE_XP = 50;
const MISSION_GOLD = 10;
export const XP_PER_LEVEL = 100;
export const MAX_SCORED_REPS = 10;

/** `min(2.0, 1.0 + 0.1 × streak)`, worked in tenths so the result has no rounding drift. */
export function multiplier(streak: number): number {
  return Math.min(20, 10 + streak) / 10;
}

/** `streak` includes the mission being completed. */
export function payout(streak: number): Award {
  const bonus = multiplier(streak);
  return { xp: Math.round(BASE_XP * bonus), gold: MISSION_GOLD, multiplier: bonus };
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
      const estimate = estimateOneRepMax(set.weight, set.reps);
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
