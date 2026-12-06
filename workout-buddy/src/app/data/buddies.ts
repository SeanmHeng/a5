import { BuddyId } from './models';

export interface Buddy {
  id: BuddyId;
  name: string;
}

/** Both buddies earn by the same rules. */
export const BUDDIES: readonly Buddy[] = [
  { id: 'buddy-1', name: 'Buddy 1' },
  { id: 'buddy-2', name: 'Buddy 2' },
];

/** Gold to unlock Buddy 2. */
export const SECOND_BUDDY_COST = 30;

export function buddyName(id: BuddyId): string {
  return BUDDIES.find((b) => b.id === id)!.name;
}
