import { TestBed } from '@angular/core/testing';
import { MissionSession, REST_MS } from './mission-session';

describe('MissionSession', () => {
  let session: MissionSession;

  beforeEach(() => (session = TestBed.inject(MissionSession)));

  function lift(reps = 8, weight = 75, now = 1000) {
    session.startSet();
    session.logSet(reps, weight, now);
  }

  it('starts ready on the first set', () => {
    expect(session.phase()).toBe('ready');
    expect(session.exerciseName()).toBe('Bench press');
    expect(session.setNumber()).toBe(1);
  });

  it('logs a set only while lifting', () => {
    session.logSet(8, 75);
    expect(session.sets()).toEqual([]);
  });

  it('saves the set and an absolute rest deadline', () => {
    lift(8, 75, 5000);
    expect(session.sets()[0]).toMatchObject({
      exerciseId: 1,
      reps: 8,
      weight: 75,
      unit: 'lb',
      loggedAt: 5000,
    });
    expect(session.phase()).toBe('resting');
    expect(session.mission().restEndsAt).toBe(5000 + REST_MS);
  });

  it('returns to ready when the rest elapses', () => {
    lift(8, 75, 0);
    session.tick(REST_MS - 1);
    expect(session.phase()).toBe('resting');
    session.tick(REST_MS);
    expect(session.phase()).toBe('ready');
    expect(session.mission().restEndsAt).toBeUndefined();
  });

  it('can end a rest early', () => {
    lift();
    session.startSet();
    expect(session.phase()).toBe('lifting');
    expect(session.mission().restEndsAt).toBeUndefined();
  });

  it('advances after the planned sets and prefills per exercise', () => {
    lift();
    expect(session.lastSet()?.weight).toBe(75);
    lift();
    expect(session.setNumber()).toBe(3);
    lift();
    expect(session.exerciseName()).toBe('Barbell row');
    expect(session.setNumber()).toBe(1);
    expect(session.lastSet()).toBeUndefined();
  });

  it('stops after the last planned set', () => {
    for (let i = 0; i < 5; i++) lift();
    expect(session.allSetsLogged()).toBe(true);
    session.startSet();
    expect(session.phase()).not.toBe('lifting');
    expect(session.sets().length).toBe(5);
  });
});
