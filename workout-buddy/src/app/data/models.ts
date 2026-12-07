/** A local calendar day as `YYYY-MM-DD`. Build these with the helpers in `dates.ts`. */
export type LocalDate = string;

export type Unit = 'lb' | 'kg';
export type BuddyId = 'buddy-1' | 'buddy-2';
/** `test-gold-…` is the Profile testing aid: a purchase with a negative cost. */
export type ItemId = 'lantern' | BuddyId | `test-gold-${number}`;

export interface Measurement {
  value: number;
  unit: Unit;
}

/** The single local player. */
export interface Profile {
  id: 'player';
  unit: Unit;
  equippedBuddyId: BuddyId;
  /** The day setup finished. Nothing is scheduled before it. */
  trackingStart: LocalDate;
  bodyWeight?: Measurement;
  /** Rest-over vibration. Missing means on. */
  vibration?: boolean;
}

export interface Exercise {
  id: number;
  name: string;
  /** The name trimmed and lowercased, so "Bench press" and "bench press " are one exercise. */
  nameKey: string;
}

export interface PlannedExercise {
  exerciseId: number;
  sets: number;
  /** Rest taken after each of this exercise's sets in this workout. */
  restSeconds: number;
}

export interface Workout {
  name: string;
  exercises: PlannedExercise[];
}

/** A named workout, built once and placed on any number of days. */
export interface Preset extends Workout {
  id: number;
  /** The name trimmed and lowercased. Preset names are unique by this. */
  nameKey: string;
}

/** A training day's own copy of a preset. */
export interface PlanDay extends Workout {
  presetId: number;
}

/** One version of the weekly split. It applies from `effectiveFrom` until a later version does. */
export interface PlanVersion {
  effectiveFrom: LocalDate;
  /** Seven entries, Monday first. `null` is a rest day. */
  week: (PlanDay | null)[];
}

export type MissionStatus = 'pending' | 'active' | 'completed' | 'missed';
export type MissionPhase = 'ready' | 'lifting' | 'resting';

export type DistanceUnit = 'km' | 'mi';

/** What is entered on an activity mission. */
export interface Activity {
  minutes: number | null;
  distance: number | null;
  distanceUnit: DistanceUnit;
}

export interface GoldBreakdown {
  /** Planned sets logged, as a whole percentage. Missing on extra missions, which pay flat. */
  percent?: number;
  completionGold: number;
  prBonus: number;
}

export interface Award {
  xp: number;
  /** Completion gold plus PR bonus. */
  gold: number;
  /** Missing on extra missions, which have none. */
  multiplier?: number;
  /** Missing on missions completed while gold was a fixed amount. */
  breakdown?: GoldBreakdown;
}

/** A dated workout. Stored only once it is opened, moved, started, or resolved. */
export interface Mission {
  id: number;
  /**
   * The template day this mission came from. It never changes, so a moved mission leaves it free.
   * Missing marks an extra mission: the unique index skips it, so a day can hold several.
   */
  scheduledDate?: LocalDate;
  /** The day the mission is due now. */
  dueDate: LocalDate;
  /** Copied from the template, so later plan edits don't change it. */
  workout: Workout;
  status: MissionStatus;
  /** Present on an activity mission, whose workout has no exercises. */
  activity?: Activity;

  /** Set when the mission starts. */
  buddyId?: BuddyId;
  phase?: MissionPhase;
  /** Index into `workout.exercises`. */
  exerciseIndex?: number;
  /** Absolute rest deadline in epoch milliseconds. */
  restEndsAt?: number;

  /** Set when the mission completes. */
  completedAt?: number;
  award?: Award;
}

export interface SetRecord {
  id: number;
  missionId: number;
  exerciseId: number;
  reps: number;
  weight: number;
  unit: Unit;
  /** Epoch milliseconds. */
  loggedAt: number;
}

export interface OwnedBuddy {
  buddyId: BuddyId;
  claimedAt: number;
}

export interface Purchase {
  itemId: ItemId;
  cost: number;
  purchasedAt: number;
}
