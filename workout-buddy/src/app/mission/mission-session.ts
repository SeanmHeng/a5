import { computed, inject, Injectable, signal } from '@angular/core';
import { buddyName } from '../data/buddies';
import { today, weekdayIndex } from '../data/dates';
import { SHORT_REST_SECONDS, shortRest } from '../data/dev-aids';
import { Activity, BuddyId, LocalDate, Mission, Preset, Unit, Workout } from '../data/models';
import { dayFor, nextWorkout } from '../data/plan';
import { dueOn } from '../data/schedule';
import { Player, PlayerStore } from '../data/player-store';
import { multiplier, streak } from '../data/rules';
import * as machine from './mission-machine';
import { SavedSession } from './mission-machine';
import { MissionStore } from './mission-store';

const BUZZ_MS = 400;
// A countdown found this long after zero ran out while the app wasn't on screen.
const ON_SCREEN_MS = 1000;

/** The live mission: ready → lifting → resting → ready. Every change is saved before it shows. */
@Injectable({ providedIn: 'root' })
export class MissionSession {
  private readonly store = inject(MissionStore);
  private readonly players = inject(PlayerStore);

  private readonly unitChoice = signal<Unit>('lb');
  /** The unit chosen at setup. */
  readonly unit = this.unitChoice.asReadonly();
  private readonly names = signal(new Map<number, string>());
  private readonly day = signal<LocalDate>(today());
  /** The day the signals below were read for. */
  readonly date = this.day.asReadonly();
  private readonly todays = signal<Workout | null>(null);
  /** The workout planned for today, from the split. `null` on a rest day. */
  readonly todaysWorkout = this.todays.asReadonly();
  private readonly library = signal<Preset[]>([]);
  readonly presets = this.library.asReadonly();
  private readonly history = signal<Mission[]>([]);
  /** Today's scheduled mission, once stored. */
  readonly scheduledMission = computed(() =>
    this.history().find((m) => !machine.isExtra(m) && m.dueDate === this.day()),
  );
  readonly activeMission = computed(() => this.history().find((m) => m.status === 'active'));
  readonly completedToday = computed(() =>
    this.history().filter((m) => machine.completedOn(m, this.day())),
  );
  readonly streak = computed(() => streak(this.history()));
  readonly multiplier = computed(() => multiplier(this.streak()));
  private readonly equipped = signal<BuddyId>('buddy-1');
  readonly equippedBuddy = this.equipped.asReadonly();
  private readonly upcoming = signal<ReturnType<typeof nextWorkout>>(undefined);
  /** The next training day after today. */
  readonly nextWorkout = this.upcoming.asReadonly();
  private vibration = true;
  /** The rest deadline last seen to pass, so each countdown buzzes at most once. */
  private endedRest?: number;

  private readonly saved = signal<SavedSession | null>(null);
  readonly loaded = computed(() => this.saved() !== null);

  // Read these only once `loaded` is true.
  readonly mission = computed(() => this.saved()!.mission);
  readonly sets = computed(() => this.saved()!.sets);
  readonly phase = computed(() => this.mission().phase!);
  readonly activity = computed(() => this.mission().activity);
  readonly extra = computed(() => machine.isExtra(this.mission()));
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

  /** The exercise the rest buttons change, and its rest time in this mission. */
  readonly rest = computed(() => {
    const { exerciseId, restSeconds } =
      this.mission().workout.exercises[machine.restTarget(this.saved()!)];
    return { name: this.exerciseNameFor(exerciseId), seconds: restSeconds };
  });

  /** The last set logged for the current exercise, used to prefill the fields. */
  readonly lastSet = computed(() =>
    this.sets()
      .filter((s) => s.exerciseId === this.planned().exerciseId)
      .at(-1),
  );

  exerciseNameFor(exerciseId: number): string {
    return this.names().get(exerciseId)!;
  }

  /** Shows a mission without starting anything: see `MissionStore.show`. */
  load(now = Date.now(), id?: number): Promise<void> {
    return this.open((date) => this.store.show(date, id), now);
  }

  /** Starts the mission scheduled today, or resumes the active one. */
  start(now = Date.now()): Promise<void> {
    return this.open(
      (date, { profile }, planned) => this.store.start(date, profile.equippedBuddyId, planned),
      now,
    );
  }

  /** Starts an extra mission from a preset, or resumes the active one. */
  startWorkout(preset: Preset, now = Date.now()): Promise<void> {
    return this.open(
      (date, { profile }) => this.store.startExtra(date, profile.equippedBuddyId, dayFor(preset)),
      now,
    );
  }

  /** Starts an extra activity, or resumes the active mission. */
  startActivity(name: string, now = Date.now()): Promise<void> {
    return this.open((date, { profile }) => {
      const distanceUnit = profile.unit === 'kg' ? 'km' : 'mi';
      return this.store.startExtra(
        date,
        profile.equippedBuddyId,
        { name, exercises: [] },
        { minutes: null, distance: null, distanceUnit },
      );
    }, now);
  }

  /** Does another preset today in place of the planned workout. The plan stays as it is. */
  async chooseWorkout(preset: Preset): Promise<void> {
    const chosen = await this.store.choose(this.day(), dayFor(preset));
    this.history.update((all) => [...all.filter((m) => m.id !== chosen.id), chosen]);
  }

  /** Everything is read before `write`, so nothing can fail once a mission is saved. */
  private async open(
    write: (
      date: LocalDate,
      player: Player,
      planned: Workout | null,
    ) => Promise<SavedSession | null>,
    now: number,
  ): Promise<void> {
    const date = today();
    await this.store.resolveOverdue(date);
    const player = await this.players.load(date);
    const { profile, exercises, presets, plan, laterPlan } = player;
    const history = await this.store.history();
    // What is due today, which isn't the template's workout once that has been moved.
    const planned = dueOn(date, plan?.week[weekdayIndex(date)] ?? null, history)?.workout ?? null;
    const session = await write(date, player, planned);

    this.day.set(date);
    this.unitChoice.set(profile.unit);
    this.vibration = profile.vibration ?? true;
    this.names.set(new Map(exercises.map((e) => [e.id, e.name])));
    this.library.set(presets);
    // As read before `write`: Today is still on screen while the page turns away from it.
    this.history.set(history);
    this.equipped.set(profile.equippedBuddyId);
    this.upcoming.set(plan && nextWorkout(plan.week, date, laterPlan, history));
    this.todays.set(planned);
    this.saved.set(session);
    this.settle(now);
  }

  /** Changes the current exercise's rest, or during a rest the one just logged. */
  adjustRest(seconds: number, now = Date.now()): Promise<void> {
    return this.save((saved) => machine.adjustRest(saved, seconds, now));
  }

  enterActivity(activity: Activity): Promise<void> {
    return this.save((saved) => machine.enterActivity(saved, activity));
  }

  async setUnit(unit: Unit): Promise<void> {
    await this.players.update({ unit });
    this.unitChoice.set(unit);
  }

  async setVibration(on: boolean): Promise<void> {
    await this.players.setVibration(on);
    this.vibration = on;
  }

  startSet(): Promise<void> {
    return this.save(machine.startSet);
  }

  logSet(reps: number, weight: number, now = Date.now()): Promise<void> {
    const rest = shortRest() ? SHORT_REST_SECONDS : undefined;
    return this.save((saved) =>
      machine.logSet(saved, { reps, weight, unit: this.unit() }, now, rest),
    );
  }

  switchExercise(exerciseIndex: number): Promise<void> {
    return this.save((saved) => machine.switchExercise(saved, exerciseIndex));
  }

  /** Completes the mission, early or not. Needs a logged set, or an activity's duration. */
  finish(now = Date.now()): Promise<void> {
    return this.save((saved, history) => machine.finish(saved, history, now));
  }

  /** Ends a session with nothing logged, leaving nothing loaded. */
  async abandon(): Promise<void> {
    await this.save(machine.abandon);
    if (this.mission().status === 'pending') this.saved.set(null);
  }

  /**
   * Shows Ready once the rest deadline has passed, and buzzes if it passed on screen. Nothing is
   * saved: the stored deadline already says the rest is over.
   */
  tick(now = Date.now()): void {
    const previous = this.endedRest;
    const ended = this.settle(now);
    if (ended === undefined || ended === previous || now - ended >= ON_SCREEN_MS) return;
    // Optional call: some browsers, including Safari on iPhone, can't vibrate.
    if (this.vibration && !document.hidden) navigator.vibrate?.(BUZZ_MS);
  }

  /** Shows Ready for an expired rest and returns the deadline that passed. */
  private settle(now: number): number | undefined {
    const saved = this.saved();
    const change = saved && machine.endExpiredRest(saved, now);
    if (!change) return undefined;
    this.saved.set({ ...saved, mission: change.mission });
    return (this.endedRest = saved.mission.restEndsAt);
  }

  private async save(
    apply: (saved: SavedSession, history: Mission[]) => machine.Change | null,
  ): Promise<void> {
    this.saved.set(await this.store.change(this.mission().id, apply));
  }
}
