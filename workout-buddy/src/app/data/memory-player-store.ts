import { LocalDate, Preset } from './models';
import { buildPlan } from './plan';
import { Player, PlayerStore, SetupChoices } from './player-store';

/** Test stand-in for IndexedDB. Set `failing` to make saves reject. */
export class MemoryPlayerStore implements Pick<PlayerStore, keyof PlayerStore> {
  player?: Omit<Player, 'presets'>;
  presets: Preset[] = [];
  failing = false;

  async isSetUp(): Promise<boolean> {
    return this.player !== undefined;
  }

  async load(_: LocalDate): Promise<Player> {
    if (!this.player) throw new Error('Setup is not finished');
    return { ...this.player, presets: this.presets };
  }

  async setVibration(on: boolean): Promise<void> {
    if (this.failing) throw new Error('Save failed');
    this.player!.profile = { ...this.player!.profile, vibration: on };
  }

  async completeSetup(
    { buddyId, unit, presets, week }: SetupChoices,
    date: LocalDate,
  ): Promise<void> {
    if (this.failing) throw new Error('Save failed');
    if (this.player) return;
    const built = buildPlan(presets, week);
    this.presets = built.presets;
    this.player = {
      profile: { id: 'player', unit, equippedBuddyId: buddyId, trackingStart: date },
      exercises: built.exercises,
      plan: { effectiveFrom: date, week: built.week },
    };
  }
}

/** A player who trains Upper every day: Bench press 3 sets resting 3:00, Barbell row 2 at 1:00. */
export function setUpPlayer(): MemoryPlayerStore {
  const upper = {
    name: 'Upper',
    exercises: [
      { name: 'Bench press', sets: 3, restSeconds: 180 },
      { name: 'Barbell row', sets: 2, restSeconds: 60 },
    ],
  };
  const store = new MemoryPlayerStore();
  void store.completeSetup(
    { buddyId: 'buddy-1', unit: 'lb', presets: [upper], week: Array(7).fill(0) },
    '2000-01-01',
  );
  return store;
}
