import { SECOND_BUDDY_COST } from './buddies';
import { Purchase } from './models';

export type ShopItem = 'lantern' | 'buddy-2';

export const SHOP: readonly { id: ShopItem; name: string; cost: number }[] = [
  { id: 'lantern', name: 'Lantern', cost: 10 },
  { id: 'buddy-2', name: 'Buddy 2', cost: SECOND_BUDDY_COST },
];

/** A refused purchase. The message says why, for the lifter. */
export class ShopError extends Error {}

/** The purchase to save, or a `ShopError` when the item is owned or `gold` falls short. */
export function purchaseOf(item: ShopItem, gold: number, owned: boolean, now: number): Purchase {
  const { cost, name } = SHOP.find((s) => s.id === item)!;
  if (owned) throw new ShopError(`You already own ${name}.`);
  if (gold < cost) throw new ShopError(`${name} costs ${cost} gold and you have ${gold}.`);
  return { itemId: item, cost, purchasedAt: now };
}
