import { purchaseOf, ShopItem } from './shop';
import { LocalDate, Preset, Profile, Purchase } from './models';
import { buildPlan, nextWeekStart } from './plan';
import { PlanChoices, Player, PlayerStore, SetupChoices } from './player-store';

/** Test stand-in for IndexedDB. Set `failing` to make saves reject. */
export class MemoryPlayerStore implements Pick<PlayerStore, keyof PlayerStore> {
  player?: Omit<Player, 'presets'>;
  presets: Preset[] = [];
  purchasesMade: Purchase[] = [];
  failing = false;

  async isSetUp(): Promise<boolean> {
    return this.player !== undefined;
  }

  async load(date: LocalDate): Promise<Player> {
    if (!this.player) throw new Error('Setup is not finished');
    const { plan, laterPlan } = this.player;
    const arrived = laterPlan !== undefined && laterPlan.effectiveFrom <= date;
    return {
      ...this.player,
      presets: this.presets,
      plan: arrived ? laterPlan : plan,
      laterPlan: arrived ? undefined : laterPlan,
    };
  }

  async savePlan({ presets, week }: PlanChoices, date: LocalDate): Promise<Preset[]> {
    if (this.failing) throw new Error('Save failed');
    const player = this.player!;
    const lastId = Math.max(0, ...this.presets.map((p) => p.id));
    const built = buildPlan(presets, week, player.exercises, lastId);
    player.exercises = built.exercises;
    player.laterPlan = { effectiveFrom: nextWeekStart(date), week: built.week };
    return (this.presets = built.presets);
  }

  /** Gold on hand, since this stand-in has no missions to add up. */
  gold = 0;

  async buy(item: ShopItem, now: number): Promise<void> {
    if (this.failing) throw new Error('Save failed');
    const owned = this.purchasesMade.some((p) => p.itemId === item);
    const purchase = purchaseOf(item, this.gold, owned, now);
    this.purchasesMade.push(purchase);
    this.gold -= purchase.cost;
    if (item !== 'lantern') this.player!.owned.push(item);
  }

  async grantTestGold(now: number): Promise<void> {
    this.purchasesMade.push({ itemId: `test-gold-${now}`, cost: -50, purchasedAt: now });
    this.gold += 50;
  }

  async purchases(): Promise<Purchase[]> {
    return this.purchasesMade;
  }

  async update(
    changes: Partial<Pick<Profile, 'unit' | 'equippedBuddyId' | 'bodyWeight'>>,
  ): Promise<void> {
    if (this.failing) throw new Error('Save failed');
    const player = this.player!;
    if (changes.equippedBuddyId && !player.owned.includes(changes.equippedBuddyId)) {
      throw new Error('That buddy is locked');
    }
    player.profile = { ...player.profile, ...changes };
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
      owned: [buddyId],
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
