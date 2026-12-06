import { toLocalDate } from '../data/dates';
import {
  Activity,
  BuddyId,
  GoldBreakdown,
  LocalDate,
  Mission,
  SetRecord,
  Workout,
} from '../data/models';
import { MAX_REST_SECONDS, MIN_REST_SECONDS } from '../data/plan';
import { Placement } from '../data/schedule';
import { earnsPr, extraGold, extraPayout, missionGold, payout, streak } from '../data/rules';

// Pure rules for a live mission. Each change returns `null` when it doesn't apply.

export interface SavedSession {
  mission: Mission;
  /** This mission's sets, oldest first. */
  sets: SetRecord[];
  /** Sets from other missions that are completed. */
  earlierSets: SetRecord[];
}

export interface Change {
  mission: Mission;
  newSet?: Omit<SetRecord, 'id'>;
  /** Delete the mission rather than keep it. */
  discard?: boolean;
}

export function isExtra(mission: Mission): boolean {
  return mission.scheduledDate === undefined;
}

/** Counts toward `date`, or was finished on it after starting the day before. */
export function completedOn({ status, dueDate, completedAt }: Mission, date: LocalDate): boolean {
  if (status !== 'completed') return false;
  return dueDate === date || (!!completedAt && toLocalDate(new Date(completedAt)) === date);
}

/** The mission asked for by `id`, else the active one, else the last one finished on `date`. */
export function missionToShow(
  missions: Mission[],
  date: LocalDate,
  id?: number,
): Mission | undefined {
  return (
    missions.find((m) => m.id === id && (m.status === 'active' || m.status === 'completed')) ??
    missions.find((m) => m.status === 'active') ??
    missions
      .filter((m) => completedOn(m, date))
      .sort((a, b) => (a.completedAt ?? 0) - (b.completedAt ?? 0))
      .at(-1)
  );
}

export function validDuration(minutes: number | null): boolean {
  return Number.isInteger(minutes) && minutes! > 0;
}

function validActivity({ minutes, distance }: Activity): boolean {
  return validDuration(minutes) && (distance === null || distance >= 0);
}

export function plannedExercise({ mission }: SavedSession) {
  return mission.workout.exercises[mission.exerciseIndex!];
}

export function loggedSets({ mission, sets }: SavedSession, exerciseIndex: number): number {
  const { exerciseId } = mission.workout.exercises[exerciseIndex];
  return sets.filter((s) => s.exerciseId === exerciseId).length;
}

/** The number of the set being done next, within the current exercise. */
export function setNumber(session: SavedSession): number {
  return loggedSets(session, session.mission.exerciseIndex!) + 1;
}

/** Started but short of its planned sets, so switching away deserves a warning. */
export function partlyDone(session: SavedSession): boolean {
  const logged = loggedSets(session, session.mission.exerciseIndex!);
  return logged > 0 && logged < plannedExercise(session).sets;
}

export function totalPlannedSets({ workout }: Mission): number {
  return workout.exercises.reduce((total, e) => total + e.sets, 0);
}

export function allSetsLogged(session: SavedSession): boolean {
  return session.mission.workout.exercises.every((e, i) => loggedSets(session, i) >= e.sets);
}

/** Logged sets that count toward the plan. Extra sets on one exercise can't cover another. */
export function countedSets(session: SavedSession): number {
  return session.mission.workout.exercises.reduce(
    (total, e, i) => total + Math.min(loggedSets(session, i), e.sets),
    0,
  );
}

/** The gold this mission would pay if finished now. */
export function goldFor(session: SavedSession): GoldBreakdown {
  const { mission, sets, earlierSets } = session;
  const trained = [...new Set(sets.map((s) => s.exerciseId))];
  const prs = trained.filter((id) =>
    earnsPr(
      earlierSets.filter((s) => s.exerciseId === id),
      sets.filter((s) => s.exerciseId === id),
    ),
  );
  return isExtra(mission)
    ? extraGold(prs.length)
    : missionGold(countedSets(session), totalPlannedSets(mission), prs.length);
}

/** The first exercise short of its planned sets after the current one, wrapping to the top. */
function nextUnfinished(session: SavedSession): number | undefined {
  const { exercises } = session.mission.workout;
  return exercises
    .map((_, offset) => (session.mission.exerciseIndex! + 1 + offset) % exercises.length)
    .find((i) => loggedSets(session, i) < exercises[i].sets);
}

/** Starts a pending mission from the top. Any other mission is returned as it is. */
export function activate<T extends Omit<Mission, 'id'>>(mission: T, buddyId: BuddyId): T {
  if (mission.status !== 'pending') return mission;
  // An activity has no sets, so no phase or current exercise.
  const lifting = mission.activity ? {} : { phase: 'ready' as const, exerciseIndex: 0 };
  return { ...mission, status: 'active', buddyId, ...lifting };
}

/** The not-yet-started mission for the workout scheduled on `date`. */
export function pendingMission(date: LocalDate, workout: Workout): Omit<Mission, 'id'> {
  return { scheduledDate: date, dueDate: date, workout, status: 'pending' };
}

/**
 * The missions to save to put each workout on its new day: the stored one with a new due date, or a
 * new pending one for a template day not stored yet. Throws, so nothing is saved, if a workout has
 * started, the day has passed, or two workouts would share a day.
 */
export function rescheduled(
  missions: Mission[],
  placements: Placement[],
  today: LocalDate,
): (Mission | Omit<Mission, 'id'>)[] {
  const changed = placements.map(({ scheduledDate, workout, dueDate }) => {
    const stored = missions.find((m) => m.scheduledDate === scheduledDate);
    if ((stored && stored.status !== 'pending') || dueDate < today) {
      throw new Error('That workout can no longer be moved');
    }
    return stored ? { ...stored, dueDate } : { ...pendingMission(scheduledDate, workout), dueDate };
  });
  const others = missions.filter(
    (m) => !isExtra(m) && !changed.some((c) => c.scheduledDate === m.scheduledDate),
  );
  const days = [...others, ...changed].map((m) => m.dueDate);
  if (new Set(days).size !== days.length) throw new Error('That day is already taken');
  return changed;
}

/** A started extra mission: a workout, or with `activity` an activity. It counts toward `date`. */
export function extraMission(
  date: LocalDate,
  workout: Workout,
  buddyId: BuddyId,
  activity?: Activity,
) {
  const pending: Omit<Mission, 'id'> = { dueDate: date, workout, status: 'pending', activity };
  return activate(pending, buddyId);
}

/** Starts from Ready, or ends a rest early. */
export function startSet(session: SavedSession): Change | null {
  const { status, phase } = session.mission;
  if (status !== 'active' || phase === 'lifting' || allSetsLogged(session)) return null;
  return { mission: { ...session.mission, phase: 'lifting', restEndsAt: undefined } };
}

/** Moves to another exercise between sets. A running rest carries on. */
export function switchExercise(session: SavedSession, exerciseIndex: number): Change | null {
  const { mission } = session;
  if (mission.status !== 'active' || mission.phase === 'lifting' || allSetsLogged(session))
    return null;
  if (exerciseIndex === mission.exerciseIndex || !mission.workout.exercises[exerciseIndex])
    return null;
  return { mission: { ...mission, exerciseIndex } };
}

export function logSet(
  session: SavedSession,
  entry: Pick<SetRecord, 'reps' | 'weight' | 'unit'>,
  now: number,
  /** Replaces the planned rest, for the short-rest testing aid. */
  restSeconds?: number,
): Change | null {
  const { mission } = session;
  if (mission.phase !== 'lifting') return null;

  const planned = plannedExercise(session);
  const newSet = { ...entry, missionId: mission.id, exerciseId: planned.exerciseId, loggedAt: now };
  const logged = { ...session, sets: [...session.sets, { ...newSet, id: 0 }] };
  const exerciseDone = setNumber(session) >= planned.sets;
  // The mission's final set needs no rest: Finish mission is available at once.
  const rest = !allSetsLogged(logged);
  return {
    mission: {
      ...mission,
      exerciseIndex: exerciseDone
        ? (nextUnfinished(logged) ?? mission.exerciseIndex)
        : mission.exerciseIndex,
      phase: rest ? 'resting' : 'ready',
      restEndsAt: rest ? now + (restSeconds ?? planned.restSeconds) * 1000 : undefined,
    },
    newSet,
  };
}

/** The exercise whose rest the −15 s and +15 s buttons change: during a rest, the one just logged. */
export function restTarget({ mission, sets }: SavedSession): number {
  if (mission.phase !== 'resting') return mission.exerciseIndex!;
  const { exerciseId } = sets.at(-1)!;
  return mission.workout.exercises.findIndex((e) => e.exerciseId === exerciseId);
}

/** Changes one exercise's rest for this mission only, moving a running deadline with it. */
export function adjustRest(session: SavedSession, seconds: number, now: number): Change | null {
  const current = { ...session, ...endExpiredRest(session, now) };
  const { mission } = current;
  if (mission.status !== 'active' || mission.activity || allSetsLogged(current)) return null;

  const target = restTarget(current);
  const before = mission.workout.exercises[target].restSeconds;
  const restSeconds = Math.min(MAX_REST_SECONDS, Math.max(MIN_REST_SECONDS, before + seconds));
  if (restSeconds === before) return null;
  const exercises = mission.workout.exercises.map((e, i) =>
    i === target ? { ...e, restSeconds } : e,
  );
  const changed = { ...mission, workout: { ...mission.workout, exercises } };
  if (changed.phase !== 'resting') return { mission: changed };
  const restEndsAt = changed.restEndsAt! + (restSeconds - before) * 1000;
  return {
    mission:
      now < restEndsAt
        ? { ...changed, restEndsAt }
        : { ...changed, phase: 'ready', restEndsAt: undefined },
  };
}

/** Saves what has been entered on an activity so far, valid or not. */
export function enterActivity({ mission }: SavedSession, activity: Activity): Change | null {
  if (mission.status !== 'active' || !mission.activity) return null;
  return { mission: { ...mission, activity } };
}

/** Returns to Ready once the rest deadline has passed. */
export function endExpiredRest({ mission }: SavedSession, now: number): Change | null {
  if (mission.phase !== 'resting' || now < mission.restEndsAt!) return null;
  return { mission: { ...mission, phase: 'ready', restEndsAt: undefined } };
}

/**
 * Completes the mission and grants its reward as one change. A completed mission is no longer
 * active, so asking again does nothing. `history` is every stored mission.
 */
export function finish(session: SavedSession, history: Mission[], now: number): Change | null {
  const { mission, sets } = session;
  if (mission.status !== 'active') return null;
  if (mission.activity ? !validActivity(mission.activity) : sets.length === 0) return null;
  const earlier = history.filter((m) => m.id !== mission.id && m.dueDate <= mission.dueDate);
  return {
    mission: {
      ...mission,
      status: 'completed',
      phase: undefined,
      restEndsAt: undefined,
      completedAt: now,
      award: isExtra(mission)
        ? extraPayout(goldFor(session))
        : payout(streak(earlier) + 1, goldFor(session)),
    },
  };
}

/**
 * Leaves a mission with no logged sets or activity duration. It grants nothing. A scheduled mission
 * goes back to pending; an extra one is discarded.
 */
export function abandon({ mission, sets }: SavedSession): Change | null {
  if (mission.status !== 'active' || sets.length > 0) return null;
  if (mission.activity && validDuration(mission.activity.minutes)) return null;
  return {
    discard: isExtra(mission),
    mission: {
      ...mission,
      status: 'pending',
      buddyId: undefined,
      phase: undefined,
      exerciseIndex: undefined,
      restEndsAt: undefined,
    },
  };
}
