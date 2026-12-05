import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MissionSession } from '../mission/mission-session';
import { MissionPage } from './mission';

describe('MissionPage', () => {
  let fixture: ComponentFixture<MissionPage>;
  let page: HTMLElement;

  beforeEach(() => {
    vi.useFakeTimers();
    fixture = TestBed.createComponent(MissionPage);
    page = fixture.nativeElement;
    fixture.detectChanges();
  });

  afterEach(() => vi.useRealTimers());

  const input = (id: string) => page.querySelector<HTMLInputElement>(`#${id}`)!;
  const button = () => page.querySelector('button')!;

  function press() {
    button().click();
    fixture.detectChanges();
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
  ])('keeps the set open for reps "%s" and weight "%s"', (reps, weight) => {
    press();
    enter(reps, weight);
    press();
    const session = TestBed.inject(MissionSession);
    expect(session.phase()).toBe('lifting');
    expect(session.sets()).toEqual([]);
    expect(page.querySelector('[aria-invalid="true"]')).not.toBeNull();
    expect(input('reps').value).toBe(reps);
  });

  it('accepts weight zero, counts down, then prefills the next set', () => {
    press();
    enter('8', '0');
    press();
    expect(page.querySelector('.phase')?.textContent).toBe('Resting');
    expect(page.querySelector('[role="timer"]')?.textContent).toBe('1:30');
    expect(input('reps').value).toBe('8');
    expect(input('weight').value).toBe('0');

    vi.advanceTimersByTime(30_000);
    fixture.detectChanges();
    expect(page.querySelector('[role="timer"]')?.textContent).toBe('1:00');

    vi.advanceTimersByTime(60_000);
    fixture.detectChanges();
    expect(page.querySelector('.phase')?.textContent).toBe('Ready');
    expect(button().textContent?.trim()).toBe('Start set');
  });
});
