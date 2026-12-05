import { BuddyId, GoldBreakdown, LocalDate, Mission, SetRecord, Workout } from '../data/models';
import { earnsPr, missionGold, payout, streak } from '../data/rules';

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
  return missionGold(countedSets(session), totalPlannedSets(mission), prs.length);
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
  return { ...mission, status: 'active', buddyId, phase: 'ready', exerciseIndex: 0 };
}

/** A started mission for the workout planned on `date`. */
export function newMission(date: LocalDate, workout: Workout, buddyId: BuddyId) {
  const pending: Omit<Mission, 'id'> = {
    scheduledDate: date,
    dueDate: date,
    workout,
    status: 'pending',
  };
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
      restEndsAt: rest ? now + planned.restSeconds * 1000 : undefined,
    },
    newSet,
  };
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
  if (mission.status !== 'active' || sets.length === 0) return null;
  const earlier = history.filter((m) => m.id !== mission.id && m.dueDate <= mission.dueDate);
  return {
    mission: {
      ...mission,
      status: 'completed',
      phase: undefined,
      restEndsAt: undefined,
      completedAt: now,
      award: payout(streak(earlier) + 1, goldFor(session)),
    },
  };
}

/** Leaves a mission with no logged sets. It grants nothing and goes back to pending. */
export function abandon({ mission, sets }: SavedSession): Change | null {
  if (mission.status !== 'active' || sets.length > 0) return null;
  return {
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
