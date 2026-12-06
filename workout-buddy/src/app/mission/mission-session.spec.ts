import { TestBed } from '@angular/core/testing';
import { addDays, today } from '../data/dates';
import { SHORT_REST_SECONDS, setShortRest } from '../data/dev-aids';
import { MemoryPlayerStore, setUpPlayer } from '../data/memory-player-store';
import { Mission } from '../data/models';
import { PlayerStore } from '../data/player-store';
import { MemoryMissionStore } from './memory-mission-store';
import { MissionSession } from './mission-session';
import { MissionStore } from './mission-store';

/** The rest after a Bench press set. */
const REST_MS = 180_000;

function completed(id: number, date: string): Mission {
  const workout = { name: 'Upper', exercises: [] };
  return { id, scheduledDate: date, dueDate: date, workout, status: 'completed' };
}

describe('MissionSession', () => {
  let store: MemoryMissionStore;
  let players: MemoryPlayerStore;
  let session: MissionSession;

  /** A new session over the same store, as after a page refresh. `start` taps Embark. */
  async function open(now = 0, start = false): Promise<MissionSession> {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        { provide: MissionStore, useValue: store },
        { provide: PlayerStore, useValue: players },
      ],
    });
    const opened = TestBed.inject(MissionSession);
    await opened.load(now);
    if (start) await opened.start(now);
    return opened;
  }

  beforeEach(async () => {
    store = new MemoryMissionStore();
    players = setUpPlayer();
    session = await open(0, true);
  });

  it('opens without starting the mission planned today', async () => {
    store = new MemoryMissionStore();
    session = await open();
    expect(session.loaded()).toBe(false);
    expect(session.todaysWorkout()?.name).toBe('Upper');
    expect(store.saved).toBeUndefined();
  });

  async function lift(reps = 8, weight = 75, now = 1000) {
    await session.startSet();
    await session.logSet(reps, weight, now);
  }

  it('starts ready on the first set', () => {
    expect(session.phase()).toBe('ready');
    expect(session.exerciseName()).toBe('Bench press');
    expect(session.setNumber()).toBe(1);
  });

  it('rests each exercise for its own time, and not after the final set', async () => {
    const rests: (number | undefined)[] = [];
    for (let i = 0; i < 5; i++) {
      await lift(8, 75, 0);
      rests.push(session.mission().restEndsAt);
    }
    // The last planned bench set still rests before the row.
    expect(rests).toEqual([180_000, 180_000, 180_000, 60_000, undefined]);
    expect(session.phase()).toBe('ready');
  });

  it('takes the unit and buddy from setup', async () => {
    players.player!.profile = {
      ...players.player!.profile,
      unit: 'kg',
      equippedBuddyId: 'buddy-2',
    };
    store = new MemoryMissionStore();
    session = await open(0, true);
    await lift();
    expect(session.buddyName()).toBe('Buddy 2');
    expect(session.sets()[0].unit).toBe('kg');
  });

  it('starts nothing on a rest day', async () => {
    players.player!.plan = { effectiveFrom: '2000-01-01', week: Array(7).fill(null) };
    store = new MemoryMissionStore();
    session = await open(0, true);
    expect(session.todaysWorkout()).toBeNull();
    expect(session.loaded()).toBe(false);
    expect(store.saved).toBeUndefined();
  });

  it('logs a set only while lifting', async () => {
    await session.logSet(8, 75);
    expect(session.sets()).toEqual([]);
  });

  it('logs one set when asked twice', async () => {
    await session.startSet();
    await Promise.all([session.logSet(8, 75), session.logSet(8, 75)]);
    expect(session.sets().length).toBe(1);
  });

  it('saves the set and an absolute rest deadline', async () => {
    await lift(8, 75, 5000);
    expect(store.saved!.sets[0]).toMatchObject({
      exerciseId: 1,
      reps: 8,
      weight: 75,
      unit: 'lb',
      loggedAt: 5000,
    });
    expect(store.saved!.mission).toMatchObject({ phase: 'resting', restEndsAt: 5000 + REST_MS });
  });

  it('rests 10 seconds when the short-rest testing aid is on', async () => {
    setShortRest(true);
    try {
      await lift(8, 75, 5000);
    } finally {
      setShortRest(false);
    }
    expect(store.saved!.mission.restEndsAt).toBe(5000 + SHORT_REST_SECONDS * 1000);
  });

  it('saves a set logged after switching units in the new unit', async () => {
    await lift(8, 100);
    await session.setUnit('kg');
    await session.startSet();
    await session.logSet(8, 45.4, 2000);
    expect(store.saved!.sets.map((s) => s.unit)).toEqual(['lb', 'kg']);
    expect(store.saved!.sets[0].weight).toBe(100);
  });

  it('returns to ready when the rest elapses', async () => {
    await lift(8, 75, 0);
    session.tick(REST_MS - 1);
    expect(session.phase()).toBe('resting');
    session.tick(REST_MS);
    expect(session.phase()).toBe('ready');
    expect(session.mission().restEndsAt).toBeUndefined();
  });

  it('resumes a rest with the same deadline', async () => {
    await lift(8, 75, 0);
    session = await open(30_000);
    expect(session.phase()).toBe('resting');
    expect(session.mission().restEndsAt).toBe(REST_MS);
    expect(session.sets().length).toBe(1);
  });

  it('resumes as ready when the rest expired while away', async () => {
    await lift(8, 75, 0);
    session = await open(REST_MS + 1);
    expect(session.phase()).toBe('ready');
    await session.startSet();
    expect(session.phase()).toBe('lifting');
  });

  it('resumes on the same exercise while lifting', async () => {
    for (let i = 0; i < 3; i++) await lift();
    await session.startSet();
    session = await open();
    expect(session.phase()).toBe('lifting');
    expect(session.exerciseName()).toBe('Barbell row');
  });

  it('leaves the shown state alone when a save fails', async () => {
    await session.startSet();
    store.failing = true;
    await expect(session.logSet(8, 75)).rejects.toThrow();
    expect(session.phase()).toBe('lifting');
    expect(session.sets()).toEqual([]);
  });

  it('can end a rest early', async () => {
    await lift();
    await session.startSet();
    expect(session.phase()).toBe('lifting');
    expect(session.mission().restEndsAt).toBeUndefined();
  });

  it('advances after the planned sets and prefills per exercise', async () => {
    await lift();
    expect(session.lastSet()?.weight).toBe(75);
    await lift();
    expect(session.setNumber()).toBe(3);
    await lift();
    expect(session.exerciseName()).toBe('Barbell row');
    expect(session.setNumber()).toBe(1);
    expect(session.lastSet()).toBeUndefined();
  });

  it('stops after the last planned set', async () => {
    for (let i = 0; i < 5; i++) await lift();
    expect(session.allSetsLogged()).toBe(true);
    await session.startSet();
    expect(session.phase()).not.toBe('lifting');
    expect(session.sets().length).toBe(5);
  });

  it('awards one payout however often finish is asked', async () => {
    await lift();
    await Promise.all([session.finish(5000), session.finish(6000)]);
    await session.finish(7000);
    expect(session.mission()).toMatchObject({ status: 'completed', completedAt: 5000 });
    expect(session.award()).toMatchObject({ xp: 55, gold: 2, multiplier: 1.1 });
  });

  it('reopens a completed mission with its original payout', async () => {
    await lift();
    await session.finish();
    store.earlier = [completed(2, '2000-01-01')];
    session = await open();
    await session.finish();
    await session.startSet();
    expect(session.mission().status).toBe('completed');
    expect(session.mission().phase).toBeUndefined();
    expect(session.award()?.xp).toBe(55);
  });

  it('pays by the streak since the last missed mission', async () => {
    store.earlier = [
      completed(2, '2000-01-01'),
      { ...completed(3, '2000-01-02'), status: 'missed' },
      completed(4, '2000-01-03'),
      completed(5, '2000-01-04'),
    ];
    await lift();
    await session.finish();
    expect(session.award()).toMatchObject({ xp: 65, multiplier: 1.3 });
  });

  it('does not finish without a logged set', async () => {
    await session.finish();
    expect(session.mission().status).toBe('active');
    expect(session.award()).toBeUndefined();
  });

  it('returns a mission with no sets to pending, and can start it again', async () => {
    await session.startSet();
    await session.abandon();
    expect(session.loaded()).toBe(false);
    expect(store.saved!.mission.status).toBe('pending');
    expect(store.saved!.mission.award).toBeUndefined();
    session = await open();
    expect(session.loaded()).toBe(false);
    await session.start();
    expect(session.mission()).toMatchObject({ status: 'active', phase: 'ready' });
  });

  it('does not abandon a mission that has sets', async () => {
    await lift();
    await session.abandon();
    expect(session.mission().status).toBe('active');
  });

  it('switches between sets and returns with the count and rest intact', async () => {
    await lift(8, 75, 0);
    await session.switchExercise(1);
    expect(session.exerciseName()).toBe('Barbell row');
    expect(session.mission()).toMatchObject({ phase: 'resting', restEndsAt: REST_MS });
    session = await open(1000);
    expect(session.exerciseName()).toBe('Barbell row');
    await session.switchExercise(0);
    expect(session.setNumber()).toBe(2);
  });

  it('does not switch while lifting', async () => {
    await session.startSet();
    await session.switchExercise(1);
    expect(session.exerciseName()).toBe('Bench press');
  });

  it('wraps to the first unfinished exercise', async () => {
    await session.switchExercise(1);
    await lift();
    await lift();
    expect(session.exerciseName()).toBe('Bench press');
    expect(session.allSetsLogged()).toBe(false);
  });

  it('does not let extra sets cover another exercise', async () => {
    await session.switchExercise(1);
    await lift();
    await lift();
    await session.switchExercise(1);
    await lift();
    expect(session.exerciseName()).toBe('Bench press');
    await lift();
    await lift();
    expect(session.sets().length).toBe(5);
    expect(session.allSetsLogged()).toBe(false);
  });

  /** Stores a 75 × 6 bench set from an earlier completed mission. */
  async function benchedBefore() {
    const set = { id: 100, missionId: 2, exerciseId: 1, reps: 6, weight: 75, loggedAt: 0 };
    store.saved = { ...store.saved!, earlierSets: [{ ...set, unit: 'lb' }] };
    session = await open();
  }

  it('pays one PR bonus per exercise, however many sets beat the record', async () => {
    await benchedBefore();
    await lift(6, 80);
    await lift(6, 85);
    await lift(6, 85);
    await lift();
    await lift();
    expect(session.expectedGold()).toEqual({ percent: 100, completionGold: 10, prBonus: 5 });
    await session.finish();
    expect(session.award()?.gold).toBe(15);
  });

  it('pays no bonus for matching the record or setting a baseline', async () => {
    await benchedBefore();
    await lift(6, 75);
    await session.switchExercise(1);
    await lift(6, 200);
    await session.finish();
    expect(session.award()?.breakdown).toEqual({ percent: 40, completionGold: 4, prBonus: 0 });
  });

  const lower = () => ({
    id: 2,
    name: 'Lower',
    nameKey: 'lower',
    exercises: [{ exerciseId: 2, sets: 1, restSeconds: 120 }],
  });

  /** Finishes today's mission early, with one set. */
  async function finishScheduled() {
    await lift();
    await session.finish();
  }

  it('pays an extra workout flat, whatever the streak, and leaves the streak alone', async () => {
    await finishScheduled();
    await session.startWorkout(lower());
    expect(session.extra()).toBe(true);
    expect(session.mission().scheduledDate).toBeUndefined();
    await lift();
    await session.finish();
    expect(session.award()).toEqual({
      xp: 25,
      gold: 5,
      breakdown: { completionGold: 5, prBonus: 0 },
    });
    await session.load();
    expect(session.streak()).toBe(1);
    expect(session.completedToday().length).toBe(2);
  });

  it('keeps the scheduled mission when an activity is done first', async () => {
    store = new MemoryMissionStore();
    session = await open();
    await session.startActivity('Swimming');
    expect(session.activity()).toEqual({ minutes: null, distance: null, distanceUnit: 'mi' });
    await session.enterActivity({ minutes: 30, distance: null, distanceUnit: 'mi' });
    await session.finish();
    expect(session.award()).toMatchObject({ xp: 25, gold: 5 });
    await session.start();
    expect(session.mission()).toMatchObject({ status: 'active', workout: { name: 'Upper' } });
    await finishScheduled();
    expect(session.award()?.xp).toBe(55);
  });

  it('allows one active mission', async () => {
    await session.startActivity('Running');
    expect(session.mission().workout.name).toBe('Upper');
    expect(store.earlier).toEqual([]);
  });

  it.each([null, 0, 2.5])('does not finish an activity lasting %s minutes', async (minutes) => {
    store = new MemoryMissionStore();
    session = await open();
    await session.startActivity('Walking');
    await session.enterActivity({ minutes, distance: null, distanceUnit: 'km' });
    await session.finish();
    expect(session.mission().status).toBe('active');
  });

  it('discards an extra mission left with nothing logged', async () => {
    store = new MemoryMissionStore();
    session = await open();
    await session.startActivity('Cycling');
    await session.abandon();
    expect(session.loaded()).toBe(false);
    expect(await store.history()).toEqual([]);
  });

  it('reopens a mission started yesterday and finished today', async () => {
    await lift();
    await session.finish(Date.now());
    const yesterday = addDays(today(), -1);
    store.saved!.mission = {
      ...store.saved!.mission,
      scheduledDate: yesterday,
      dueDate: yesterday,
    };
    session = await open();
    expect(session.mission().status).toBe('completed');
    expect(session.completedToday().length).toBe(1);
  });

  it('saves nothing when reading before a start fails', async () => {
    store = new MemoryMissionStore();
    session = await open();
    store.history = () => Promise.reject(new Error('Read failed'));
    await expect(session.start()).rejects.toThrow();
    expect(store.saved).toBeUndefined();
  });

  it('swaps today for another preset until the mission starts', async () => {
    store = new MemoryMissionStore();
    session = await open();
    await session.chooseWorkout(lower());
    expect(session.scheduledMission()).toMatchObject({ status: 'pending', scheduledDate: today() });
    await session.start();
    expect(session.mission().workout.exercises).toEqual(lower().exercises);
    await session.chooseWorkout({ ...lower(), name: 'Other' });
    expect(store.saved!.mission.workout.name).toBe('Lower');
    expect(players.player!.plan!.week.every((d) => d!.name === 'Upper')).toBe(true);
  });

  it('moves a running rest with its time, for this mission only', async () => {
    await lift(8, 75, 0);
    await session.adjustRest(15, 1000);
    expect(session.mission().restEndsAt).toBe(REST_MS + 15_000);
    expect(session.rest()).toEqual({ name: 'Bench press', seconds: 195 });
    session = await open(2000);
    expect(session.rest().seconds).toBe(195);
    expect(players.player!.plan!.week[0]!.exercises[0].restSeconds).toBe(180);
  });

  it('adjusts the exercise just logged during a rest, even after moving on', async () => {
    for (let i = 0; i < 3; i++) await lift(8, 75, 0);
    expect(session.exerciseName()).toBe('Barbell row');
    await session.adjustRest(-15, 0);
    expect(session.mission().workout.exercises.map((e) => e.restSeconds)).toEqual([165, 60]);
  });

  it('returns to ready when the deadline moves into the past', async () => {
    await lift(8, 75, 0);
    await session.adjustRest(-15, REST_MS - 5000);
    expect(session.phase()).toBe('ready');
    expect(session.mission().restEndsAt).toBeUndefined();
  });

  it('does not revive an expired rest', async () => {
    await lift(8, 75, 0);
    await session.adjustRest(15, REST_MS + 1);
    expect(session.phase()).toBe('ready');
  });

  it('keeps the rest between 15 and 600 seconds', async () => {
    for (let i = 0; i < 40; i++) await session.adjustRest(15);
    expect(session.rest().seconds).toBe(600);
    for (let i = 0; i < 50; i++) await session.adjustRest(-15);
    expect(session.rest().seconds).toBe(15);
  });

  describe('vibration', () => {
    let vibrate: ReturnType<typeof vi.fn>;

    beforeEach(() => {
      vibrate = vi.fn();
      Object.defineProperty(navigator, 'vibrate', { value: vibrate, configurable: true });
      vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
    });

    afterEach(() => {
      delete (navigator as { vibrate?: unknown }).vibrate;
      vi.restoreAllMocks();
    });

    it('buzzes once when a countdown reaches zero', async () => {
      await lift(8, 75, 0);
      session.tick(REST_MS - 1);
      session.tick(REST_MS + 100);
      // A save can show the stored, already expired rest again.
      await session.switchExercise(1);
      session.tick(REST_MS + 200);
      expect(vibrate.mock.calls).toEqual([[400]]);
    });

    it('stays quiet when a rest ends early or had already expired', async () => {
      await lift(8, 75, 0);
      await session.startSet();
      await session.logSet(8, 75, 0);
      session = await open(REST_MS + 100);
      session.tick(REST_MS + 200);
      await lift(8, 75, 0);
      session.tick(REST_MS + 60_000);
      expect(vibrate).not.toHaveBeenCalled();
    });

    it('stays quiet when turned off or off screen', async () => {
      await session.setVibration(false);
      await lift(8, 75, 0);
      session.tick(REST_MS);
      await session.setVibration(true);
      vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
      await lift(8, 75, 1000);
      session.tick(REST_MS + 1000);
      expect(vibrate).not.toHaveBeenCalled();
    });

    it('does not mind a browser that cannot vibrate', async () => {
      Object.defineProperty(navigator, 'vibrate', { value: undefined, configurable: true });
      await lift(8, 75, 0);
      expect(() => session.tick(REST_MS)).not.toThrow();
    });
  });

  it('leaves an older fixed payout as it was', async () => {
    const award = { xp: 55, gold: 10, multiplier: 1.1 };
    await lift();
    store.saved = {
      ...store.saved!,
      mission: { ...store.saved!.mission, status: 'completed', award },
    };
    session = await open();
    await session.finish();
    expect(session.award()).toEqual(award);
  });
});
