import { Routes } from '@angular/router';
import { TodayPage } from './pages/today';
import { firstLaunchOnly, needsSetup } from './setup/setup-guards';

const mission = () => import('./pages/mission').then((m) => m.MissionPage);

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
      // Loaded on demand. Today's page turn waits for the navigation, so the load hides under it.
      { path: 'mission', loadComponent: mission, title: 'Mission | Workout Buddy' },
      { path: 'mission/:id', loadComponent: mission, title: 'Mission | Workout Buddy' },
      {
        path: 'planner',
        // Loaded on demand, like Setup, to keep the drag-and-drop library out of the first load.
        loadComponent: () => import('./pages/planner').then((m) => m.PlannerPage),
        title: 'Planner | Workout Buddy',
      },
      {
        path: 'record',
        loadComponent: () => import('./pages/record').then((m) => m.StrengthRecordPage),
        title: 'Strength Record | Workout Buddy',
      },
      {
        path: 'stats',
        loadComponent: () => import('./pages/stats').then((m) => m.GameStatsPage),
        title: 'Game Stats | Workout Buddy',
      },
      {
        path: 'profile',
        loadComponent: () => import('./pages/profile').then((m) => m.ProfilePage),
        title: 'Profile | Workout Buddy',
      },
    ],
  },
  { path: '**', redirectTo: 'today' },
];
