import { sceneStyle } from './scene';
import { StampBadge } from '../stamp-badge/stamp-badge';
import { StickyNote } from '../sticky-note/sticky-note';
import { PaperCard } from '../paper-card/paper-card';
import { DatePipe, DecimalPipe } from '@angular/common';
import { ApplicationRef, Component, computed, inject, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { BuddyPortrait } from '../buddy-portrait/buddy-portrait';
import { buddyName } from '../data/buddies';
import { parseLocalDate, today } from '../data/dates';
import { PlanDay, Preset } from '../data/models';
import { isExtra } from '../mission/mission-machine';
import { MissionSession } from '../mission/mission-session';
import { turnPage } from './embark-transition';

type Action = 'load' | 'start' | 'choose';

@Component({
  selector: 'app-today-page',
  host: { '[attr.style]': 'scene' },
  imports: [
    BuddyPortrait,
    DatePipe,
    DecimalPipe,
    PaperCard,
    ReactiveFormsModule,
    RouterLink,
    StickyNote,
    StampBadge,
  ],
  templateUrl: './today.html',
  styleUrl: './today.scss',
})
export class TodayPage {
  protected readonly scene = sceneStyle('today');
  protected readonly session = inject(MissionSession);
  private readonly router = inject(Router);
  private readonly app = inject(ApplicationRef);

  protected readonly activities = ['Cardio', 'Running', 'Cycling', 'Swimming', 'Walking'];
  protected readonly otherName = new FormControl('', { nonNullable: true });
  protected readonly unnamed = signal(false);
  protected readonly isExtra = isExtra;
  protected readonly parseDate = parseLocalDate;

  /** The session is shared with Mission, so show it only after this visit has loaded it. */
  protected readonly ready = signal(false);
  protected readonly busy = signal(false);
  protected readonly failed = signal<Action | null>(null);
  /** The day turned over while this page was showing yesterday. */
  protected readonly newDay = signal(false);

  protected readonly buddyName = computed(() => buddyName(this.session.equippedBuddy()));
  /** The scheduled mission's own copy once there is one, otherwise today's planned workout. */
  protected readonly workout = computed(
    () => this.session.scheduledMission()?.workout ?? this.session.todaysWorkout(),
  );
  protected readonly started = computed(() => {
    const status = this.session.scheduledMission()?.status;
    return status !== undefined && status !== 'pending';
  });
  protected readonly otherPresets = computed(() => {
    // By ID: Planner can rename a preset while this week keeps the old name.
    const current = (this.workout() as PlanDay | null)?.presetId;
    return this.session.presets().filter((p) => p.id !== current);
  });
  protected readonly nextDay = computed(() => {
    const next = this.session.nextWorkout();
    return next && { name: next.name, date: parseLocalDate(next.date) };
  });

  constructor() {
    void this.load();
  }

  protected async load(): Promise<void> {
    if (await this.attempt('load', () => this.session.load())) this.ready.set(true);
  }

  /** Starts and saves today's scheduled mission, then turns to it. */
  protected embark(): Promise<void> {
    return this.go(() => this.session.start());
  }

  protected embarkWorkout(preset: Preset): Promise<void> {
    return this.go(() => this.session.startWorkout(preset));
  }

  protected embarkActivity(name: string): Promise<void> {
    return this.go(() => this.session.startActivity(name));
  }

  protected async embarkOther(): Promise<void> {
    const name = this.otherName.value.trim();
    this.unnamed.set(!name);
    if (name) await this.embarkActivity(name);
  }

  protected async choose(preset: Preset, menu: HTMLDetailsElement): Promise<void> {
    if (this.busy() || (await this.turnedOver())) return;
    if (await this.attempt('choose', () => this.session.chooseWorkout(preset))) {
      menu.open = false;
      menu.querySelector('summary')!.focus();
    }
  }

  private async go(start: () => Promise<void>): Promise<void> {
    if (this.busy() || (await this.turnedOver())) return;
    if (!(await this.attempt('start', start)) || !this.session.loaded()) return;
    // The mission is saved by now, so the page turn can be skipped or interrupted freely.
    await turnPage(async () => {
      await this.router.navigateByUrl('/mission');
      this.app.tick();
    });
  }

  /** Left open past midnight, the page shows the new day before acting on anything. */
  private async turnedOver(): Promise<boolean> {
    if (this.session.date() === today()) return false;
    await this.load();
    this.newDay.set(true);
    return true;
  }

  private async attempt(action: Action, task: () => Promise<void>): Promise<boolean> {
    this.busy.set(true);
    this.failed.set(null);
    try {
      await task();
      return true;
    } catch (error) {
      console.error(error);
      this.failed.set(action);
      return false;
    } finally {
      this.busy.set(false);
    }
  }
}
