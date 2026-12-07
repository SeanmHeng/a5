import { sceneStyle } from './scene';
import { StickyNote } from '../sticky-note/sticky-note';
import { PaperCard } from '../paper-card/paper-card';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BUDDIES, SECOND_BUDDY_COST } from '../data/buddies';
import { today } from '../data/dates';
import { pretendDate, setPretendDate, setShortRest, shortRest } from '../data/dev-aids';
import { BuddyId, Measurement, Unit } from '../data/models';
import { PlayerStore } from '../data/player-store';
import { convert, display } from '../data/units';
import { MissionSession } from '../mission/mission-session';

@Component({
  selector: 'app-profile-page',
  host: { '[attr.style]': 'scene' },
  imports: [PaperCard, RouterLink, StickyNote],
  template: `
    <h1>Profile</h1>

    @if (unit(); as current) {
      <app-paper-card>
        <fieldset>
          <legend>Units</legend>
          @for (u of units; track u) {
            <label>
              <input type="radio" name="unit" [checked]="u === current" (change)="setUnit(u)" />
              {{ u }}
            </label>
          }
          <p>Saved sets keep the unit they were logged in. Weights are shown in {{ current }}.</p>
        </fieldset>
      </app-paper-card>

      <app-paper-card [tilt]="3" [tape]="2" [tapeX]="35">
        <fieldset>
          <legend>Equipped buddy</legend>
          @for (buddy of buddies; track buddy.id) {
            @if (owned().includes(buddy.id)) {
              <label>
                <input
                  type="radio"
                  name="buddy"
                  [checked]="buddy.id === equipped()"
                  (change)="equip(buddy.id)"
                />
                {{ buddy.name }}
              </label>
            } @else {
              <p>
                {{ buddy.name }}: locked, {{ cost }} gold.
                <a routerLink="/stats">Unlock on Game Stats</a>
              </p>
            }
          }
          <p>A change applies from the next mission. A mission in progress keeps its buddy.</p>
        </fieldset>
      </app-paper-card>

      <p><a routerLink="/planner">Edit workouts and the week</a> (changes start next week)</p>

      <label>
        Body weight, optional ({{ current }})
        <input
          type="number"
          inputmode="decimal"
          step="any"
          min="0"
          [value]="weightShown()"
          (change)="setWeight($any($event.target))"
        />
      </label>
    }

    @if (vibration() !== undefined) {
      <label>
        <input type="checkbox" [checked]="vibration()" (change)="toggle($any($event.target))" />
        Vibrate when a rest ends
      </label>
      <p>Some browsers can't vibrate, including Safari on iPhone.</p>
    }
    <p stickyNote="pink" [tilt]="-1">
      Clearing your browser's data erases all progress. Nothing is saved anywhere else.
    </p>
    <app-paper-card kind="graph" [tilt]="-4" [tape]="3">
      <section aria-labelledby="aids">
        <h2 id="aids">Testing aids</h2>
        <label>
          Pretend today is
          <input
            type="date"
            [value]="pretend()"
            (change)="pretendChanged($any($event.target).value)"
          />
        </label>
        <button type="button" (click)="pretendChanged('')">Use the real date</button>
        <p>Today is {{ pretend() ? 'pretend' : 'real' }}: {{ day() }}.</p>
        <label>
          <input
            type="checkbox"
            [checked]="short()"
            (change)="shortChanged($any($event.target).checked)"
          />
          Every rest lasts 10 seconds
        </label>
        <button type="button" (click)="giveGold()">Add 50 gold</button>
      </section>
    </app-paper-card>
    <div role="status">
      @if (message()) {
        <p stickyNote="green">{{ message() }}</p>
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
    }

    label {
      display: block;
      padding: 0.5rem 0;
    }
  `,
})
export class ProfilePage {
  protected readonly scene = sceneStyle('profile');
  private readonly session = inject(MissionSession);
  /** `undefined` until loaded. */
  protected readonly vibration = signal<boolean | undefined>(undefined);
  protected readonly units: Unit[] = ['lb', 'kg'];
  protected readonly buddies = BUDDIES;
  protected readonly cost = SECOND_BUDDY_COST;
  protected readonly unit = signal<Unit | undefined>(undefined);
  protected readonly equipped = signal<BuddyId>('buddy-1');
  protected readonly owned = signal<BuddyId[]>([]);
  private readonly weight = signal<Measurement | undefined>(undefined);
  /** Body weight in the current unit, to one decimal place. */
  protected readonly weightShown = computed(() => {
    const w = this.weight();
    return w ? display(convert(w.value, w.unit, this.unit()!)) : '';
  });
  private readonly players = inject(PlayerStore);
  protected readonly message = signal('');
  protected readonly pretend = signal(pretendDate() ?? '');
  protected readonly day = signal(today());
  protected readonly short = signal(shortRest());

  protected pretendChanged(date: string): void {
    setPretendDate(date || null);
    this.pretend.set(date);
    this.day.set(today());
    this.message.set(
      date ? `Saved. The app now thinks it is ${date}.` : 'Saved. Using the real date.',
    );
  }

  protected async giveGold(): Promise<void> {
    try {
      await this.players.grantTestGold(Date.now());
      this.message.set('Saved. 50 gold added for testing.');
    } catch (error) {
      console.error(error);
      this.message.set("Couldn't save. Try again.");
    }
  }

  protected shortChanged(on: boolean): void {
    setShortRest(on);
    this.short.set(on);
    this.message.set(`Saved. Short rests are ${on ? 'on' : 'off'}.`);
  }

  constructor() {
    void this.load(this.players);
  }

  private async load(players: PlayerStore): Promise<void> {
    try {
      const { profile, owned } = await players.load(today());
      this.vibration.set(profile.vibration ?? true);
      this.unit.set(profile.unit);
      this.equipped.set(profile.equippedBuddyId);
      this.owned.set(owned);
      this.weight.set(profile.bodyWeight);
    } catch (error) {
      console.error(error);
      this.message.set("Couldn't open your settings. Reload to try again.");
    }
  }

  protected async setUnit(unit: Unit): Promise<void> {
    try {
      await this.session.setUnit(unit);
      this.unit.set(unit);
      this.message.set(`Saved. Weights are shown in ${unit}.`);
    } catch (error) {
      console.error(error);
      this.message.set("Couldn't save. Try again.");
    }
  }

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

  /** Empty clears it. Stored in the current unit, which is how it was typed. */
  protected async setWeight(box: HTMLInputElement): Promise<void> {
    const value = box.valueAsNumber;
    if (box.value !== '' && !(value > 0)) {
      this.message.set('Enter a body weight above 0, or leave it empty.');
      box.value = String(this.weightShown());
      return;
    }
    const bodyWeight = box.value === '' ? undefined : { value, unit: this.unit()! };
    try {
      await this.players.update({ bodyWeight });
      this.weight.set(bodyWeight);
      this.message.set(bodyWeight ? 'Saved. Body weight updated.' : 'Saved. Body weight cleared.');
    } catch (error) {
      console.error(error);
      this.message.set("Couldn't save. Try again.");
    }
  }

  protected async toggle(box: HTMLInputElement): Promise<void> {
    const on = box.checked;
    try {
      await this.session.setVibration(on);
      this.vibration.set(on);
      this.message.set(`Saved. Rest-over vibration is ${on ? 'on' : 'off'}.`);
    } catch (error) {
      console.error(error);
      box.checked = !on;
      this.message.set("Couldn't save. Try again.");
    }
  }
}
