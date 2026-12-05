import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import {
  AbstractControl,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  ValidationErrors,
} from '@angular/forms';
import { MissionPhase } from '../data/models';
import { MissionSession } from '../mission/mission-session';

function positiveWholeNumber({ value }: AbstractControl): ValidationErrors | null {
  return Number.isInteger(value) && value > 0 ? null : { reps: true };
}

function zeroOrMore({ value }: AbstractControl): ValidationErrors | null {
  return Number.isFinite(value) && value >= 0 ? null : { weight: true };
}

// A save finishes in a few milliseconds and the button then changes meaning, so it stays
// disabled a little longer to swallow the second tap of a double tap.
export const TAP_GUARD_MS = 500;

const PHASE_LABELS: Record<MissionPhase, string> = {
  ready: 'Ready',
  lifting: 'Lifting',
  resting: 'Resting',
};

@Component({
  selector: 'app-mission-page',
  imports: [ReactiveFormsModule],
  templateUrl: './mission.html',
  styleUrl: './mission.scss',
})
export class MissionPage {
  protected readonly session = inject(MissionSession);

  protected readonly form = new FormGroup({
    reps: new FormControl<number | null>(null, positiveWholeNumber),
    weight: new FormControl<number | null>(null, zeroOrMore),
  });
  protected readonly showErrors = signal(false);
  protected readonly busy = signal(false);
  protected readonly failed = signal(false);
  private readonly now = signal(Date.now());

  protected readonly phaseLabel = computed(() => PHASE_LABELS[this.session.phase()]);

  protected readonly countdown = computed(() => {
    const endsAt = this.session.mission().restEndsAt ?? 0;
    const seconds = Math.max(0, Math.ceil((endsAt - this.now()) / 1000));
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  });

  constructor() {
    void this.load();
    const timer = setInterval(() => this.tick(), 250);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  protected async load(): Promise<void> {
    if (await this.attempt(() => this.session.load())) {
      this.tick();
      this.prefill();
      this.busy.set(false);
    }
  }

  protected async submit(): Promise<void> {
    if (this.busy()) return;

    if (this.session.phase() !== 'lifting') {
      if (await this.attempt(() => this.session.startSet())) this.releaseAfterGuard();
      return;
    }
    if (this.form.invalid) {
      this.showErrors.set(true);
      return;
    }
    const { reps, weight } = this.form.getRawValue();
    this.showErrors.set(false);
    if (await this.attempt(() => this.session.logSet(reps!, weight!))) {
      this.tick();
      this.prefill();
      this.releaseAfterGuard();
    }
  }

  /** Runs a save with the button disabled. On success the caller releases the button. */
  private async attempt(save: () => Promise<void>): Promise<boolean> {
    this.busy.set(true);
    this.failed.set(false);
    try {
      await save();
      return true;
    } catch (error) {
      console.error(error);
      this.failed.set(true);
      this.busy.set(false);
      return false;
    }
  }

  private releaseAfterGuard(): void {
    setTimeout(() => this.busy.set(false), TAP_GUARD_MS);
  }

  private prefill(): void {
    const last = this.session.lastSet();
    this.form.reset({ reps: last?.reps ?? null, weight: last?.weight ?? null });
  }

  private tick(): void {
    this.now.set(Date.now());
    this.session.tick(this.now());
  }
}
