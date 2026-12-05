import { Mission } from '../data/models';
import { activate, Change, SavedSession } from './mission-machine';
import { MissionStore } from './mission-store';

/** Test stand-in for IndexedDB. Set `failing` to make saves reject. */
export class MemoryMissionStore implements Pick<MissionStore, 'open' | 'change'> {
  saved?: SavedSession;
  /** Other stored missions. */
  history: Mission[] = [];
  failing = false;

  async open(fresh: Omit<Mission, 'id'>): Promise<SavedSession> {
    this.check();
    this.saved ??= { mission: { ...fresh, id: 1 }, sets: [], earlierSets: [] };
    this.saved = { ...this.saved, mission: activate(this.saved.mission, fresh) };
    return this.saved;
  }

  async change(
    _: number,
    apply: (saved: SavedSession, history: Mission[]) => Change | null,
  ): Promise<SavedSession> {
    this.check();
    const saved = this.saved!;
    const change = apply(saved, [...this.history, saved.mission]);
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
