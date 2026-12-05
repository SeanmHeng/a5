import { Component, inject, signal } from '@angular/core';
import { today } from '../data/dates';
import { PlayerStore } from '../data/player-store';
import { MissionSession } from '../mission/mission-session';

@Component({
  selector: 'app-profile-page',
  template: `
    <h1>Profile</h1>

    @if (vibration() !== undefined) {
      <label>
        <input type="checkbox" [checked]="vibration()" (change)="toggle($any($event.target))" />
        Vibrate when a rest ends
      </label>
      <p>Some browsers can't vibrate, including Safari on iPhone.</p>
    }
    <p role="status">{{ message() }}</p>
  `,
  styles: `
    :host {
      display: block;
      max-width: 24rem;
    }

    label {
      display: block;
      padding: 0.5rem 0;
    }
  `,
})
export class ProfilePage {
  private readonly session = inject(MissionSession);
  /** `undefined` until loaded. */
  protected readonly vibration = signal<boolean | undefined>(undefined);
  protected readonly message = signal('');

  constructor() {
    void this.load(inject(PlayerStore));
  }

  private async load(players: PlayerStore): Promise<void> {
    try {
      const { profile } = await players.load(today());
      this.vibration.set(profile.vibration ?? true);
    } catch (error) {
      console.error(error);
      this.message.set("Couldn't open your settings. Reload to try again.");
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
