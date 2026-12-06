import { Injectable } from '@angular/core';
import { db } from '../data/db';
import { Activity, BuddyId, LocalDate, Mission, SetRecord, Workout } from '../data/models';
import { overdue, Placement } from '../data/schedule';
import {
  activate,
  Change,
  extraMission,
  missionToShow,
  pendingMission,
  rescheduled,
  SavedSession,
} from './mission-machine';

/** Saves missions in IndexedDB. Each method is one transaction, and only one mission is active. */
@Injectable({ providedIn: 'root' })
export class MissionStore {
  /** Opens a started or finished mission without changing anything. See `missionToShow`. */
  show(date: LocalDate, id?: number): Promise<SavedSession | null> {
    return db.transaction('r', db.missions, db.sets, async () => {
      const mission = missionToShow(await db.missions.toArray(), date, id);
      return mission ? this.read(mission.id) : null;
    });
  }

  /**
   * Starts the scheduled mission for `date`, or opens it if already finished. An active mission is
   * resumed instead. Returns `null` when nothing is scheduled.
   */
  start(date: LocalDate, buddyId: BuddyId, planned: Workout | null): Promise<SavedSession | null> {
    return db.transaction('rw', db.missions, db.sets, async () => {
      const active = await this.activeId();
      if (active) return this.read(active);

      const dated = await this.scheduledFor(date);
      if (dated) {
        await db.missions.put(activate(dated, buddyId));
        return this.read(dated.id);
      }
      if (!planned) return null;
      return this.read(await db.missions.add(activate(pendingMission(date, planned), buddyId)));
    });
  }

  /** Starts an extra workout or activity, or resumes the active mission. */
  startExtra(
    date: LocalDate,
    buddyId: BuddyId,
    workout: Workout,
    activity?: Activity,
  ): Promise<SavedSession> {
    return db.transaction('rw', db.missions, db.sets, async () =>
      this.read(
        (await this.activeId()) ??
          (await db.missions.add(extraMission(date, workout, buddyId, activity))),
      ),
    );
  }

  /** Swaps the workout of `date`'s scheduled mission, unless it has started. Returns the mission. */
  choose(date: LocalDate, workout: Workout): Promise<Mission> {
    return db.transaction('rw', db.missions, async () => {
      const dated = await this.scheduledFor(date);
      if (!dated) {
        const mission = pendingMission(date, workout);
        return { ...mission, id: await db.missions.add(mission) };
      }
      if (dated.status !== 'pending') return dated;
      const mission = { ...dated, workout };
      await db.missions.put(mission);
      return mission;
    });
  }

  /** Moves or swaps workouts: see `rescheduled`. All of it is saved, or none of it. */
  reschedule(placements: Placement[], today: LocalDate): Promise<void> {
    return db.transaction('rw', db.missions, async () => {
      const changed = rescheduled(await db.missions.toArray(), placements, today);
      await db.missions.bulkPut(changed as Mission[]);
    });
  }

  /** Saves every workout due before `today` that never started as missed: see `overdue`. */
  resolveOverdue(today: LocalDate): Promise<void> {
    return db.transaction('rw', db.missions, db.profile, db.plans, async () => {
      const profile = await db.profile.get('player');
      if (!profile) return;
      const missed = overdue(
        today,
        profile.trackingStart,
        await db.plans.toArray(),
        await db.missions.toArray(),
      );
      await db.missions.bulkPut(missed as Mission[]);
    });
  }

  /** The sets of every completed mission. */
  completedSets(): Promise<SetRecord[]> {
    return db.transaction('r', db.missions, db.sets, async () => {
      const ids = await db.missions.where('status').equals('completed').primaryKeys();
      return db.sets.where('missionId').anyOf(ids).toArray();
    });
  }

  /** Every stored mission. */
  history(): Promise<Mission[]> {
    return db.missions.toArray();
  }

  /**
   * Applies a change to what is saved now, so a stale or repeated request can't apply twice.
   * `history` is every stored mission.
   */
  change(
    missionId: number,
    apply: (saved: SavedSession, history: Mission[]) => Change | null,
  ): Promise<SavedSession> {
    return db.transaction('rw', db.missions, db.sets, async () => {
      const saved = await this.read(missionId);
      const change = apply(saved, await db.missions.toArray());
      if (!change) return saved;
      if (change.discard) {
        await db.missions.delete(missionId);
        return { ...saved, mission: change.mission };
      }
      if (change.newSet) await db.sets.add(change.newSet);
      await db.missions.put(change.mission);
      return this.read(missionId);
    });
  }

  private async activeId(): Promise<number | undefined> {
    return (await db.missions.where('status').equals('active').first())?.id;
  }

  /** The scheduled mission due on `date`, which may have been moved there. */
  private scheduledFor(date: LocalDate): Promise<Mission | undefined> {
    return db.missions
      .where('dueDate')
      .equals(date)
      .filter((m) => m.scheduledDate !== undefined)
      .first();
  }

  private async read(missionId: number): Promise<SavedSession> {
    const mission = await db.missions.get(missionId);
    const sets = await db.sets.where('missionId').equals(missionId).sortBy('id');
    const completed = await db.missions.where('status').equals('completed').primaryKeys();
    const earlierSets = await db.sets
      .where('missionId')
      .anyOf(completed.filter((id) => id !== missionId))
      .toArray();
    return { mission: mission!, sets, earlierSets };
  }
}
