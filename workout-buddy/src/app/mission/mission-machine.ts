import { Mission, SetRecord } from '../data/models';

// Pure rules for a live mission. Each change returns `null` when it doesn't apply.

export const REST_MS = 90_000;

export interface SavedSession {
  mission: Mission;
  /** This mission's sets, oldest first. */
  sets: SetRecord[];
}

export interface Change {
  mission: Mission;
  newSet?: Omit<SetRecord, 'id'>;
}

export function plannedExercise({ mission }: SavedSession) {
  return mission.workout.exercises[mission.exerciseIndex!];
}

/** The number of the set being done next, within the current exercise. */
export function setNumber({ mission, sets }: SavedSession): number {
  const earlier = mission.workout.exercises.slice(0, mission.exerciseIndex);
  return sets.length - earlier.reduce((total, e) => total + e.sets, 0) + 1;
}

export function allSetsLogged({ mission, sets }: SavedSession): boolean {
  return sets.length >= mission.workout.exercises.reduce((total, e) => total + e.sets, 0);
}

/** Starts from Ready, or ends a rest early. */
export function startSet(session: SavedSession): Change | null {
  if (session.mission.phase === 'lifting' || allSetsLogged(session)) return null;
  return { mission: { ...session.mission, phase: 'lifting', restEndsAt: undefined } };
}

export function logSet(
  session: SavedSession,
  entry: Pick<SetRecord, 'reps' | 'weight' | 'unit'>,
  now: number,
): Change | null {
  const { mission } = session;
  if (mission.phase !== 'lifting') return null;

  const planned = plannedExercise(session);
  const exerciseDone = setNumber(session) >= planned.sets;
  const last = mission.workout.exercises.length - 1;
  return {
    mission: {
      ...mission,
      exerciseIndex: exerciseDone
        ? Math.min(mission.exerciseIndex! + 1, last)
        : mission.exerciseIndex,
      phase: 'resting',
      restEndsAt: now + REST_MS,
    },
    newSet: { ...entry, missionId: mission.id, exerciseId: planned.exerciseId, loggedAt: now },
  };
}

/** Returns to Ready once the rest deadline has passed. */
export function endExpiredRest({ mission }: SavedSession, now: number): Change | null {
  if (mission.phase !== 'resting' || now < mission.restEndsAt!) return null;
  return { mission: { ...mission, phase: 'ready', restEndsAt: undefined } };
}
