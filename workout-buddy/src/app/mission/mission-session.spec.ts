import { TestBed } from '@angular/core/testing';
import { MemoryMissionStore } from './memory-mission-store';
import { REST_MS } from './mission-machine';
import { MissionSession } from './mission-session';
import { MissionStore } from './mission-store';

describe('MissionSession', () => {
  let store: MemoryMissionStore;
  let session: MissionSession;

  /** A new session over the same store, as after a page refresh. */
  async function open(now = 0): Promise<MissionSession> {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [{ provide: MissionStore, useValue: store }] });
    const opened = TestBed.inject(MissionSession);
    await opened.load(now);
    return opened;
  }

  beforeEach(async () => {
    store = new MemoryMissionStore();
    session = await open();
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
});
