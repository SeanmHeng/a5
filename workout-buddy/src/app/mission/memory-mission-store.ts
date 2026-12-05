import { Mission } from '../data/models';
import { Change, SavedSession } from './mission-machine';
import { MissionStore } from './mission-store';

/** Test stand-in for IndexedDB. Set `failing` to make saves reject. */
export class MemoryMissionStore implements Pick<MissionStore, 'openActive' | 'change'> {
  saved?: SavedSession;
  failing = false;

  async openActive(fresh: Omit<Mission, 'id'>): Promise<SavedSession> {
    this.check();
    this.saved ??= { mission: { ...fresh, id: 1 }, sets: [] };
    return this.saved;
  }

  async change(_: number, apply: (saved: SavedSession) => Change | null): Promise<SavedSession> {
    this.check();
    const saved = this.saved!;
    const change = apply(saved);
    if (change) {
      const { mission, newSet } = change;
      const sets = newSet ? [...saved.sets, { ...newSet, id: saved.sets.length + 1 }] : saved.sets;
      this.saved = { mission, sets };
    }
    return this.saved!;
  }

  private check(): void {
    if (this.failing) throw new Error('Save failed');
  }
}
