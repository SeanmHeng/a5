import { computed, inject, Injectable, signal } from '@angular/core';
import { buddyName } from '../data/buddies';
import { today, weekdayIndex } from '../data/dates';
import { BuddyId, Mission, Unit, Workout } from '../data/models';
import { nextWorkout } from '../data/plan';
import { PlayerStore } from '../data/player-store';
import { multiplier, streak } from '../data/rules';
import * as machine from './mission-machine';
import { SavedSession } from './mission-machine';
import { MissionStore } from './mission-store';

/** The live mission: ready → lifting → resting → ready. Every change is saved before it shows. */
@Injectable({ providedIn: 'root' })
export class MissionSession {
  private readonly store = inject(MissionStore);
  private readonly players = inject(PlayerStore);

  private readonly unitChoice = signal<Unit>('lb');
  /** The unit chosen at setup. */
  readonly unit = this.unitChoice.asReadonly();
  private readonly names = signal(new Map<number, string>());
  /** `undefined` until loaded, `null` on a rest day. */
  private readonly todays = signal<Workout | null | undefined>(undefined);
  /** The workout planned for today, from the split. */
  readonly todaysWorkout = this.todays.asReadonly();
  /** Loaded, with no mission to resume or show. */
  readonly noMission = computed(() => !this.loaded() && this.todays() !== undefined);
  private readonly equipped = signal<BuddyId>('buddy-1');
  readonly equippedBuddy = this.equipped.asReadonly();
  private readonly run = signal(0);
  readonly streak = this.run.asReadonly();
  readonly multiplier = computed(() => multiplier(this.run()));
  private readonly upcoming = signal<ReturnType<typeof nextWorkout>>(undefined);
  /** The next training day after today. */
  readonly nextWorkout = this.upcoming.asReadonly();

  private readonly saved = signal<SavedSession | null>(null);
  readonly loaded = computed(() => this.saved() !== null);

  // Read these only once `loaded` is true.
  readonly mission = computed(() => this.saved()!.mission);
  readonly sets = computed(() => this.saved()!.sets);
  readonly phase = computed(() => this.mission().phase!);
  /** The buddy recorded when the mission started. */
  readonly buddyName = computed(() => buddyName(this.mission().buddyId!));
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
    return this.names().get(exerciseId)!;
  }

  /** Resumes the active mission or shows today's finished one. Starts nothing. */
  load(now = Date.now()): Promise<void> {
    return this.open(false, now);
  }

  /** Starts the mission planned for today, or resumes the active one. */
  start(now = Date.now()): Promise<void> {
    return this.open(true, now);
  }

  private async open(start: boolean, now: number): Promise<void> {
    const date = today();
    const { profile, exercises, plan } = await this.players.load(date);
    this.unitChoice.set(profile.unit);
    this.names.set(new Map(exercises.map((e) => [e.id, e.name])));
    const planned = plan?.week[weekdayIndex(date)] ?? null;
    const buddyId = profile.equippedBuddyId;
    const session = await this.store.open(date, start ? { buddyId, planned } : undefined);
    this.run.set(streak(await this.store.history()));
    this.equipped.set(buddyId);
    this.upcoming.set(plan && nextWorkout(plan.week, date));
    this.todays.set(planned);
    this.saved.set(session);
    this.tick(now);
  }

  startSet(): Promise<void> {
    return this.save(machine.startSet);
  }

  logSet(reps: number, weight: number, now = Date.now()): Promise<void> {
    return this.save((saved) => machine.logSet(saved, { reps, weight, unit: this.unit() }, now));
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
