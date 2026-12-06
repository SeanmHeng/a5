import { Activity, BuddyId, LocalDate, Mission, SetRecord, Workout } from '../data/models';
import { Placement } from '../data/schedule';
import {
  activate,
  Change,
  extraMission,
  missionToShow,
  pendingMission,
  rescheduled,
  SavedSession,
} from './mission-machine';
import { MissionStore } from './mission-store';

/** Test stand-in for IndexedDB. Set `failing` to make saves reject. */
export class MemoryMissionStore implements Pick<MissionStore, keyof MissionStore> {
  /** The mission opened last, with its sets. */
  saved?: SavedSession;
  /** Other stored missions. Their sets aren't kept. */
  earlier: Mission[] = [];
  failing = false;

  async show(date: LocalDate, id?: number): Promise<SavedSession | null> {
    this.check();
    const mission = missionToShow(this.all(), date, id);
    return mission ? this.open(mission) : null;
  }

  async start(
    date: LocalDate,
    buddyId: BuddyId,
    planned: Workout | null,
  ): Promise<SavedSession | null> {
    this.check();
    const active = this.active();
    if (active) return this.open(active);
    const dated = this.scheduledFor(date);
    if (dated) return this.open(activate(dated, buddyId));
    return planned ? this.add(activate(pendingMission(date, planned), buddyId)) : null;
  }

  async startExtra(
    date: LocalDate,
    buddyId: BuddyId,
    workout: Workout,
    activity?: Activity,
  ): Promise<SavedSession> {
    this.check();
    const active = this.active();
    return active ? this.open(active) : this.add(extraMission(date, workout, buddyId, activity));
  }

  async choose(date: LocalDate, workout: Workout): Promise<Mission> {
    this.check();
    const dated = this.scheduledFor(date);
    if (!dated) return this.add(pendingMission(date, workout)).mission;
    return dated.status === 'pending' ? this.open({ ...dated, workout }).mission : dated;
  }

  /** Does nothing: the player's plan lives in the other stand-in. `overdue` has its own tests. */
  async resolveOverdue(): Promise<void> {
    this.check();
  }

  async completedSets(): Promise<SetRecord[]> {
    this.check();
    const { saved } = this;
    return [
      ...(saved?.mission.status === 'completed' ? saved.sets : []),
      ...(saved?.earlierSets ?? []),
    ];
  }

  async history(): Promise<Mission[]> {
    this.check();
    return this.all();
  }

  async change(
    _: number,
    apply: (saved: SavedSession, history: Mission[]) => Change | null,
  ): Promise<SavedSession> {
    this.check();
    const saved = this.saved!;
    const change = apply(saved, this.all());
    if (!change) return saved;
    const { mission, newSet, discard } = change;
    if (discard) {
      this.saved = undefined;
      return { ...saved, mission };
    }
    const sets = newSet ? [...saved.sets, { ...newSet, id: saved.sets.length + 1 }] : saved.sets;
    return (this.saved = { ...saved, mission, sets });
  }

  async reschedule(placements: Placement[], today: LocalDate): Promise<void> {
    this.check();
    const changed = rescheduled(this.all(), placements, today);
    const ids = new Set(changed.map((m) => ('id' in m ? m.id : -1)));
    this.earlier = [...this.earlier.filter((m) => !ids.has(m.id))];
    let next = Math.max(0, ...this.all().map((m) => m.id));
    for (const m of changed) {
      const mission = { ...m, id: 'id' in m ? m.id : ++next } as Mission;
      if (this.saved?.mission.id === mission.id) this.saved = { ...this.saved, mission };
      else this.earlier.push(mission);
    }
  }

  private scheduledFor(date: LocalDate): Mission | undefined {
    return this.all().find((m) => m.scheduledDate !== undefined && m.dueDate === date);
  }

  private all(): Mission[] {
    return this.saved ? [...this.earlier, this.saved.mission] : this.earlier;
  }

  private active(): Mission | undefined {
    return this.all().find((m) => m.status === 'active');
  }

  private add(mission: Omit<Mission, 'id'>): SavedSession {
    const id = Math.max(0, ...this.all().map((m) => m.id)) + 1;
    return this.open({ ...mission, id });
  }

  private open(mission: Mission): SavedSession {
    if (this.saved?.mission.id === mission.id) return (this.saved = { ...this.saved, mission });
    this.earlier = this.all().filter((m) => m.id !== mission.id);
    return (this.saved = { mission, sets: [], earlierSets: [] });
  }

  private check(): void {
    if (this.failing) throw new Error('Save failed');
  }
}
