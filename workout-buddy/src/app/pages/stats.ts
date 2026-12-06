import { PaperCard } from '../paper-card/paper-card';
import { sceneStyle } from './scene';
import { StampBadge } from '../stamp-badge/stamp-badge';
import { StickyNote } from '../sticky-note/sticky-note';
import { DecimalPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { BuddyCard } from '../buddy-card/buddy-card';
import { BuddyPortrait } from '../buddy-portrait/buddy-portrait';
import { BUDDIES, SECOND_BUDDY_COST } from '../data/buddies';
import { today } from '../data/dates';
import { BuddyId, Mission, Purchase } from '../data/models';
import { PlayerStore } from '../data/player-store';
import { multiplier, streak } from '../data/rules';
import { SHOP, ShopError, ShopItem } from '../data/shop';
import { buddyTotals, totals } from '../data/stats';
import { MissionStore } from '../mission/mission-store';

@Component({
  selector: 'app-stats-page',
  host: { '[attr.style]': 'scene' },
  imports: [BuddyCard, BuddyPortrait, DecimalPipe, PaperCard, StickyNote, StampBadge],
  template: `
    <h1>Game Stats</h1>
    @if (failed()) {
      <p stickyNote="pink" role="alert">Couldn't open Game Stats.</p>
      <button type="button" (click)="load()">Retry</button>
    } @else if (!ready()) {
      <p>Loading…</p>
    } @else {
      <dl>
        <div stickyNote="yellow" [tilt]="0.8">
          <dt>Gold available</dt>
          <dd>{{ sums().gold }}</dd>
        </div>
        <div stickyNote="yellow" [tilt]="0.8">
          <dt>Gold earned, lifetime</dt>
          <dd>{{ sums().lifetimeGold }}</dd>
        </div>
        <div stickyNote="blue" [tilt]="0.8">
          <dt>XP earned, lifetime</dt>
          <dd>{{ sums().lifetimeXp }}</dd>
        </div>
        <div stickyNote="green" [tilt]="0.8">
          <dt>Missions completed</dt>
          <dd>{{ sums().missions }}</dd>
        </div>
        <div stickyNote="yellow" [tilt]="0.8">
          <dt>Streak</dt>
          <dd>{{ run() }}</dd>
        </div>
        <div stickyNote="green" [tilt]="0.8">
          <dt>Multiplier</dt>
          <dd>{{ bonus() | number: '1.1-1' }}×</dd>
        </div>
        <div stickyNote="blue" [tilt]="0.8">
          <dt>Buddies claimed</dt>
          <dd>{{ owned().length }} of {{ buddies.length }}</dd>
        </div>
      </dl>

      <h2>Buddies</h2>
      <div class="portraits">
        @for (buddy of buddies; track buddy.id) {
          <button
            type="button"
            class="sticker"
            [class.locked]="!owned().includes(buddy.id)"
            [attr.aria-pressed]="buddy.id === selected()"
            (click)="selected.set(buddy.id)"
          >
            <app-buddy-portrait [buddy]="buddy.id" />
            {{ buddy.name }}{{ owned().includes(buddy.id) ? '' : ' (locked)' }}
            @if (!owned().includes(buddy.id)) {
              <span class="price">{{ cost }} gold</span>
            }
          </button>
        }
      </div>
      <app-buddy-card
        [buddy]="card().buddy"
        [totals]="card().totals"
        [equipped]="card().buddy.id === equipped()"
        [cost]="cost"
        (equip)="equip(card().buddy.id)"
      />

      <h2>Shop</h2>
      <app-paper-card kind="panel">
        <ul>
          @for (item of shop; track item.id) {
            <li class="luggage">
              {{ item.name }}: {{ item.cost }} gold.
              @if (bought().includes(item.id)) {
                <strong stampBadge>Owned</strong>
              } @else {
                You have {{ sums().gold }}.
                <button type="button" [disabled]="busy()" (click)="buy(item.id)">
                  Buy {{ item.name }}
                </button>
              }
            </li>
          }
        </ul>
      </app-paper-card>
    }
    <div role="status">
      @if (message()) {
        <p stickyNote="green">{{ message() }}</p>
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
      overflow-wrap: anywhere;
    }

    dl {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 0.5rem 1rem;
    }

    dd {
      margin: 0;
      font-weight: bold;
    }

    .portraits {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 0.5rem;
    }

    .portraits button {
      padding: 0.5rem;
      font: inherit;
    }

    /* Still on its backing paper, with a price tag. */
    .locked {
      border-width: 20px 20px 12px 12px;
      border-image: url(/assets/stickers/sticker-backing.svg) 40 40 24 24 fill round;
      background: none;
      box-shadow: none;
    }

    .price {
      display: block;
      margin-top: 0.25rem;
      padding: 0.125rem 0.25rem;
      background: var(--note-yellow);
      font-weight: bold;
    }

    ul {
      margin: 0;
      padding: 0;
      list-style: none;
    }

    [aria-pressed='true'] {
      outline: 3px solid;
    }
  `,
})
export class GameStatsPage {
  protected readonly scene = sceneStyle('stats');
  private readonly players = inject(PlayerStore);
  private readonly missions = inject(MissionStore);
  protected readonly buddies = BUDDIES;
  protected readonly cost = SECOND_BUDDY_COST;
  private readonly history = signal<Mission[]>([]);
  private readonly purchases = signal<Purchase[]>([]);
  protected readonly owned = signal<BuddyId[]>([]);
  protected readonly equipped = signal<BuddyId>('buddy-1');
  protected readonly selected = signal<BuddyId | null>(null);
  protected readonly ready = signal(false);
  protected readonly failed = signal(false);
  protected readonly message = signal('');
  protected readonly busy = signal(false);
  protected readonly shop = SHOP;
  protected readonly bought = computed(() => this.purchases().map((p) => p.itemId));

  protected readonly sums = computed(() => totals(this.history(), this.purchases()));
  protected readonly run = computed(() => streak(this.history()));
  protected readonly bonus = computed(() => multiplier(this.run()));
  /** The card shown: the tapped portrait, else the equipped buddy. */
  protected readonly card = computed(() => {
    const id = this.selected() ?? this.equipped();
    return {
      buddy: BUDDIES.find((b) => b.id === id)!,
      totals: this.owned().includes(id) ? buddyTotals(this.history(), id) : null,
    };
  });

  constructor() {
    void this.load();
  }

  protected async load(): Promise<void> {
    this.failed.set(false);
    try {
      const { profile, owned } = await this.players.load(today());
      this.history.set(await this.missions.history());
      this.purchases.set(await this.players.purchases());
      this.owned.set(owned);
      this.equipped.set(profile.equippedBuddyId);
      this.ready.set(true);
    } catch (error) {
      console.error(error);
      this.failed.set(true);
    }
  }

  protected async buy(item: ShopItem): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    try {
      await this.players.buy(item, Date.now());
      await this.load();
      this.message.set(
        `Bought ${SHOP.find((s) => s.id === item)!.name}. ${this.sums().gold} gold left.`,
      );
    } catch (error) {
      if (!(error instanceof ShopError)) console.error(error);
      this.message.set(error instanceof ShopError ? error.message : "Couldn't buy. Try again.");
      await this.load();
    } finally {
      this.busy.set(false);
    }
  }

  /** Applies from the next mission: a started mission keeps the buddy it began with. */
  protected async equip(buddyId: BuddyId): Promise<void> {
    try {
      await this.players.update({ equippedBuddyId: buddyId });
      this.equipped.set(buddyId);
      this.message.set('Saved. That buddy goes on your next mission.');
    } catch (error) {
      console.error(error);
      this.message.set("Couldn't save. Try again.");
    }
  }
}
