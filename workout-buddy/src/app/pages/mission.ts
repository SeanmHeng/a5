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
  private readonly now = signal(Date.now());

  protected readonly phaseLabel = computed(() => PHASE_LABELS[this.session.phase()]);

  protected readonly countdown = computed(() => {
    const endsAt = this.session.mission().restEndsAt ?? 0;
    const seconds = Math.max(0, Math.ceil((endsAt - this.now()) / 1000));
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  });

  constructor() {
    this.prefill();
    this.tick();
    const timer = setInterval(() => this.tick(), 250);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  protected submit(): void {
    if (this.session.phase() !== 'lifting') {
      this.session.startSet();
      return;
    }
    if (this.form.invalid) {
      this.showErrors.set(true);
      return;
    }
    const { reps, weight } = this.form.getRawValue();
    const now = Date.now();
    this.session.logSet(reps!, weight!, now);
    this.now.set(now);
    this.showErrors.set(false);
    this.prefill();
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
