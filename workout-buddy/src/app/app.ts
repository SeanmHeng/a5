import { Component, computed, inject } from '@angular/core';
import { Router, RouterOutlet } from '@angular/router';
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
}
