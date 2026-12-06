import { ComponentFixture, TestBed } from '@angular/core/testing';
import { addDays, today } from '../data/dates';
import { MemoryPlayerStore, setUpPlayer } from '../data/memory-player-store';
import { PlayerStore } from '../data/player-store';
import { MemoryMissionStore } from '../mission/memory-mission-store';
import { MissionStore } from '../mission/mission-store';
import { PlannerPage } from './planner';

describe('PlannerPage', () => {
  let fixture: ComponentFixture<PlannerPage>;
  let page: HTMLElement;
  let players: MemoryPlayerStore;
  let missions: MemoryMissionStore;

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 9, 12)); // A Wednesday.
    players = setUpPlayer();
    missions = new MemoryMissionStore();
    TestBed.configureTestingModule({
      providers: [
        { provide: PlayerStore, useValue: players },
        { provide: MissionStore, useValue: missions },
      ],
    });
    fixture = TestBed.createComponent(PlannerPage);
    page = fixture.nativeElement;
    await settle();
  });

  afterEach(() => vi.useRealTimers());

  async function settle() {
    await new Promise((resolve) => setTimeout(resolve));
    fixture.detectChanges();
  }

  const text = () => page.textContent!.replace(/\s+/g, ' ');

  async function click(label: string) {
    [...page.querySelectorAll('button')]
      .find((b) => b.textContent!.trim().startsWith(label))!
      .click();
    await settle();
  }

  async function fill(selector: string, value: string) {
    const input = page.querySelector<HTMLInputElement>(selector)!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    await settle();
  }

  it('shows the effective date and saves an edit from next Monday only', async () => {
    expect(text()).toContain('start Monday, December 14.');
    const before = JSON.stringify((await players.load(today())).plan);
    await click('Upper');
    await fill('#preset-name', 'Upper A');
    await fill('input.sets', '5');
    await click('Save changes');
    expect(text()).toContain('Saved. Your new week starts Monday, December 14.');

    const next = await players.load('2026-12-14');
    expect(next.plan!.week.map((d) => [d!.name, d!.exercises[0].sets])).toEqual(
      Array(7).fill(['Upper A', 5]),
    );
    expect(next.presets.map((p) => p.id)).toEqual([1]);
    const thisWeek = await players.load(addDays('2026-12-14', -1));
    expect(JSON.stringify(thisWeek.plan)).toBe(before);
  });

  describe('this week', () => {
    const row = (name: string) =>
      [...page.querySelectorAll<HTMLLIElement>('.this-week li')].find((li) =>
        li.textContent!.trim().startsWith(name),
      )!;

    async function pick(name: string, label: string) {
      const select = row(name).querySelector('select')!;
      select.value = [...select.options].find((o) => o.text.startsWith(label))!.value;
      row(name).querySelector('button')!.click();
      await settle();
    }

    it('moves today’s workout to an open day and marks both days', async () => {
      const week = [...players.player!.plan!.week];
      week[5] = null; // Saturday is open.
      players.player!.plan = { effectiveFrom: '2000-01-01', week };
      fixture = TestBed.createComponent(PlannerPage);
      page = fixture.nativeElement;
      await settle();
      await pick('Wednesday', 'Saturday');
      expect(text()).toContain('Moved Upper to Saturday.');
      expect(row('Wednesday').textContent).toContain('Rest day');
      expect(row('Wednesday').textContent).toContain('Upper moved to Saturday');
      expect(row('Saturday').textContent).toContain('moved from Wednesday');
      expect(missions.saved?.mission ?? missions.earlier[0]).toMatchObject({
        scheduledDate: '2026-12-09',
        dueDate: '2026-12-12',
        status: 'pending',
      });
    });

    it('swaps two workouts, and past days can not move', async () => {
      expect(row('Monday').textContent).toContain("Can't move: This day has passed.");
      await pick('Wednesday', 'Thursday');
      expect(text()).toContain('Swapped Upper and Upper.');
      const due = [...missions.earlier, ...(missions.saved ? [missions.saved.mission] : [])]
        .map((m) => [m.scheduledDate, m.dueDate])
        .sort();
      expect(due).toEqual([
        ['2026-12-09', '2026-12-10'],
        ['2026-12-10', '2026-12-09'],
      ]);
    });
  });

  it('refuses to remove a preset in use and names its days', async () => {
    await click('Upper');
    await click('Remove preset');
    expect(text()).toContain("Can't remove Upper.");
    expect(text()).toContain('Sunday this week');
    expect(page.querySelector('#preset-name')).not.toBeNull();
  });

  it('removes a new preset that is on no day', async () => {
    await click('Add preset');
    await click('Remove preset');
    expect(page.querySelectorAll('.preset').length).toBe(1);
  });

  it('saves nothing when the week turned over while it was open', async () => {
    vi.setSystemTime(new Date(2026, 11, 14, 0, 1));
    await click('Save changes');
    expect(players.player!.laterPlan).toBeUndefined();
    expect(text()).toContain('Changes now start Monday, December 21.');
  });
});
