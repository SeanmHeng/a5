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

  it('buys with a debit and ownership together, explains a shortfall, and refuses a repeat', async () => {
    const players = setUpPlayer();
    players.gold = 35;
    const store = new MemoryMissionStore();
    store.saved = {
      mission: {
        id: 1,
        scheduledDate: '2026-12-01',
        dueDate: '2026-12-01',
        workout: { name: 'Upper', exercises: [] },
        status: 'completed',
        award: { xp: 50, gold: 35 },
      },
      sets: [],
      earlierSets: [],
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: MissionStore, useValue: store },
        { provide: PlayerStore, useValue: players },
      ],
    });
    const fixture = TestBed.createComponent(GameStatsPage);
    const page: HTMLElement = fixture.nativeElement;
    const settle = async () => {
      await new Promise((resolve) => setTimeout(resolve));
      fixture.detectChanges();
    };
    const buy = async (name: string) => {
      [...page.querySelectorAll('button')]
        .find((b) => b.textContent?.trim() === `Buy ${name}`)!
        .click();
      await settle();
    };
    const status = () => page.querySelector('[role=status]')!.textContent;
    await settle();

    await buy('Buddy 2');
    expect(players.player!.owned).toContain('buddy-2');
    expect(status()).toContain('5 gold left');
    expect(page.textContent).toContain('2 of 2');

    await buy('Lantern');
    expect(status()).toContain('costs 10 gold and you have 5');
    expect(players.purchasesMade.map((p) => p.itemId)).toEqual(['buddy-2']);
    await expect(players.buy('buddy-2', 0)).rejects.toThrow('already own');
  });
});
