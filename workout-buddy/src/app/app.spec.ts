import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { App } from './app';
import { routes } from './app.routes';

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideRouter(routes)],
    }).compileComponents();
  });

  it('reaches every page from the nav', async () => {
    const fixture = TestBed.createComponent(App);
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
      '/setup',
      '/stats',
      '/today',
    ]);
  });

  it('sends the root and unknown paths to Today', async () => {
    const router = TestBed.inject(Router);

    await router.navigateByUrl('/');
    expect(router.url).toBe('/today');

    await router.navigateByUrl('/nope');
    expect(router.url).toBe('/today');
  });
});
