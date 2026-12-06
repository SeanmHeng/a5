import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { setUpPlayer } from '../data/memory-player-store';
import { Mission, SetRecord } from '../data/models';
import { PlayerStore } from '../data/player-store';
import { MemoryMissionStore } from '../mission/memory-mission-store';
import { MissionStore } from '../mission/mission-store';
import { StrengthRecordPage } from './record';

const set = (id: number, missionId: number, weight: number, reps: number): SetRecord => ({
  id,
  missionId,
  exerciseId: 1,
  weight,
  reps,
  unit: 'lb',
  loggedAt: id,
});

async function show(sets: SetRecord[]): Promise<string> {
  const store = new MemoryMissionStore();
  const mission: Mission = {
    id: 2,
    scheduledDate: '2026-12-02',
    dueDate: '2026-12-02',
    workout: { name: 'Upper', exercises: [] },
    status: 'completed',
  };
  store.saved = { mission, sets: [], earlierSets: sets };
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: MissionStore, useValue: store },
      { provide: PlayerStore, useValue: setUpPlayer() },
    ],
  });
  const fixture = TestBed.createComponent(StrengthRecordPage);
  await new Promise((resolve) => setTimeout(resolve));
  fixture.detectChanges();
  return fixture.nativeElement.textContent.replace(/\s+/g, ' ');
}

describe('StrengthRecordPage', () => {
  it('shows 75 × 6 then 80 × 6 as a 96.0 lb PR, +6.0 since baseline', async () => {
    const text = await show([set(1, 1, 75, 6), set(2, 2, 80, 6)]);
    expect(text).toContain('Bench press');
    expect(text).toContain('PR');
    expect(text).toContain('96.0 lb');
    expect(text).toContain('+6.0 lb');
  });

  it('stamps a first session as Baseline and labels unscored sets', async () => {
    const text = await show([set(1, 1, 75, 6), set(2, 1, 0, 8)]);
    expect(text).toContain('Baseline');
    expect(text).toContain('90.0 lb');
    expect(text).toContain('Logged only: 1 set');
  });

  it('explains how to start when nothing is logged', async () => {
    expect(await show([])).toContain('Nothing logged yet');
  });
});
