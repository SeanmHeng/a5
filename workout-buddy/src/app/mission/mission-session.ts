import { computed, Injectable, signal } from '@angular/core';
import { Mission, SetRecord, Unit } from '../data/models';

export const REST_MS = 90_000;

// Stand-ins until setup saves a real split and buddy.
const EXERCISE_NAMES: Record<number, string> = { 1: 'Bench press', 2: 'Barbell row' };

function hardcodedMission(): Mission {
  return {
    id: 1,
    scheduledDate: '2026-12-07',
    dueDate: '2026-12-07',
    workout: {
      name: 'Upper',
      exercises: [
        { exerciseId: 1, sets: 3 },
        { exerciseId: 2, sets: 2 },
      ],
    },
    status: 'active',
    buddyId: 'buddy-1',
    phase: 'ready',
    exerciseIndex: 0,
  };
}

/** The live mission: ready → lifting → resting → ready. Held in memory only. */
@Injectable({ providedIn: 'root' })
export class MissionSession {
  readonly unit: Unit = 'lb';
  readonly buddyName = 'Buddy 1';

  private readonly _mission = signal(hardcodedMission());
  private readonly _sets = signal<SetRecord[]>([]);
  readonly mission = this._mission.asReadonly();
  readonly sets = this._sets.asReadonly();

  readonly phase = computed(() => this.mission().phase!);
  private readonly planned = computed(
    () => this.mission().workout.exercises[this.mission().exerciseIndex!],
  );
  readonly exerciseName = computed(() => this.exerciseNameFor(this.planned().exerciseId));
  readonly plannedSets = computed(() => this.planned().sets);

  /** The number of the set being done next, within the current exercise. */
  readonly setNumber = computed(() => {
    const earlier = this.mission().workout.exercises.slice(0, this.mission().exerciseIndex);
    return this.sets().length - earlier.reduce((total, e) => total + e.sets, 0) + 1;
  });

  readonly allSetsLogged = computed(
    () => this.sets().length >= this.mission().workout.exercises.reduce((n, e) => n + e.sets, 0),
  );

  /** The last set logged for the current exercise, used to prefill the fields. */
  readonly lastSet = computed(() =>
    this.sets()
      .filter((s) => s.exerciseId === this.planned().exerciseId)
      .at(-1),
  );

  exerciseNameFor(exerciseId: number): string {
    return EXERCISE_NAMES[exerciseId];
  }

  /** Starts from Ready, or ends a rest early. */
  startSet(): void {
    if (this.phase() === 'lifting' || this.allSetsLogged()) return;
    this._mission.update((m) => ({ ...m, phase: 'lifting', restEndsAt: undefined }));
  }

  logSet(reps: number, weight: number, now = Date.now()): void {
    if (this.phase() !== 'lifting') return;

    const exerciseDone = this.setNumber() >= this.plannedSets();
    this._sets.update((sets) => [
      ...sets,
      {
        id: sets.length + 1,
        missionId: this.mission().id,
        exerciseId: this.planned().exerciseId,
        reps,
        weight,
        unit: this.unit,
        loggedAt: now,
      },
    ]);
    this._mission.update((m) => {
      const last = m.workout.exercises.length - 1;
      const exerciseIndex = exerciseDone ? Math.min(m.exerciseIndex! + 1, last) : m.exerciseIndex;
      return { ...m, exerciseIndex, phase: 'resting', restEndsAt: now + REST_MS };
    });
  }

  /** Returns to Ready once the rest deadline has passed. */
  tick(now = Date.now()): void {
    const { phase, restEndsAt } = this.mission();
    if (phase !== 'resting' || now < restEndsAt!) return;
    this._mission.update((m) => ({ ...m, phase: 'ready', restEndsAt: undefined }));
  }
}
