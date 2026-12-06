import { TestBed } from '@angular/core/testing';
import { setUpPlayer } from '../data/memory-player-store';
import { PlayerStore } from '../data/player-store';
import { MemoryMissionStore } from '../mission/memory-mission-store';
import { MissionSession } from '../mission/mission-session';
import { MissionStore } from '../mission/mission-store';
import { GameStatsPage } from './stats';

describe('GameStatsPage', () => {
  it('shows a locked buddy with its price, and equips mid-mission for the next mission only', async () => {
    const store = new MemoryMissionStore();
    const players = setUpPlayer();
    TestBed.configureTestingModule({
      providers: [
        { provide: MissionStore, useValue: store },
        { provide: PlayerStore, useValue: players },
      ],
    });
    await TestBed.inject(MissionSession).start();
    const fixture = TestBed.createComponent(GameStatsPage);
    const page: HTMLElement = fixture.nativeElement;
    const settle = async () => {
      await new Promise((resolve) => setTimeout(resolve));
      fixture.detectChanges();
    };
    await settle();
    expect(page.textContent).toContain('1 of 2');

    const [, second] = page.querySelectorAll<HTMLButtonElement>('.portraits button');
    second.click();
    await settle();
    expect(page.textContent).toContain('Locked. Unlocks for 30 gold.');

    // Own the second buddy, then equip it during the active mission.
    players.player!.owned.push('buddy-2');
    fixture.destroy();
    const again = TestBed.createComponent(GameStatsPage);
    await new Promise((resolve) => setTimeout(resolve));
    again.detectChanges();
    again.nativeElement.querySelectorAll('.portraits button')[1].click();
    again.detectChanges();
    [...again.nativeElement.querySelectorAll('app-buddy-card button')]
      .find((b: HTMLButtonElement) => b.textContent?.trim() === 'Equip')
      .click();
    await new Promise((resolve) => setTimeout(resolve));
    again.detectChanges();

    expect(players.player!.profile.equippedBuddyId).toBe('buddy-2');
    expect(store.saved!.mission.buddyId).toBe('buddy-1');
    expect(again.nativeElement.textContent).toContain('next mission');
  });
});
