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
  const button = () => page.querySelector<HTMLButtonElement>('button.scheduled');
  const named = (label: string) =>
    page.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!;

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

  async function scheduledAs(status: 'active' | 'completed') {
    const saved = await store.start(today(), 'buddy-1', planned());
    store.saved = { ...saved!, mission: { ...saved!.mission, status } };
    await open();
    expect(button()).toBeNull();
  }

  it('links to an active mission and offers no other start', async () => {
    await scheduledAs('active');
    expect(page.querySelector('a[href="/mission"]')?.textContent).toBe('Resume mission');
    expect(page.querySelector('.add button')).toBeNull();
    expect(page.querySelector('.swap')).toBeNull();
  });

  it('lists a completed mission with a link to its result', async () => {
    await scheduledAs('completed');
    expect(text()).toContain('Mission complete');
    expect(page.querySelector('.done a')?.getAttribute('href')).toBe('/mission/1');
    expect(page.querySelector('.swap')).toBeNull();
    expect(page.querySelector('.add button')).not.toBeNull();
  });

  it('shows the new day instead of starting it when left open past midnight', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 4, 23, 59));
    await open();
    vi.setSystemTime(new Date(2026, 11, 5, 0, 1));
    await tap();
    expect(store.saved).toBeUndefined();
    expect(visited).toEqual([]);
    expect(text()).toContain("It's a new day.");
    await tap();
    expect(store.saved!.mission.scheduledDate).toBe('2026-12-05');
    vi.useRealTimers();
  });

  it('starts an extra activity from Add mission', async () => {
    await open();
    named('Embark on mission: Swimming').click();
    await settle();
    expect(store.saved!.mission).toMatchObject({ status: 'active', workout: { name: 'Swimming' } });
    expect(store.saved!.mission.scheduledDate).toBeUndefined();
    expect(visited).toEqual(['/mission']);
  });

  it('asks for a name before starting another activity', async () => {
    await open();
    named('Embark on mission: other activity').click();
    await settle();
    expect(text()).toContain('Name your activity.');
    expect(store.saved).toBeUndefined();
    const input = page.querySelector<HTMLInputElement>('#other')!;
    input.value = '  Climbing ';
    input.dispatchEvent(new Event('input'));
    named('Embark on mission: other activity').click();
    await settle();
    expect(store.saved!.mission.workout.name).toBe('Climbing');
  });

  it("shows a rest day when today's workout was moved to tomorrow", async () => {
    store.earlier = [
      {
        id: 4,
        scheduledDate: today(),
        dueDate: addDays(today(), 1),
        workout: planned(),
        status: 'pending',
      },
    ];
    await open();
    expect(text()).toContain('Rest day');
    expect(button()).toBeNull();
    expect(text()).toContain('Next workout: Upper');
  });

  it('swaps in another preset for today', async () => {
    players.presets.push({
      id: 2,
      name: 'Lower',
      nameKey: 'lower',
      exercises: [{ exerciseId: 2, sets: 4, restSeconds: 120 }],
    });
    await open();
    page.querySelector<HTMLButtonElement>('.swap button')!.click();
    await settle();
    expect(page.querySelector('h2')?.textContent).toBe('Lower');
    expect(text()).toContain('Barbell row: 4 sets');
    await tap();
    expect(store.saved!.mission.workout.name).toBe('Lower');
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
    expect(page.querySelector('.swap')).toBeNull();
    expect(named('Embark on mission: Upper')).not.toBeNull();
  });
});
