import { addDays, startOfWeek, weekdayIndex } from './dates';
import { Exercise, LocalDate, Mission, PlanDay, PlanVersion, Preset, Workout } from './models';
import { dueOn } from './schedule';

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

/** The Monday after `date`'s week, when an edit to the split takes effect. */
export function nextWeekStart(date: LocalDate): LocalDate {
  return addDays(startOfWeek(date), 7);
}

/**
 * The first day after `date`, within a week of it, with a workout due. `later` is a version not yet
 * in force, and `missions` can have moved workouts off their template days.
 */
export function nextWorkout(
  week: PlanVersion['week'],
  date: LocalDate,
  later?: PlanVersion,
  missions: Mission[] = [],
) {
  for (let ahead = 1; ahead <= 7; ahead++) {
    const day = addDays(date, ahead);
    const split = later && day >= later.effectiveFrom ? later.week : week;
    const due = dueOn(day, split[weekdayIndex(day)], missions);
    if (due) return { date: day, name: due.workout.name };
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
 * Numbers new presets, turns typed exercise names into IDs (creating one exercise for each new
 * name, in its first spelling), and gives each training day its own copy of its preset.
 * `existing` and `lastPresetId` describe what is already stored.
 */
export function buildPlan(
  drafts: (DraftWorkout & { id?: number })[],
  week: DraftWeek,
  existing: Exercise[] = [],
  lastPresetId = 0,
): BuiltPlan {
  const known = new Map(existing.map((e) => [e.nameKey, e]));
  let lastExerciseId = Math.max(0, ...existing.map((e) => e.id));
  const idFor = (name: string) => {
    const key = nameKey(name);
    const exercise = known.get(key) ?? { id: ++lastExerciseId, name: name.trim(), nameKey: key };
    known.set(key, exercise);
    return exercise.id;
  };
  const presets = drafts.map(({ id, name, exercises }) => ({
    id: id ?? ++lastPresetId,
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
