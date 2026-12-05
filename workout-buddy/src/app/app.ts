import { Component, computed, DestroyRef, inject } from '@angular/core';
import { Router, RouterOutlet } from '@angular/router';
import { MissionSession } from './mission/mission-session';
import { NavBar } from './nav-bar/nav-bar';

@Component({
  imports: [NavBar, RouterOutlet],
  selector: 'app-root',
  styleUrl: './app.scss',
  templateUrl: './app.html',
})
export class App {
  private readonly lastPage = inject(Router).lastSuccessfulNavigation;
  /** Setup is a first-launch flow, so it has no navigation to wander off into. */
  protected readonly showNav = computed(() => {
    const url = this.lastPage()?.finalUrl?.toString();
    return url !== undefined && url !== '/setup';
  });

  constructor() {
    // A rest can end while the lifter is on another page, so the whole app watches for it.
    const session = inject(MissionSession);
    const timer = setInterval(() => session.tick(), 250);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }
}
