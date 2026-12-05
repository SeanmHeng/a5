import { Injectable } from '@angular/core';
import { db } from '../data/db';
import { Mission } from '../data/models';
import { activate, Change, SavedSession } from './mission-machine';

/** Saves the live mission in IndexedDB. Each method is one transaction. */
@Injectable({ providedIn: 'root' })
export class MissionStore {
  /**
   * Resumes the active mission, since only one can be active. Otherwise opens the mission already
   * stored for `fresh`'s date (starting it if pending), or saves `fresh`.
   */
  open(fresh: Omit<Mission, 'id'>): Promise<SavedSession> {
    return db.transaction('rw', db.missions, db.sets, async () => {
      const active = await db.missions.where('status').equals('active').first();
      if (active) return this.read(active.id);

      const dated = await db.missions.where('scheduledDate').equals(fresh.scheduledDate).first();
      if (!dated) return this.read(await db.missions.add(fresh));
      await db.missions.put(activate(dated, fresh));
      return this.read(dated.id);
    });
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
