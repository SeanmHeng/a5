import Dexie, { EntityTable } from 'dexie';
import {
  Exercise,
  Mission,
  OwnedBuddy,
  PlanVersion,
  Preset,
  Profile,
  Purchase,
  SetRecord,
} from './models';
import { presetsFromPlans } from './plan';

export class WorkoutDb extends Dexie {
  profile!: EntityTable<Profile, 'id'>;
  exercises!: EntityTable<Exercise, 'id'>;
  plans!: EntityTable<PlanVersion, 'effectiveFrom'>;
  presets!: EntityTable<Preset, 'id'>;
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

    // Presets arrived after plans, so plans saved without them get their presets made here.
    this.version(2)
      .stores({ presets: '++id, &nameKey' })
      .upgrade(async (tx) => {
        const { presets, plans } = presetsFromPlans(await tx.table('plans').toArray());
        await tx.table('presets').bulkAdd(presets);
        await tx.table('plans').bulkPut(plans);
      });
  }
}

export const db = new WorkoutDb();
