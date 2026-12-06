import { StampBadge } from '../stamp-badge/stamp-badge';
import { Component, computed, input, output } from '@angular/core';
import { BuddyPortrait } from '../buddy-portrait/buddy-portrait';
import { Buddy } from '../data/buddies';
import { XP_PER_LEVEL } from '../data/rules';
import { BuddyTotals } from '../data/stats';

/** One buddy's level, XP and missions together, or its price while locked. */
@Component({
  selector: 'app-buddy-card',
  imports: [BuddyPortrait, StampBadge],
  template: `
    <section [attr.aria-label]="buddy().name + ' card'">
      <app-buddy-portrait [buddy]="buddy().id" />
      <h2>{{ buddy().name }}</h2>
      @if (totals(); as t) {
        <dl>
          <dt>Level</dt>
          <dd>{{ t.level }}</dd>
          <dt>Total XP</dt>
          <dd>{{ t.xp }}</dd>
          <dt>Toward level {{ t.level + 1 }}</dt>
          <dd>{{ t.progress }}/{{ perLevel }} XP</dd>
          <dt>Missions together</dt>
          <dd>{{ t.together }}</dd>
        </dl>
        @if (equipped()) {
          <p><strong stampBadge>Equipped</strong></p>
        } @else {
          <button type="button" (click)="equip.emit()">Equip</button>
        }
      } @else {
        <p>Locked. Unlocks for {{ cost() }} gold.</p>
      }
    </section>
  `,
  styles: `
    /* A trading card: the art sits in the frame's window, which is a hole in its top border. */
    :host {
      display: block;
      box-sizing: border-box;
      max-width: 15rem;
      margin: 1rem auto 0;
      padding: 0 0.25rem;
      border: solid;
      border-width: 156px 26px 28px;
      border-image: url(/assets/stickers/trading-card-frame.svg) 156 26 28 fill stretch;
    }

    app-buddy-portrait {
      width: 5.5rem;
      margin: -126px auto 20px;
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

    button {
      width: 100%;
      padding: 0.5rem;
      font: inherit;
    }
  `,
})
export class BuddyCard {
  readonly buddy = input.required<Buddy>();
  /** `null` while the buddy is locked. */
  readonly totals = input.required<BuddyTotals | null>();
  readonly equipped = input(false);
  readonly cost = input(0);
  readonly equip = output<void>();
  protected readonly perLevel = XP_PER_LEVEL;
}
