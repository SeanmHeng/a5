import {
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import {
  AbstractControl,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  ValidationErrors,
} from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { BuddyPortrait } from '../buddy-portrait/buddy-portrait';
import { DistanceUnit, MissionPhase } from '../data/models';
import { convert, display } from '../data/units';
import { MAX_REST_SECONDS, MIN_REST_SECONDS } from '../data/plan';
import { validDuration } from '../mission/mission-machine';
import { MissionSession } from '../mission/mission-session';
import { positiveWholeNumber } from '../setup/setup-form';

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

type Action = 'load' | 'set' | 'switch' | 'rest' | 'draft' | 'end';

function minutesAndSeconds(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

@Component({
  selector: 'app-mission-page',
  imports: [BuddyPortrait, ReactiveFormsModule, RouterLink],
  templateUrl: './mission.html',
  styleUrl: './mission.scss',
})
export class MissionPage {
  protected readonly session = inject(MissionSession);
  private readonly router = inject(Router);
  /** Set on `/mission/:id`, which reopens that mission's result. */
  private readonly requested =
    Number(inject(ActivatedRoute).snapshot.paramMap.get('id')) || undefined;
  /** The session is shared with Today, so show it only after this visit has loaded it. */
  protected readonly ready = signal(false);

  protected readonly form = new FormGroup({
    reps: new FormControl<number | null>(null, positiveWholeNumber),
    weight: new FormControl<number | null>(null, zeroOrMore),
  });
  protected readonly activityForm = new FormGroup({
    minutes: new FormControl<number | null>(null, positiveWholeNumber),
    // Optional, so only a negative number is wrong.
    distance: new FormControl<number | null>(null, ({ value }) =>
      value !== null && value < 0 ? { distance: true } : null,
    ),
    distanceUnit: new FormControl<DistanceUnit>('km', { nonNullable: true }),
  });
  protected readonly showErrors = signal(false);
  protected readonly busy = signal(false);
  /** Which save failed, so Retry shows on the button that can repeat it. */
  protected readonly failed = signal<Action | null>(null);
  protected readonly confirming = signal(false);
  private readonly confirmation = viewChild<ElementRef<HTMLElement>>('confirmation');
  /** The exercise waiting on the "switch anyway?" warning, and the button that asked. */
  protected readonly switching = signal<{ index: number; opener: HTMLElement } | null>(null);
  private readonly warning = viewChild<ElementRef<HTMLElement>>('warning');
  private readonly result = viewChild<ElementRef<HTMLElement>>('result');
  private readonly now = signal(Date.now());

  protected readonly phaseLabel = computed(() => PHASE_LABELS[this.session.phase()]);

  protected readonly countdown = computed(() => {
    const endsAt = this.session.mission().restEndsAt ?? 0;
    return minutesAndSeconds(Math.max(0, Math.ceil((endsAt - this.now()) / 1000)));
  });

  protected readonly restTime = computed(() => minutesAndSeconds(this.session.rest().seconds));
  protected readonly restLimits = { min: MIN_REST_SECONDS, max: MAX_REST_SECONDS };

  constructor() {
    // The tapped button is gone once these appear, so move keyboard focus to them.
    effect(() => this.confirmation()?.nativeElement.focus());
    effect(() => this.warning()?.nativeElement.focus());
    effect(() => this.result()?.nativeElement.focus());
    void this.load();
    const timer = setInterval(() => this.tick(), 250);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  protected async load(): Promise<void> {
    if (await this.attempt('load', () => this.session.load(Date.now(), this.requested))) {
      this.ready.set(true);
      this.tick();
      this.prefill();
      this.busy.set(false);
    }
  }

  protected async submit(): Promise<void> {
    if (this.busy()) return;
    this.confirming.set(false);
    this.switching.set(null);

    if (this.session.phase() !== 'lifting') {
      if (await this.attempt('set', () => this.session.startSet())) this.releaseAfterGuard();
      return;
    }
    if (this.form.invalid) {
      this.showErrors.set(true);
      return;
    }
    const { reps, weight } = this.form.getRawValue();
    this.showErrors.set(false);
    if (await this.attempt('set', () => this.session.logSet(reps!, weight!))) {
      this.tick();
      this.prefill();
      this.releaseAfterGuard();
    }
  }

  protected async choose(index: number, opener: HTMLElement): Promise<void> {
    if (this.busy() || this.session.phase() === 'lifting') return;
    if (index === this.session.mission().exerciseIndex) return;
    this.confirming.set(false);
    if (this.session.partlyDone()) this.switching.set({ index, opener });
    else await this.switchTo(index, opener);
  }

  protected async switchTo(index: number, opener: HTMLElement): Promise<void> {
    if (this.busy()) return;
    if (await this.attempt('switch', () => this.session.switchExercise(index))) {
      this.switching.set(null);
      this.tick();
      this.prefill();
      opener.focus();
      this.releaseAfterGuard();
    }
  }

  protected stay(opener: HTMLElement): void {
    this.switching.set(null);
    this.failed.set(null);
    opener.focus();
  }

  protected async finish(): Promise<void> {
    if (this.busy()) return;
    if (await this.attempt('end', () => this.session.finish())) {
      this.confirming.set(false);
      this.releaseAfterGuard();
    }
  }

  /** Several quick taps are meant to add up, so there is no double-tap guard here. */
  protected async adjustRest(seconds: number): Promise<void> {
    if (this.busy()) return;
    if (await this.attempt('rest', () => this.session.adjustRest(seconds))) {
      this.tick();
      this.busy.set(false);
    }
  }

  /** Saves each entry as it is typed, so a refresh keeps it. Buttons stay enabled meanwhile. */
  protected async keepActivity(): Promise<void> {
    try {
      await this.session.enterActivity(this.activityForm.getRawValue());
      if (this.failed() === 'draft') this.failed.set(null);
    } catch (error) {
      console.error(error);
      this.failed.set('draft');
    }
  }

  protected hasDuration(): boolean {
    return validDuration(this.activityForm.controls.minutes.value);
  }

  protected async finishActivity(): Promise<void> {
    if (this.busy()) return;
    if (this.activityForm.invalid) {
      this.showErrors.set(true);
      return;
    }
    const entered = this.activityForm.getRawValue();
    const save = async () => {
      await this.session.enterActivity(entered);
      await this.session.finish();
    };
    if (await this.attempt('end', save)) this.releaseAfterGuard();
  }

  protected async endSession(): Promise<void> {
    if (this.busy()) return;
    if (!(await this.attempt('end', () => this.session.abandon()))) return;
    if (this.session.loaded()) this.releaseAfterGuard();
    else await this.router.navigateByUrl('/today');
  }

  /** Runs a save with the buttons disabled. On success the caller releases them. */
  private async attempt(action: Action, save: () => Promise<void>): Promise<boolean> {
    this.busy.set(true);
    this.failed.set(null);
    try {
      await save();
      return true;
    } catch (error) {
      console.error(error);
      this.failed.set(action);
      this.busy.set(false);
      return false;
    }
  }

  private releaseAfterGuard(): void {
    setTimeout(() => this.busy.set(false), TAP_GUARD_MS);
  }

  private prefill(): void {
    if (!this.session.loaded()) return;
    const activity = this.session.activity();
    if (activity) {
      this.activityForm.reset(activity);
      return;
    }
    const last = this.session.lastSet();
    const weight = last && display(convert(last.weight, last.unit, this.session.unit()));
    this.form.reset({ reps: last?.reps ?? null, weight: weight ?? null });
  }

  private tick(): void {
    this.now.set(Date.now());
    this.session.tick(this.now());
  }
}
