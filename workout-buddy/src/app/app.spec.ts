import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { App } from './app';
import { routes } from './app.routes';
import { MemoryPlayerStore, setUpPlayer } from './data/memory-player-store';
import { PlayerStore } from './data/player-store';
import { MemoryMissionStore } from './mission/memory-mission-store';
import { MissionStore } from './mission/mission-store';

describe('App', () => {
  function configure(players: MemoryPlayerStore) {
    TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideRouter(routes),
        { provide: PlayerStore, useValue: players },
        { provide: MissionStore, useValue: new MemoryMissionStore() },
      ],
    });
  }

  it('reaches every page from the nav', async () => {
    configure(setUpPlayer());
    const fixture = TestBed.createComponent(App);
    await TestBed.inject(Router).navigateByUrl('/');
    await fixture.whenStable();
    const page = fixture.nativeElement as HTMLElement;
    const links = Array.from(page.querySelectorAll<HTMLAnchorElement>('nav a'));

    const visited: string[] = [];
    for (const link of links) {
      link.click();
      await fixture.whenStable();
      expect(page.querySelector('main h1')?.textContent).toBe(link.textContent?.trim());
      expect(link.getAttribute('aria-current')).toBe('page');
      visited.push(TestBed.inject(Router).url);
    }

    expect(visited.sort()).toEqual([
      '/mission',
      '/planner',
      '/profile',
      '/record',
      '/stats',
      '/today',
    ]);
  });

  it('sends the root, unknown paths and Setup to Today for a returning user', async () => {
    configure(setUpPlayer());
    const router = TestBed.inject(Router);

    await router.navigateByUrl('/');
    expect(router.url).toBe('/today');

    await router.navigateByUrl('/nope');
    expect(router.url).toBe('/today');

    await router.navigateByUrl('/setup');
    expect(router.url).toBe('/today');
  });

  it('keeps a new user on Setup, without the nav', async () => {
    configure(new MemoryPlayerStore());
    const fixture = TestBed.createComponent(App);
    const router = TestBed.inject(Router);
    for (const path of ['/', '/today', '/mission', '/profile']) {
      await router.navigateByUrl(path);
      expect(router.url).toBe('/setup');
    }
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('nav')).toBeNull();
  });
});
