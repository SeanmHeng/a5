import { Routes } from '@angular/router';
import { MissionPage } from './pages/mission';
import { PlannerPage } from './pages/planner';
import { ProfilePage } from './pages/profile';
import { StrengthRecordPage } from './pages/record';
import { SetupPage } from './pages/setup';
import { GameStatsPage } from './pages/stats';
import { TodayPage } from './pages/today';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'today' },
  { path: 'setup', component: SetupPage, title: 'Setup | Workout Buddy' },
  { path: 'today', component: TodayPage, title: 'Today | Workout Buddy' },
  { path: 'mission', component: MissionPage, title: 'Mission | Workout Buddy' },
  { path: 'planner', component: PlannerPage, title: 'Planner | Workout Buddy' },
  { path: 'record', component: StrengthRecordPage, title: 'Strength Record | Workout Buddy' },
  { path: 'stats', component: GameStatsPage, title: 'Game Stats | Workout Buddy' },
  { path: 'profile', component: ProfilePage, title: 'Profile | Workout Buddy' },
  { path: '**', redirectTo: 'today' },
];
