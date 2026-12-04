import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

@Component({
  selector: 'app-nav-bar',
  imports: [RouterLink, RouterLinkActive],
  templateUrl: './nav-bar.html',
  styleUrl: './nav-bar.scss',
})
export class NavBar {
  protected readonly links = [
    { path: '/today', label: 'Today' },
    { path: '/mission', label: 'Mission' },
    { path: '/planner', label: 'Planner' },
    { path: '/record', label: 'Strength Record' },
    { path: '/stats', label: 'Game Stats' },
    { path: '/profile', label: 'Profile' },
    { path: '/setup', label: 'Setup' },
  ];
}
