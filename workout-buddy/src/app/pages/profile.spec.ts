import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { setUpPlayer } from '../data/memory-player-store';
import { PlayerStore } from '../data/player-store';
import { MemoryMissionStore } from '../mission/memory-mission-store';
import { MissionStore } from '../mission/mission-store';
import { ProfilePage } from './profile';

describe('ProfilePage', () => {
  it('starts with vibration on, saves a change, and says so', async () => {
    const players = setUpPlayer();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: MissionStore, useValue: new MemoryMissionStore() },
        { provide: PlayerStore, useValue: players },
      ],
    });
    const fixture = TestBed.createComponent(ProfilePage);
    const page: HTMLElement = fixture.nativeElement;
    const settle = async () => {
      await new Promise((resolve) => setTimeout(resolve));
      fixture.detectChanges();
    };
    await settle();
    const box = page.querySelector<HTMLInputElement>('input[type=checkbox]')!;
    expect(box.checked).toBe(true);
    box.click();
    await settle();
    expect(players.player!.profile.vibration).toBe(false);
    expect(page.querySelector('[role="status"]')?.textContent).toContain('vibration is off');
  });

  it('switches units, equips an owned buddy, and saves body weight in the unit shown', async () => {
    const players = setUpPlayer();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: MissionStore, useValue: new MemoryMissionStore() },
        { provide: PlayerStore, useValue: players },
      ],
    });
    const fixture = TestBed.createComponent(ProfilePage);
    const page: HTMLElement = fixture.nativeElement;
    const settle = async () => {
      await new Promise((resolve) => setTimeout(resolve));
      fixture.detectChanges();
    };
    await settle();
    const text = () => page.querySelector('[role="status"]')?.textContent;

    const radios = page.querySelectorAll<HTMLInputElement>('input[name=unit]');
    radios[1].click();
    await settle();
    expect(players.player!.profile.unit).toBe('kg');
    expect(text()).toContain('kg');

    // Buddy 2 isn't owned: only a price and a link to Game Stats.
    expect(page.querySelectorAll('input[name=buddy]').length).toBe(1);
    expect(page.textContent).toContain('locked, 30 gold');

    const weight = page.querySelector<HTMLInputElement>('input[type=number]')!;
    weight.value = '80';
    weight.dispatchEvent(new Event('change'));
    await settle();
    expect(players.player!.profile.bodyWeight).toEqual({ value: 80, unit: 'kg' });

    radios[0].click();
    await settle();
    expect(page.querySelector<HTMLInputElement>('input[type=number]')!.value).toBe('176.4');
    expect(players.player!.profile.bodyWeight).toEqual({ value: 80, unit: 'kg' });

    weight.value = '';
    weight.dispatchEvent(new Event('change'));
    await settle();
    expect(players.player!.profile.bodyWeight).toBeUndefined();
  });
});
