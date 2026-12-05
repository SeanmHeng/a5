import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { MemoryPlayerStore } from '../data/memory-player-store';
import { PlayerStore } from '../data/player-store';
import { SetupPage } from './setup';

describe('SetupPage', () => {
  let fixture: ComponentFixture<SetupPage>;
  let page: HTMLElement;
  let store: MemoryPlayerStore;
  let visited: string[];

  beforeEach(async () => {
    store = new MemoryPlayerStore();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: PlayerStore, useValue: store }],
    });
    visited = [];
    vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockImplementation(async (url) => {
      visited.push(String(url));
      return true;
    });
    fixture = TestBed.createComponent(SetupPage);
    page = fixture.nativeElement;
    await settle();
  });

  async function settle() {
    await fixture.whenStable();
    fixture.detectChanges();
  }

  const buttonStarting = (text: string) =>
    [...page.querySelectorAll('button')].find((b) => b.textContent?.trim().startsWith(text))!;

  async function tap(text: string) {
    buttonStarting(text).click();
    await settle();
  }

  async function enter(selector: string, value: string, index = 0) {
    const input = page.querySelectorAll<HTMLInputElement>(selector)[index];
    input.value = value;
    input.dispatchEvent(new Event('input'));
    await settle();
  }

  async function pickSecond(radios: 'buddy' | 'unit') {
    page.querySelectorAll<HTMLInputElement>(`input[name="${radios}"]`)[1].click();
    await settle();
  }

  async function setRest(index: number, minutes: string, seconds: string) {
    await enter('input.minutes', minutes, index);
    await enter('input.seconds', seconds, index);
  }

  async function addExercise(index: number, name: string, sets: string) {
    await tap('Add exercise');
    await enter('input.name', name, index);
    await enter('input.sets', sets, index);
  }

  /** Adds a preset, leaving it open. */
  async function addPreset(name: string) {
    await tap('Add preset');
    await enter('#preset-name', name);
  }

  const selects = () => [...page.querySelectorAll('select')];

  /** Chooses an option by its text in a day's select. Monday is 0. */
  async function place(day: number, label: string) {
    const select = selects()[day];
    select.selectedIndex = [...select.options].findIndex((o) => o.textContent?.trim() === label);
    select.dispatchEvent(new Event('change'));
    await settle();
  }

  const chosen = () => selects().map((s) => s.selectedOptions[0].textContent?.trim());

  async function planUpper() {
    await pickSecond('buddy');
    await pickSecond('unit');
    await addPreset('Upper');
    await addExercise(0, 'Bench press', '3');
  }

  async function planMonday() {
    await planUpper();
    await place(0, 'Upper');
  }

  it('shows two buddies and seven rest days', () => {
    expect(page.querySelectorAll('.buddy svg').length).toBe(2);
    expect(chosen()).toEqual(Array(7).fill('Rest day'));
  });

  it('needs a buddy, a unit and a preset', async () => {
    await tap('Save and start');
    expect(page.textContent).toContain('Pick a buddy.');
    expect(page.textContent).toContain('Choose lb or kg.');
    expect(page.textContent).toContain('Add at least one workout preset.');
    expect(store.player).toBeUndefined();
  });

  it('needs a preset on at least one day', async () => {
    await planUpper();
    await tap('Save and start');
    expect(page.textContent).toContain('Put a preset on at least one day.');
    expect(store.player).toBeUndefined();
  });

  it('builds Upper once and places it on Monday and Thursday', async () => {
    await planUpper();
    await place(0, 'Upper');
    await place(3, 'Upper');
    await tap('Save and start');

    const week = store.player!.plan!.week;
    expect(store.presets.length).toBe(1);
    expect(week.map((day) => day?.presetId ?? null)).toEqual([1, null, null, 1, null, null, null]);
    expect(week[3]).toEqual(week[0]);
  });

  it('saves the choices with each exercise’s rest, then goes to Today', async () => {
    await planMonday();
    expect(page.querySelector<HTMLInputElement>('input.minutes')!.value).toBe('1');
    expect(page.querySelector<HTMLInputElement>('input.seconds')!.value).toBe('30');
    await setRest(0, '3', '0');
    await addExercise(1, 'Barbell row', '2');
    await setRest(1, '1', '');
    await tap('Save and start');

    expect(store.player!.profile).toMatchObject({ equippedBuddyId: 'buddy-2', unit: 'kg' });
    expect(store.player!.plan!.week[0]).toEqual({
      presetId: 1,
      name: 'Upper',
      exercises: [
        { exerciseId: 1, sets: 3, restSeconds: 180 },
        { exerciseId: 2, sets: 2, restSeconds: 60 },
      ],
    });
    expect(store.player!.plan!.week.slice(1)).toEqual(Array(6).fill(null));
    expect(visited).toEqual(['/today']);
  });

  it.each([
    ['0', '14'],
    ['10', '1'],
    ['1', '60'],
    ['', ''],
    ['1.5', '0'],
  ])('rejects a rest of "%s" minutes "%s" seconds', async (minutes, seconds) => {
    await planMonday();
    await setRest(0, minutes, seconds);
    await tap('Save and start');
    expect(page.textContent).toContain('Rest must be 0:15 to 10:00');
    expect(store.player).toBeUndefined();
  });

  it.each([
    ['0', '15'],
    ['10', '0'],
  ])('accepts the rest limit "%s":"%s"', async (minutes, seconds) => {
    await planMonday();
    await setRest(0, minutes, seconds);
    await tap('Save and start');
    expect(store.player).toBeDefined();
  });

  it.each(['', '0', '2.5'])('rejects a set target of "%s"', async (sets) => {
    await planMonday();
    await enter('input.sets', sets);
    await tap('Save and start');
    expect(store.player).toBeUndefined();
  });

  it('rejects an exercise listed twice in one preset', async () => {
    await planMonday();
    await addExercise(1, ' bench PRESS', '2');
    await tap('Save and start');
    expect(page.textContent).toContain('Already listed above.');
    expect(store.player).toBeUndefined();

    await tap('Remove exercise 2');
    await tap('Save and start');
    expect(store.player).toBeDefined();
  });

  it('refuses a second preset with the same name', async () => {
    await planMonday();
    await addPreset(' upper ');
    await addExercise(0, 'Squat', '3');
    await tap('Save and start');
    expect(page.textContent).toContain('Another preset already has this name.');
    expect(store.player).toBeUndefined();

    await enter('#preset-name', 'Legs');
    await tap('Save and start');
    expect(store.presets.map((p) => p.name)).toEqual(['Upper', 'Legs']);
  });

  it('replaces a day’s preset, and Clear makes it a rest day', async () => {
    await planMonday();
    await addPreset('Lower');
    await addExercise(0, 'Squat', '3');
    await place(0, 'Lower');
    expect(chosen()[0]).toBe('Lower');

    page.querySelector<HTMLButtonElement>('[aria-label="Clear Monday"]')!.click();
    await settle();
    expect(chosen()[0]).toBe('Rest day');
  });

  it('shows a renamed preset on its days, and clears them when it is removed', async () => {
    await planMonday();
    await enter('#preset-name', 'Push');
    expect(chosen()[0]).toBe('Push');
    expect(page.querySelector('.tag')?.textContent).toContain('Push');

    await tap('Remove preset');
    expect(chosen()[0]).toBe('Rest day');
    expect(page.querySelector('.tag')).toBeNull();
  });

  it('offers names already entered, and shares the exercise between presets', async () => {
    await planMonday();
    await addPreset('Push');
    await addExercise(0, '', '4');
    page.querySelector('input.name')!.dispatchEvent(new Event('focus'));
    await settle();
    expect(
      [...page.querySelectorAll('datalist option')].map((o) => o.getAttribute('value')),
    ).toEqual(['Bench press']);

    await enter('input.name', 'bench press');
    await tap('Save and start');
    expect(store.player!.exercises.length).toBe(1);
    expect(store.presets.length).toBe(2);
  });

  it('opens the preset that needs fixing', async () => {
    await planMonday();
    await addPreset('Legs');
    await tap('Legs');
    await tap('Save and start');
    expect(buttonStarting('Legs').getAttribute('aria-expanded')).toBe('true');
    expect(page.textContent).toContain('Add an exercise, or remove this preset.');

    await tap('Remove preset');
    await tap('Save and start');
    expect(store.player).toBeDefined();
  });

  it('keeps the entries and offers Retry when saving fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await planMonday();
    store.failing = true;
    await tap('Save and start');
    expect(page.querySelector<HTMLInputElement>('#preset-name')!.value).toBe('Upper');
    expect(visited).toEqual([]);

    store.failing = false;
    await tap('Retry');
    expect(store.player).toBeDefined();
  });
});
