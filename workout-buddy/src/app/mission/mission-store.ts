import { Injectable } from '@angular/core';
import { db } from '../data/db';
import { BuddyId, LocalDate, Mission, Workout } from '../data/models';
import { activate, Change, newMission, SavedSession } from './mission-machine';

/** Saves the live mission in IndexedDB. Each method is one transaction. */
@Injectable({ providedIn: 'root' })
export class MissionStore {
  /**
   * Resumes the active mission, since only one can be active, or opens the started or finished one
   * stored for `date`. Only with `start` does a pending or new mission for `date` begin. Returns
   * `null` when there is nothing to show, as before starting or on a rest day.
   */
  open(
    date: LocalDate,
    start?: { buddyId: BuddyId; planned: Workout | null },
  ): Promise<SavedSession | null> {
    return db.transaction('rw', db.missions, db.sets, async () => {
      const active = await db.missions.where('status').equals('active').first();
      if (active) return this.read(active.id);

      const dated = await db.missions.where('scheduledDate').equals(date).first();
      if (dated && start) await db.missions.put(activate(dated, start.buddyId));
      if (dated && (start || dated.status !== 'pending')) return this.read(dated.id);
      if (dated || !start?.planned) return null;
      return this.read(await db.missions.add(newMission(date, start.planned, start.buddyId)));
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
      if (change.newSet) await db.sets.add(change.newSet);
      await db.missions.put(change.mission);
      return this.read(missionId);
    });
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
