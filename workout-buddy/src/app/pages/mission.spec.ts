import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { By } from '@angular/platform-browser';
import { BuddySprite } from '../buddy-sprite/buddy-sprite';
import { MemoryPlayerStore, setUpPlayer } from '../data/memory-player-store';
import { Purchase } from '../data/models';
import { PlayerStore } from '../data/player-store';
import { MemoryMissionStore } from '../mission/memory-mission-store';
import { MissionSession } from '../mission/mission-session';
import { MissionStore } from '../mission/mission-store';
import { MissionPage, TAP_GUARD_MS } from './mission';

describe('MissionPage', () => {
  let fixture: ComponentFixture<MissionPage>;
  let page: HTMLElement;
  let store: MemoryMissionStore;

  beforeEach(async () => {
    vi.useFakeTimers();
    store = new MemoryMissionStore();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: MissionStore, useValue: store },
        { provide: PlayerStore, useValue: setUpPlayer() },
      ],
    });
    // Embarked on from Today.
    await TestBed.inject(MissionSession).start();
    fixture = TestBed.createComponent(MissionPage);
    page = fixture.nativeElement;
    await wait(0);
  });

  afterEach(() => vi.useRealTimers());

  const input = (id: string) => page.querySelector<HTMLInputElement>(`#${id}`)!;
  const button = () => page.querySelector('button')!;

  async function wait(ms: number) {
    await vi.advanceTimersByTimeAsync(ms);
    fixture.detectChanges();
  }

  /** Taps the button, then waits until it can be tapped again. */
  async function press() {
    button().click();
    await wait(TAP_GUARD_MS);
  }

  function enter(reps: string, weight: string) {
    for (const [id, value] of [
      ['reps', reps],
      ['weight', weight],
    ]) {
      input(id).value = value;
      input(id).dispatchEvent(new Event('input'));
    }
  }

  it('shows blank fields for a first set', () => {
    expect(input('reps').value).toBe('');
    expect(input('weight').value).toBe('');
    expect(button().textContent?.trim()).toBe('Start set');
  });

  it.each([
    ['', ''],
    ['0', '75'],
    ['2.5', '75'],
    ['8', '-1'],
    ['8', ''],
  ])('keeps the set open for reps "%s" and weight "%s"', async (reps, weight) => {
    await press();
    enter(reps, weight);
    await press();
    expect(store.saved!.mission.phase).toBe('lifting');
    expect(store.saved!.sets).toEqual([]);
    expect(page.querySelector('[aria-invalid="true"]')).not.toBeNull();
    expect(input('reps').value).toBe(reps);
  });

  it('accepts weight zero, counts down, then prefills the next set', async () => {
    await press();
    enter('8', '0');
    await press();
    expect(page.querySelector('.phase')?.textContent).toBe('Resting');
    expect(page.querySelector('[role="timer"]')?.textContent).toBe('3:00');
    expect(input('reps').value).toBe('8');
    expect(input('weight').value).toBe('0');

    await wait(120_000);
    expect(page.querySelector('[role="timer"]')?.textContent).toBe('1:00');

    await wait(60_000);
    expect(page.querySelector('.phase')?.textContent).toBe('Ready');
    expect(button().textContent?.trim()).toBe('Start set');
  });

  it('announces the start, a logged set, the end of rest and the reward', async () => {
    const said = () => page.querySelector('[aria-live="polite"]')?.textContent?.trim();
    await wait(100);
    expect(said()).toBe('Mission started');
    await press();
    enter('8', '75');
    await press();
    expect(said()).toBe('Set logged, rest 180 seconds');
    await wait(180_000);
    expect(said()).toBe('Rest over, ready for next set');
    await tap('Finish early');
    await tap('Finish mission');
    await wait(100);
    expect(said()).toBe('Mission complete. Buddy 1 earned 55 XP and 2 gold.');
  });

  it('logs one set and keeps resting after a double tap', async () => {
    await press();
    enter('8', '75');
    button().click();
    await wait(100);
    expect(button().getAttribute('aria-disabled')).toBe('true');
    await press();
    expect(store.saved!.sets.length).toBe(1);
    expect(store.saved!.mission.phase).toBe('resting');
    expect(button().getAttribute('aria-disabled')).toBe('false');
  });

  const buttonNamed = (name: string) =>
    [...page.querySelectorAll('button')].find((b) => b.textContent?.trim() === name)!;

  async function tap(name: string) {
    buttonNamed(name).click();
    await wait(TAP_GUARD_MS);
  }

  async function logOneSet() {
    await press();
    enter('8', '75');
    await press();
  }

  it('poses the buddy for the state, with the owned lantern only during rest', async () => {
    const players = TestBed.inject(PlayerStore) as unknown as MemoryPlayerStore;
    players.purchasesMade.push({ itemId: 'lantern' } as Purchase);
    fixture = TestBed.createComponent(MissionPage);
    page = fixture.nativeElement;
    await wait(0);
    const pose = () =>
      fixture.debugElement.query(By.directive(BuddySprite)).componentInstance.pose();
    const lantern = () => page.querySelector('.lantern');

    expect([pose(), lantern()]).toEqual(['idle', null]);
    await press();
    expect([pose(), lantern()]).toEqual(['lift', null]);
    enter('8', '75');
    await press();
    expect(pose()).toBe('seated');
    expect(lantern()).not.toBeNull();
    await tap('Finish early');
    await tap('Finish mission');
    expect(pose()).toBe('celebrate');
  });

  it('confirms Finish early with the set counts, then shows the result', async () => {
    expect(buttonNamed('Finish early')).toBeUndefined();
    await logOneSet();
    await tap('Finish early');
    expect(page.textContent).toContain("You've logged 1 of 5 planned");
    expect(page.textContent).toContain('Finishing now pays 2 gold');
    expect(store.saved!.mission.status).toBe('active');

    await tap('Finish mission');
    expect(page.querySelector('.stamp')?.textContent).toBe('Mission complete');
    expect(page.querySelector('.result')?.textContent).toContain('Buddy 1 earned 55 XP at 1.1×.');
    expect([...page.querySelectorAll('.gold dd')].map((d) => d.textContent)).toEqual([
      '20%',
      '2',
      '0',
      '2',
    ]);
    expect(page.querySelector('.result a')?.getAttribute('href')).toBe('/record');
  });

  it('can back out of Finish early', async () => {
    await logOneSet();
    await tap('Finish early');
    await tap('Keep training');
    expect(buttonNamed('Finish mission')).toBeUndefined();
    expect(store.saved!.mission.status).toBe('active');
  });

  it('offers Finish mission straight after the final set', async () => {
    for (let i = 0; i < 5; i++) {
      await logOneSet();
    }
    await tap('Finish mission');
    expect(page.querySelector('.result')?.textContent).toContain('5 of 5 planned sets logged.');
  });

  it('offers Retry on Finish when completing fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await logOneSet();
    await tap('Finish early');
    store.failing = true;
    await tap('Finish mission');
    expect(page.querySelector('[role="alert"]')).not.toBeNull();
    expect(button().textContent?.trim()).toBe('Start next set');

    store.failing = false;
    await tap('Retry');
    expect(store.saved!.mission.status).toBe('completed');
  });

  it('ends a session with no sets and returns to Today', async () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    await tap('End session');
    expect(store.saved!.mission.status).toBe('pending');
    expect(store.saved!.mission.award).toBeUndefined();
    expect(navigate).toHaveBeenCalledWith('/today');
  });

  const exercise = (name: string) =>
    [...page.querySelectorAll<HTMLButtonElement>('.exercises button')].find((b) =>
      b.textContent?.includes(name),
    )!;

  /** Opens the exercise list with Select if it is closed, then picks one. */
  async function choose(name: string) {
    if (!page.querySelector('.exercises')) {
      buttonNamed('Exercises').click();
      await wait(0);
    }
    exercise(name).click();
    await wait(TAP_GUARD_MS);
  }

  it('warns before leaving a partly done exercise', async () => {
    await logOneSet();
    await choose('Barbell row');
    expect(page.textContent).toContain('sets for Bench press (1');
    await tap('Stay');
    expect(store.saved!.mission.exerciseIndex).toBe(0);

    await choose('Barbell row');
    await tap('Switch');
    expect(store.saved!.mission.exerciseIndex).toBe(1);
    expect(store.saved!.sets.length).toBe(1);
    expect(input('reps').value).toBe('');

    await choose('Bench press');
    expect(buttonNamed('Switch')).toBeUndefined();
    expect(page.textContent).toContain('Set 2 of 3');
    expect(input('reps').value).toBe('8');
  });

  it('counts each exercise down from its own rest time', async () => {
    await logOneSet();
    expect(page.querySelector('[role="timer"]')?.textContent).toBe('3:00');
    await choose('Barbell row');
    await tap('Switch');
    await logOneSet();
    expect(page.querySelector('[role="timer"]')?.textContent).toBe('1:00');
  });

  it('switches from an untouched exercise without a warning', async () => {
    await choose('Barbell row');
    expect(buttonNamed('Switch')).toBeUndefined();
    expect(store.saved!.mission.exerciseIndex).toBe(1);
  });

  it('prefills a 100 lb set as 45.4 kg after the switch and leaves the record alone', async () => {
    const session = TestBed.inject(MissionSession);
    await session.startSet();
    await session.logSet(8, 100);
    await session.setUnit('kg');
    fixture = TestBed.createComponent(MissionPage);
    page = fixture.nativeElement;
    await wait(0);
    expect(input('weight').value).toBe('45.4');
    expect(store.saved!.sets[0]).toMatchObject({ weight: 100, unit: 'lb' });
  });

  it('keeps the entry and offers Retry when a save fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await press();
    enter('8', '75');
    store.failing = true;
    await press();
    expect(page.querySelector('[role="alert"]')).not.toBeNull();
    expect(button().textContent?.trim()).toBe('Retry');
    expect([input('reps').value, input('weight').value]).toEqual(['8', '75']);

    store.failing = false;
    await press();
    expect(store.saved!.sets.length).toBe(1);
    expect(page.querySelector('[role="alert"]')).toBeNull();
  });

  it('adjusts the rest and its countdown', async () => {
    await logOneSet();
    expect(page.textContent).toContain('Rest 3:00');
    const more = () =>
      page.querySelector<HTMLButtonElement>('[aria-label="Rest 15 seconds more"]')!;
    more().click();
    await wait(0);
    more().click();
    await wait(0);
    expect(page.textContent).toContain('Rest 3:30');
    expect(page.querySelector('[role="timer"]')?.textContent).toMatch(/3:(30|29)/);
  });

  it('saves activity entries as typed and requires a duration to finish', async () => {
    const session = TestBed.inject(MissionSession);
    await session.abandon();
    await session.startActivity('Running');
    fixture.destroy();
    fixture = TestBed.createComponent(MissionPage);
    page = fixture.nativeElement;
    await wait(0);

    await tap('Finish mission');
    expect(page.textContent).toContain('Enter a whole number of minutes');
    expect(buttonNamed('End session')).toBeDefined();

    for (const [id, value] of [
      ['minutes', '25'],
      ['distance', '3.5'],
    ]) {
      input(id).value = value;
      input(id).dispatchEvent(new Event('input', { bubbles: true }));
      await wait(0);
    }
    expect(store.saved!.mission.activity).toMatchObject({ minutes: 25, distance: 3.5 });
    // Start stays on the console, greyed out, once there is a duration to save.
    expect(buttonNamed('End session').getAttribute('aria-disabled')).toBe('true');

    await tap('Finish mission');
    const result = page.querySelector('.result')!.textContent!.replace(/\s+/g, ' ');
    expect(result).toContain('Buddy 1 earned 25 XP.');
    expect(result).toContain('Duration: 25 min. Distance: 3.5 mi.');
  });

  it('does not claim there is no mission while it is still loading', () => {
    fixture.destroy();
    fixture = TestBed.createComponent(MissionPage);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Loading your mission');
  });
});
