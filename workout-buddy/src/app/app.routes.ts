import { Routes } from '@angular/router';
import { MissionPage } from './pages/mission';
import { ProfilePage } from './pages/profile';
import { StrengthRecordPage } from './pages/record';
import { GameStatsPage } from './pages/stats';
import { TodayPage } from './pages/today';
import { firstLaunchOnly, needsSetup } from './setup/setup-guards';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'today' },
  {
    path: 'setup',
    // Loaded on demand: only a first launch needs it, along with its drag-and-drop library.
    loadComponent: () => import('./pages/setup').then((m) => m.SetupPage),
    title: 'Setup | Workout Buddy',
    canActivate: [firstLaunchOnly],
  },
  {
    path: '',
    canActivate: [needsSetup],
    children: [
      { path: 'today', component: TodayPage, title: 'Today | Workout Buddy' },
      { path: 'mission', component: MissionPage, title: 'Mission | Workout Buddy' },
      { path: 'mission/:id', component: MissionPage, title: 'Mission | Workout Buddy' },
      {
        path: 'planner',
        // Loaded on demand, like Setup, to keep the drag-and-drop library out of the first load.
        loadComponent: () => import('./pages/planner').then((m) => m.PlannerPage),
        title: 'Planner | Workout Buddy',
      },
      { path: 'record', component: StrengthRecordPage, title: 'Strength Record | Workout Buddy' },
      { path: 'stats', component: GameStatsPage, title: 'Game Stats | Workout Buddy' },
      { path: 'profile', component: ProfilePage, title: 'Profile | Workout Buddy' },
    ],
  },
  { path: '**', redirectTo: 'today' },
];
