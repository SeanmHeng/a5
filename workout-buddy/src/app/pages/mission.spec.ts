import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MemoryMissionStore } from '../mission/memory-mission-store';
import { MissionStore } from '../mission/mission-store';
import { MissionPage, TAP_GUARD_MS } from './mission';

describe('MissionPage', () => {
  let fixture: ComponentFixture<MissionPage>;
  let page: HTMLElement;
  let store: MemoryMissionStore;

  beforeEach(async () => {
    vi.useFakeTimers();
    store = new MemoryMissionStore();
    TestBed.configureTestingModule({ providers: [{ provide: MissionStore, useValue: store }] });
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
    expect(page.querySelector('[role="timer"]')?.textContent).toBe('1:30');
    expect(input('reps').value).toBe('8');
    expect(input('weight').value).toBe('0');

    await wait(30_000);
    expect(page.querySelector('[role="timer"]')?.textContent).toBe('1:00');

    await wait(60_000);
    expect(page.querySelector('.phase')?.textContent).toBe('Ready');
    expect(button().textContent?.trim()).toBe('Start set');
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
});
