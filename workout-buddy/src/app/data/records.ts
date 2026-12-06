import { SetRecord } from './models';
import { estimateOf, strengthRecord, StrengthRecord } from './rules';

export interface ExerciseRecord {
  exerciseId: number;
  name: string;
  /** `null` until a set can be scored. */
  record: StrengthRecord | null;
  /** Sets that can't be scored: unloaded, or over ten reps. */
  loggedOnly: number;
}

/** One record per exercise ID, by name. `sets` are from completed missions only. */
export function recordsOf(sets: SetRecord[], names: Map<number, string>): ExerciseRecord[] {
  const groups = new Map<number, SetRecord[]>();
  for (const s of sets) groups.set(s.exerciseId, [...(groups.get(s.exerciseId) ?? []), s]);
  return [...groups]
    .map(([exerciseId, group]) => ({
      exerciseId,
      name: names.get(exerciseId) ?? 'Exercise',
      record: strengthRecord(group),
      loggedOnly: group.filter((s) => estimateOf(s) === null).length,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}
