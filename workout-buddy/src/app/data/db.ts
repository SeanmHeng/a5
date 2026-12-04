import Dexie, { EntityTable } from 'dexie';
import { Exercise, Mission, OwnedBuddy, PlanVersion, Profile, Purchase, SetRecord } from './models';

export class WorkoutDb extends Dexie {
  profile!: EntityTable<Profile, 'id'>;
  exercises!: EntityTable<Exercise, 'id'>;
  plans!: EntityTable<PlanVersion, 'effectiveFrom'>;
  missions!: EntityTable<Mission, 'id'>;
  sets!: EntityTable<SetRecord, 'id'>;
  buddies!: EntityTable<OwnedBuddy, 'buddyId'>;
  purchases!: EntityTable<Purchase, 'itemId'>;

  constructor() {
    super('workout-buddy');

    // Only keys and indexes are listed. `&` is unique, `++` is auto-increment.
    this.version(1).stores({
      profile: 'id',
      exercises: '++id, &nameKey',
      plans: 'effectiveFrom',
      missions: '++id, &scheduledDate, dueDate, status',
      sets: '++id, missionId, exerciseId',
      buddies: 'buddyId',
      purchases: 'itemId',
    });
  }
}

export const db = new WorkoutDb();
