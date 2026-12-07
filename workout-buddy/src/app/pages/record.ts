import { sceneStyle } from './scene';
import { StampBadge } from '../stamp-badge/stamp-badge';
import { StickyNote } from '../sticky-note/sticky-note';
import { PaperCard } from '../paper-card/paper-card';
import { DecimalPipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { today, toLocalDate } from '../data/dates';
import { Unit } from '../data/models';
import { PlayerStore } from '../data/player-store';
import { ExerciseRecord, recordsOf } from '../data/records';
import { convert } from '../data/units';
import { MissionStore } from '../mission/mission-store';

@Component({
  selector: 'app-record-page',
  host: { '[attr.style]': 'scene' },
  imports: [DecimalPipe, PaperCard, RouterLink, StickyNote, StampBadge],
  template: `
    <h1>Strength Record</h1>
    @if (failed()) {
      <p stickyNote="pink" role="alert">Couldn't open your records.</p>
      <button type="button" (click)="load()">Retry</button>
    } @else if (!ready()) {
      <p>Loading…</p>
    } @else {
      <p stickyNote="blue">
        Scored: sets with weight above 0 and 1 to 10 reps, estimated as weight × (1 + reps ÷ 30). A
        single counts at its weight. Other sets are "Logged only". Values are in {{ unit }}.
      </p>
      @for (row of rows(); track row.exerciseId) {
        <app-paper-card kind="index">
          <h2>{{ row.name }}</h2>
          @if (row.record; as r) {
            <p>
              <strong stampBadge>{{ r.stamp }}</strong>
            </p>
            <dl>
              <dt>Personal record</dt>
              <dd>{{ shown(r.best.estimate) | number: '1.1-1' }} {{ unit }}</dd>
              <dt>Source set</dt>
              <dd>
                {{ shown(r.best.set.weight, r.best.set.unit) | number: '1.0-1' }} {{ unit }} ×
                {{ r.best.set.reps }} on {{ date(r.best.set.loggedAt) }}
              </dd>
              <dt>Since baseline</dt>
              <dd>{{ r.gain > 0 ? '+' : '' }}{{ shown(r.gain) | number: '1.1-1' }} {{ unit }}</dd>
            </dl>
          } @else {
            <p stickyNote="blue">
              No scored set yet. A weighted set of 1 to 10 reps sets your baseline.
            </p>
          }
          @if (row.loggedOnly) {
            <p>Logged only: {{ row.loggedOnly }} {{ row.loggedOnly === 1 ? 'set' : 'sets' }}.</p>
          }
        </app-paper-card>
      } @empty {
        <p>
          Nothing logged yet. Finish a mission with a weighted set to set a baseline.
          <a routerLink="/today">Go to Today</a>
        </p>
      }
    }
  `,
  styles: `
    :host {
      display: block;
      overflow-wrap: anywhere;
    }

    dl {
      display: grid;
      grid-template-columns: 1fr auto;
      gap: 0.25rem 1rem;
    }

    dd {
      margin: 0;
      font-weight: bold;
    }

    /* Labels break between words only, so the figures can't squeeze them. */
    dt {
      overflow-wrap: normal;
    }

    /* Wide screens: the cards in two columns. */
    @media (min-width: 48rem) {
      :host {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 0 1.5rem;
        align-items: start;
      }

      :host > :not(app-paper-card) {
        grid-column: 1 / -1;
      }
    }
  `,
})
export class StrengthRecordPage {
  protected readonly scene = sceneStyle('record');
  private readonly players = inject(PlayerStore);
  private readonly missions = inject(MissionStore);
  protected unit: Unit = 'lb';
  protected readonly rows = signal<ExerciseRecord[]>([]);
  protected readonly ready = signal(false);
  protected readonly failed = signal(false);

  constructor() {
    void this.load();
  }

  protected async load(): Promise<void> {
    this.failed.set(false);
    try {
      const { profile, exercises } = await this.players.load(today());
      const sets = await this.missions.completedSets();
      this.unit = profile.unit;
      this.rows.set(recordsOf(sets, new Map(exercises.map((e) => [e.id, e.name]))));
      this.ready.set(true);
    } catch (error) {
      console.error(error);
      this.failed.set(true);
    }
  }

  /** A weight in the current unit. Estimates are in lb. */
  protected shown(value: number, from: Unit = 'lb'): number {
    return convert(value, from, this.unit);
  }

  protected date(loggedAt: number) {
    return toLocalDate(new Date(loggedAt));
  }
}
