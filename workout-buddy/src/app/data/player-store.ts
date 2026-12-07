import { Injectable } from '@angular/core';
import { db } from './db';
import {
  BuddyId,
  Exercise,
  LocalDate,
  PlanVersion,
  Preset,
  Profile,
  Purchase,
  Unit,
} from './models';
import { purchaseOf, ShopItem } from './shop';
import { totals } from './stats';
import { buildPlan, DraftWeek, DraftWorkout, nextWeekStart } from './plan';

export interface SetupChoices {
  buddyId: BuddyId;
  unit: Unit;
  presets: DraftWorkout[];
  week: DraftWeek;
}

export interface PlanChoices {
  /** Every preset to keep. One without an `id` is new; a stored one left out is deleted. */
  presets: (DraftWorkout & { id?: number })[];
  week: DraftWeek;
}

export interface Player {
  profile: Profile;
  /** Buddies that can be equipped. */
  owned: BuddyId[];
  exercises: Exercise[];
  presets: Preset[];
  /** The weekly split in force on the requested date. */
  plan?: PlanVersion;
  /** A saved split that takes over after the requested date. */
  laterPlan?: PlanVersion;
}

/** The player's profile, exercises, presets and weekly split in IndexedDB. */
@Injectable({ providedIn: 'root' })
export class PlayerStore {
  async isSetUp(): Promise<boolean> {
    return (await db.profile.get('player')) !== undefined;
  }

  load(date: LocalDate): Promise<Player> {
    return db.transaction(
      'r',
      db.profile,
      db.buddies,
      db.exercises,
      db.presets,
      db.plans,
      async () => {
        const profile = await db.profile.get('player');
        if (!profile) throw new Error('Setup is not finished');
        const owned = (await db.buddies.toArray()).map((b) => b.buddyId);
        const exercises = await db.exercises.toArray();
        const presets = await db.presets.toArray();
        const plan = await db.plans.where('effectiveFrom').belowOrEqual(date).last();
        const laterPlan = await db.plans.where('effectiveFrom').above(date).first();
        return { profile, owned, exercises, presets, plan, laterPlan };
      },
    );
  }

  purchases(): Promise<Purchase[]> {
    return db.purchases.toArray();
  }

  /**
   * Buys an item: the debit and, for a buddy, its ownership are saved together. Gold is worked out
   * from stored awards and purchases, and the item's key stops a second purchase.
   */
  buy(item: ShopItem, now: number): Promise<void> {
    return db.transaction('rw', db.missions, db.purchases, db.buddies, async () => {
      const purchases = await db.purchases.toArray();
      const { gold } = totals(await db.missions.toArray(), purchases);
      const owned = purchases.some((p) => p.itemId === item);
      await db.purchases.add(purchaseOf(item, gold, owned, now));
      if (item !== 'lantern') await db.buddies.add({ buddyId: item, claimedAt: now });
    });
  }

  /** Testing aid: 50 gold. Stored as a negative purchase, so gold stays derived from records. */
  async grantTestGold(now: number): Promise<void> {
    await db.purchases.add({ itemId: `test-gold-${now}`, cost: -50, purchasedAt: now });
  }

  /** Saves settings. A buddy that isn't owned can't be equipped. */
  update(
    changes: Partial<Pick<Profile, 'unit' | 'equippedBuddyId' | 'bodyWeight'>>,
  ): Promise<void> {
    return db.transaction('rw', db.profile, db.buddies, async () => {
      const buddy = changes.equippedBuddyId;
      if (buddy && !(await db.buddies.get(buddy))) throw new Error('That buddy is locked');
      await db.profile.update('player', changes);
    });
  }

  async setVibration(on: boolean): Promise<void> {
    await db.profile.update('player', { vibration: on });
  }

  /**
   * Saves the preset library, and the split from the Monday after `date`, in one transaction. This
   * week's split is left alone. Returns the presets in the order given.
   */
  savePlan({ presets, week }: PlanChoices, date: LocalDate): Promise<Preset[]> {
    return db.transaction('rw', db.exercises, db.presets, db.plans, async () => {
      const lastId = Math.max(0, ...(await db.presets.toArray()).map((p) => p.id));
      const built = buildPlan(presets, week, await db.exercises.toArray(), lastId);
      await db.exercises.bulkPut(built.exercises);
      // Rewritten whole: updating one at a time would trip the unique index when names trade places.
      await db.presets.clear();
      await db.presets.bulkAdd(built.presets);
      await db.plans.put({ effectiveFrom: nextWeekStart(date), week: built.week });
      return built.presets;
    });
  }

  /**
   * Saves first-launch setup in one transaction and begins tracking on `date`. Does nothing once a
   * profile exists, so it can't overwrite a player.
   */
  completeSetup(
    { buddyId, unit, presets, week }: SetupChoices,
    date: LocalDate,
    now: number,
  ): Promise<void> {
    const tables = [db.profile, db.exercises, db.presets, db.plans, db.buddies];
    return db.transaction('rw', tables, async () => {
      if (await this.isSetUp()) return;
      const built = buildPlan(presets, week);
      await db.exercises.bulkAdd(built.exercises);
      await db.presets.bulkAdd(built.presets);
      await db.plans.add({ effectiveFrom: date, week: built.week });
      await db.buddies.add({ buddyId, claimedAt: now });
      await db.profile.add({ id: 'player', unit, equippedBuddyId: buddyId, trackingStart: date });
    });
  }
}
