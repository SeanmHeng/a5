import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { addDays, today, weekdayIndex } from '../data/dates';
import { MemoryPlayerStore, setUpPlayer } from '../data/memory-player-store';
import { PlayerStore } from '../data/player-store';
import { MemoryMissionStore } from '../mission/memory-mission-store';
import { MissionStore } from '../mission/mission-store';
import { TodayPage } from './today';

describe('TodayPage', () => {
  let fixture: ComponentFixture<TodayPage>;
  let page: HTMLElement;
  let store: MemoryMissionStore;
  let players: MemoryPlayerStore;
  let visited: string[];

  beforeEach(() => {
    store = new MemoryMissionStore();
    players = setUpPlayer();
  });

  async function open() {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: MissionStore, useValue: store },
        { provide: PlayerStore, useValue: players },
      ],
    });
    visited = [];
    vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockImplementation(async (url) => {
      visited.push(String(url));
      return true;
    });
    fixture = TestBed.createComponent(TodayPage);
    page = fixture.nativeElement;
    await settle();
  }

  async function settle() {
    await new Promise((resolve) => setTimeout(resolve));
    fixture.detectChanges();
  }

  const text = () => page.textContent!.replace(/\s+/g, ' ');
  const button = () => page.querySelector('button');

  async function tap() {
    button()!.click();
    await settle();
  }

  const planned = () => players.player!.plan!.week[weekdayIndex(today())]!;

  it('shows the buddy, workout, exercises, streak and multiplier', async () => {
    const day = { dueDate: '2000-01-01', scheduledDate: '2000-01-01', workout: planned() };
    store.earlier = [{ ...day, id: 9, status: 'completed' }];
    await open();
    expect(text()).toContain('Buddy 1');
    expect(text()).toContain('Upper');
    expect(text()).toContain('Bench press: 3 sets');
    expect(text()).toContain('Barbell row: 2 sets');
    expect(page.querySelector('.streak')?.textContent).toBe('1');
    expect(page.querySelector('.multiplier')?.textContent).toBe('1.1×');
    expect(store.saved).toBeUndefined();
  });

  it('starts the mission, then opens Mission, when Embark is tapped', async () => {
    await open();
    await tap();
    expect(store.saved!.mission.status).toBe('active');
    expect(visited).toEqual(['/mission']);
  });

  it('stays and offers Retry when starting fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await open();
    store.failing = true;
    await tap();
    expect(visited).toEqual([]);
    expect(button()!.textContent?.trim()).toBe('Retry');
    store.failing = false;
    await tap();
    expect(visited).toEqual(['/mission']);
  });

  it.each([
    ['active', 'Resume mission'],
    ['completed', 'View result'],
  ] as const)('links to a mission that is %s instead of offering Embark', async (status, link) => {
    const saved = await store.open(today(), { buddyId: 'buddy-1', planned: planned() });
    store.saved = { ...saved!, mission: { ...saved!.mission, status } };
    await open();
    expect(page.querySelector('a[href="/mission"]')?.textContent).toBe(link);
    expect(button()).toBeNull();
  });

  it('names the next workout and its date on a rest day', async () => {
    const week = [...players.player!.plan!.week];
    week[weekdayIndex(today())] = null;
    week[weekdayIndex(addDays(today(), 1))] = null;
    players.player!.plan = { effectiveFrom: '2000-01-01', week };
    await open();
    const next = new Date();
    next.setDate(next.getDate() + 2);
    const date = next.toLocaleDateString('en-US', {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
    });
    expect(text()).toContain('Rest day');
    expect(text()).toContain(`Next workout: Upper on ${date}.`);
    expect(button()).toBeNull();
  });
});
