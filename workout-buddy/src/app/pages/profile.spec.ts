import { TestBed } from '@angular/core/testing';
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
    const box = page.querySelector('input')!;
    expect(box.checked).toBe(true);
    box.click();
    await settle();
    expect(players.player!.profile.vibration).toBe(false);
    expect(page.querySelector('[role="status"]')?.textContent).toContain('vibration is off');
  });
});
