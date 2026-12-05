import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { BuddyPortrait } from '../buddy-portrait/buddy-portrait';
import { buddyName } from '../data/buddies';
import { parseLocalDate } from '../data/dates';
import { MissionSession } from '../mission/mission-session';

@Component({
  selector: 'app-today-page',
  imports: [BuddyPortrait, DatePipe, DecimalPipe, RouterLink],
  templateUrl: './today.html',
  styleUrl: './today.scss',
})
export class TodayPage {
  protected readonly session = inject(MissionSession);
  private readonly router = inject(Router);

  /** The session is shared with Mission, so show it only after this visit has loaded it. */
  protected readonly ready = signal(false);
  protected readonly busy = signal(false);
  protected readonly failed = signal(false);

  protected readonly buddyName = computed(() => buddyName(this.session.equippedBuddy()));
  /** The mission's own copy once there is one, otherwise today's planned workout. */
  protected readonly workout = computed(() =>
    this.session.loaded() ? this.session.mission().workout : this.session.todaysWorkout(),
  );
  protected readonly nextDay = computed(() => {
    const next = this.session.nextWorkout();
    return next && { name: next.name, date: parseLocalDate(next.date) };
  });

  constructor() {
    void this.load();
  }

  protected async load(): Promise<void> {
    if (await this.attempt(() => this.session.load())) this.ready.set(true);
  }

  /** Starts and saves today's mission, then opens it. */
  protected async embark(): Promise<void> {
    if (this.busy()) return;
    if (!(await this.attempt(() => this.session.start()))) return;
    if (this.session.loaded()) await this.router.navigateByUrl('/mission');
  }

  private async attempt(task: () => Promise<void>): Promise<boolean> {
    this.busy.set(true);
    this.failed.set(false);
    try {
      await task();
      return true;
    } catch (error) {
      console.error(error);
      this.failed.set(true);
      return false;
    } finally {
      this.busy.set(false);
    }
  }
}
