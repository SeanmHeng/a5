import { Injectable } from '@angular/core';
import { db } from '../data/db';
import { Mission } from '../data/models';
import { Change, SavedSession } from './mission-machine';

/** Saves the live mission in IndexedDB. Each method is one transaction. */
@Injectable({ providedIn: 'root' })
export class MissionStore {
  /** Resumes the active mission, or saves `fresh` if there is none. Only one can be active. */
  openActive(fresh: Omit<Mission, 'id'>): Promise<SavedSession> {
    return db.transaction('rw', db.missions, db.sets, async () => {
      const active = await db.missions.where('status').equals('active').first();
      return this.read(active?.id ?? (await db.missions.add(fresh)));
    });
  }

  /** Applies a change to what is saved now, so a stale or repeated request can't apply twice. */
  change(missionId: number, apply: (saved: SavedSession) => Change | null): Promise<SavedSession> {
    return db.transaction('rw', db.missions, db.sets, async () => {
      const saved = await this.read(missionId);
      const change = apply(saved);
      if (!change) return saved;
      if (change.newSet) await db.sets.add(change.newSet);
      await db.missions.put(change.mission);
      return this.read(missionId);
    });
  }

  private async read(missionId: number): Promise<SavedSession> {
    const mission = await db.missions.get(missionId);
    const sets = await db.sets.where('missionId').equals(missionId).sortBy('id');
    return { mission: mission!, sets };
  }
}
