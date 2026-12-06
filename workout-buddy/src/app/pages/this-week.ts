import { StickyNote } from '../sticky-note/sticky-note';
import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { parseLocalDate, today } from '../data/dates';
import { PlayerStore } from '../data/player-store';
import { Option, placementsFor, WeekDay, weekOf } from '../data/schedule';
import { MissionStore } from '../mission/mission-store';

const weekday = (date: string) =>
  parseLocalDate(date).toLocaleDateString('en-US', { weekday: 'long' });

/** This week's workouts, each of which can move to an open day or swap with another. */
@Component({
  selector: 'app-this-week',
  imports: [DatePipe, StickyNote],
  templateUrl: './this-week.html',
  styleUrl: './setup.scss',
})
export class ThisWeek {
  private readonly players = inject(PlayerStore);
  private readonly missions = inject(MissionStore);

  /** `undefined` until loaded. */
  protected readonly days = signal<WeekDay[] | undefined>(undefined);
  protected readonly now = signal(today());
  protected readonly busy = signal(false);
  protected readonly failed = signal<'load' | 'move' | null>(null);
  protected readonly message = signal('');
  protected readonly parseDate = parseLocalDate;
  protected readonly weekday = weekday;

  constructor() {
    void this.load();
  }

  protected async load(): Promise<void> {
    try {
      const date = today();
      const { plan, profile } = await this.players.load(date);
      const days = weekOf(
        date,
        plan?.week ?? [],
        profile.trackingStart,
        await this.missions.history(),
      );
      this.now.set(date);
      this.days.set(days);
      this.failed.set(null);
    } catch (error) {
      console.error(error);
      this.failed.set('load');
    }
  }

  protected label({ date, with: other }: Option): string {
    return other ? `${weekday(date)}: swap with ${other.workout.name}` : `${weekday(date)}: open`;
  }

  protected async apply(day: WeekDay, pick: HTMLSelectElement): Promise<void> {
    const option = day.options.find((o) => o.date === pick.value);
    if (this.busy()) return;
    if (!option) {
      this.message.set('Choose a day first.');
      return;
    }
    this.busy.set(true);
    this.message.set('');
    try {
      await this.missions.reschedule(placementsFor(day.slot!, option), this.now());
      this.message.set(
        option.with
          ? `Swapped ${day.slot!.workout.name} and ${option.with.workout.name}.`
          : `Moved ${day.slot!.workout.name} to ${weekday(option.date)}.`,
      );
    } catch (error) {
      console.error(error);
      this.message.set("That didn't work, and nothing changed. The week is up to date.");
    }
    try {
      await this.load();
    } catch {
      /* load reports its own failure */
    } finally {
      this.busy.set(false);
    }
  }
}
