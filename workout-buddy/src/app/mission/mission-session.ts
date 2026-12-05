import { computed, inject, Injectable, signal } from '@angular/core';
import { today } from '../data/dates';
import { Mission, Unit } from '../data/models';
import * as machine from './mission-machine';
import { SavedSession } from './mission-machine';
import { MissionStore } from './mission-store';

// Stand-ins until setup saves a real split and buddy.
const EXERCISE_NAMES: Record<number, string> = { 1: 'Bench press', 2: 'Barbell row' };

function hardcodedMission(): Omit<Mission, 'id'> {
  const date = today();
  return {
    scheduledDate: date,
    dueDate: date,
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

/** The live mission: ready → lifting → resting → ready. Every change is saved before it shows. */
@Injectable({ providedIn: 'root' })
export class MissionSession {
  private readonly store = inject(MissionStore);

  readonly unit: Unit = 'lb';
  readonly buddyName = 'Buddy 1';

  private readonly saved = signal<SavedSession | null>(null);
  readonly loaded = computed(() => this.saved() !== null);

  // Read these only once `loaded` is true.
  readonly mission = computed(() => this.saved()!.mission);
  readonly sets = computed(() => this.saved()!.sets);
  readonly phase = computed(() => this.mission().phase!);
  private readonly planned = computed(() => machine.plannedExercise(this.saved()!));
  readonly exerciseName = computed(() => this.exerciseNameFor(this.planned().exerciseId));
  readonly plannedSets = computed(() => this.planned().sets);
  readonly setNumber = computed(() => machine.setNumber(this.saved()!));
  readonly allSetsLogged = computed(() => machine.allSetsLogged(this.saved()!));
  readonly totalPlannedSets = computed(() => machine.totalPlannedSets(this.mission()));
  readonly countedSets = computed(() => machine.countedSets(this.saved()!));
  /** What finishing now would pay. */
  readonly expectedGold = computed(() => machine.goldFor(this.saved()!));
  /** The stored reward, present once the mission is completed. */
  readonly award = computed(() => this.mission().award);

  readonly partlyDone = computed(() => machine.partlyDone(this.saved()!));
  /** Every exercise in the mission, with its progress. */
  readonly exercises = computed(() =>
    this.mission().workout.exercises.map((planned, index) => ({
      index,
      name: this.exerciseNameFor(planned.exerciseId),
      logged: machine.loggedSets(this.saved()!, index),
      planned: planned.sets,
      current: index === this.mission().exerciseIndex,
    })),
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

  async load(now = Date.now()): Promise<void> {
    this.saved.set(await this.store.open(hardcodedMission()));
    this.tick(now);
  }

  startSet(): Promise<void> {
    return this.save(machine.startSet);
  }

  logSet(reps: number, weight: number, now = Date.now()): Promise<void> {
    return this.save((saved) => machine.logSet(saved, { reps, weight, unit: this.unit }, now));
  }

  switchExercise(exerciseIndex: number): Promise<void> {
    return this.save((saved) => machine.switchExercise(saved, exerciseIndex));
  }

  /** Completes the mission, early or not. Needs at least one logged set. */
  finish(now = Date.now()): Promise<void> {
    return this.save((saved, history) => machine.finish(saved, history, now));
  }

  /** Ends a session with no logged sets, leaving nothing loaded. */
  async abandon(): Promise<void> {
    await this.save(machine.abandon);
    if (this.mission().status === 'pending') this.saved.set(null);
  }

  /**
   * Shows Ready once the rest deadline has passed. Nothing is saved: the stored deadline already
   * says the rest is over.
   */
  tick(now = Date.now()): void {
    const saved = this.saved();
    const change = saved && machine.endExpiredRest(saved, now);
    if (change) this.saved.set({ ...saved, mission: change.mission });
  }

  private async save(
    apply: (saved: SavedSession, history: Mission[]) => machine.Change | null,
  ): Promise<void> {
    this.saved.set(await this.store.change(this.mission().id, apply));
  }
}
