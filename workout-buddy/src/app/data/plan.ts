import { addDays, weekdayIndex } from './dates';
import { Exercise, LocalDate, PlanDay, PlanVersion, Preset, Workout } from './models';

export const DEFAULT_REST_SECONDS = 90;
export const MIN_REST_SECONDS = 15;
export const MAX_REST_SECONDS = 600;

export interface DraftExercise {
  name: string;
  sets: number;
  restSeconds: number;
}

export interface DraftWorkout {
  name: string;
  exercises: DraftExercise[];
}

/** Seven entries, Monday first: the position of a preset, or `null` for a rest day. */
export type DraftWeek = (number | null)[];

/** Names with the same key are the same name. */
export function nameKey(name: string): string {
  return name.trim().toLowerCase();
}

/** The first training day after `date`, within a week of it. */
export function nextWorkout(week: PlanVersion['week'], date: LocalDate) {
  // shortcut: reads one plan version; once plans can be edited (step 10), a later one may apply.
  for (let ahead = 1; ahead <= 7; ahead++) {
    const day = addDays(date, ahead);
    const workout = week[weekdayIndex(day)];
    if (workout) return { date: day, name: workout.name };
  }
  return undefined;
}

/** A copy of a preset, so later edits to it leave the copy alone. */
export function dayFor({ id, name, exercises }: Preset): PlanDay {
  return { presetId: id, name, exercises: exercises.map((e) => ({ ...e })) };
}

export interface BuiltPlan {
  exercises: Exercise[];
  presets: Preset[];
  week: (PlanDay | null)[];
}

/**
 * Numbers the presets, turns typed exercise names into IDs (creating one exercise for each new
 * name, in its first spelling), and gives each training day its own copy of its preset.
 */
export function buildPlan(drafts: DraftWorkout[], week: DraftWeek): BuiltPlan {
  const known = new Map<string, Exercise>();
  const idFor = (name: string) => {
    const key = nameKey(name);
    const exercise = known.get(key) ?? { id: known.size + 1, name: name.trim(), nameKey: key };
    known.set(key, exercise);
    return exercise.id;
  };
  const presets = drafts.map(({ name, exercises }, index) => ({
    id: index + 1,
    name: name.trim(),
    nameKey: nameKey(name),
    exercises: exercises.map((e) => ({
      exerciseId: idFor(e.name),
      sets: e.sets,
      restSeconds: e.restSeconds,
    })),
  }));
  return {
    exercises: [...known.values()],
    presets,
    week: week.map((index) => (index === null ? null : dayFor(presets[index]))),
  };
}

/**
 * Makes presets for plans saved before there were any. Days with the same name and exercises share
 * one; a name reused for different exercises gets a number.
 */
export function presetsFromPlans(
  plans: (Omit<PlanVersion, 'week'> & { week: (Workout | null)[] })[],
) {
  const presets: Preset[] = [];
  const presetFor = ({ name, exercises }: Workout) => {
    const content = JSON.stringify(exercises);
    for (let copy = 1; ; copy++) {
      const title = copy === 1 ? name : `${name} (${copy})`;
      const existing = presets.find((p) => p.nameKey === nameKey(title));
      if (!existing) {
        const preset = { id: presets.length + 1, name: title, nameKey: nameKey(title), exercises };
        presets.push(preset);
        return preset;
      }
      if (JSON.stringify(existing.exercises) === content) return existing;
    }
  };
  const updated: PlanVersion[] = plans.map((plan) => ({
    ...plan,
    week: plan.week.map((day) => day && dayFor(presetFor(day))),
  }));
  return { presets, plans: updated };
}
