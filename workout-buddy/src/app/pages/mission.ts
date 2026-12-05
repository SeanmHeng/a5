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
import { Router, RouterLink } from '@angular/router';
import { MissionPhase } from '../data/models';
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

type Action = 'load' | 'set' | 'switch' | 'end';

@Component({
  selector: 'app-mission-page',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './mission.html',
  styleUrl: './mission.scss',
})
export class MissionPage {
  protected readonly session = inject(MissionSession);
  private readonly router = inject(Router);

  protected readonly form = new FormGroup({
    reps: new FormControl<number | null>(null, positiveWholeNumber),
    weight: new FormControl<number | null>(null, zeroOrMore),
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
    const seconds = Math.max(0, Math.ceil((endsAt - this.now()) / 1000));
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  });

  constructor() {
    // The tapped button is gone once these appear, so move keyboard focus to them.
    effect(() => this.confirmation()?.nativeElement.focus());
    effect(() => this.warning()?.nativeElement.focus());
    effect(() => this.result()?.nativeElement.focus());
    void this.load();
    const timer = setInterval(() => this.tick(), 250);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  /** Resumes or shows today's mission. With `start`, begins today's planned one. */
  protected async load(start = false): Promise<void> {
    if (this.busy()) return;
    const open = () => (start ? this.session.start() : this.session.load());
    if (await this.attempt('load', open)) {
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
    const last = this.session.lastSet();
    this.form.reset({ reps: last?.reps ?? null, weight: last?.weight ?? null });
  }

  private tick(): void {
    this.now.set(Date.now());
    this.session.tick(this.now());
  }
}
