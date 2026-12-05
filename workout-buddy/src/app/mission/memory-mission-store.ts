import { BuddyId, LocalDate, Mission, Workout } from '../data/models';
import { activate, Change, newMission, SavedSession } from './mission-machine';
import { MissionStore } from './mission-store';

/** Test stand-in for IndexedDB. Set `failing` to make saves reject. */
export class MemoryMissionStore implements Pick<MissionStore, 'open' | 'history' | 'change'> {
  saved?: SavedSession;
  /** Other stored missions. */
  earlier: Mission[] = [];
  failing = false;

  async open(
    date: LocalDate,
    start?: { buddyId: BuddyId; planned: Workout | null },
  ): Promise<SavedSession | null> {
    this.check();
    if (start && this.saved) {
      this.saved = { ...this.saved, mission: activate(this.saved.mission, start.buddyId) };
    } else if (start?.planned) {
      const mission = { ...newMission(date, start.planned, start.buddyId), id: 1 };
      this.saved = { mission, sets: [], earlierSets: [] };
    }
    return this.saved?.mission.status === 'pending' ? null : (this.saved ?? null);
  }

  async history(): Promise<Mission[]> {
    this.check();
    return this.saved ? [...this.earlier, this.saved.mission] : this.earlier;
  }

  async change(
    _: number,
    apply: (saved: SavedSession, history: Mission[]) => Change | null,
  ): Promise<SavedSession> {
    this.check();
    const saved = this.saved!;
    const change = apply(saved, [...this.earlier, saved.mission]);
    if (change) {
      const { mission, newSet } = change;
      const sets = newSet ? [...saved.sets, { ...newSet, id: saved.sets.length + 1 }] : saved.sets;
      this.saved = { ...saved, mission, sets };
    }
    return this.saved!;
  }

  private check(): void {
    if (this.failing) throw new Error('Save failed');
  }
}
