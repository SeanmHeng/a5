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
import { BuddySprite, Pose } from '../buddy-sprite/buddy-sprite';
import { PlayerStore } from '../data/player-store';
import { PaperCard } from '../paper-card/paper-card';
import { StampBadge } from '../stamp-badge/stamp-badge';
import { StickyNote } from '../sticky-note/sticky-note';
import { DistanceUnit, MissionPhase } from '../data/models';
import { convert, display } from '../data/units';
import { MAX_REST_SECONDS, MIN_REST_SECONDS } from '../data/plan';
import { validDuration } from '../mission/mission-machine';
import { MissionSession } from '../mission/mission-session';
import { MissionStore } from '../mission/mission-store';
import { levelProgress } from '../data/rules';
import { buddyTotals } from '../data/stats';
import { positiveWholeNumber } from '../setup/setup-form';
import { ARMS, Arm, SHAPES } from './console-shapes';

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
  host: {
    style:
      '--p: url(/assets/cardboard/cardboard-tile.svg); --l: url(/assets/cardboard/cardboard-tile.svg)',
  },
  imports: [BuddySprite, PaperCard, ReactiveFormsModule, RouterLink, StampBadge, StickyNote],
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
  private readonly confirmation = viewChild('confirmation', { read: ElementRef<HTMLElement> });
  /** The exercise waiting on the "switch anyway?" warning, and the button that asked. */
  protected readonly switching = signal<{ index: number; opener: HTMLElement } | null>(null);
  private readonly warning = viewChild('warning', { read: ElementRef<HTMLElement> });
  private readonly result = viewChild('result', { read: ElementRef<HTMLElement> });
  private readonly now = signal(Date.now());

  /** Which screen the console shows. */
  protected readonly mode = computed(() => {
    if (this.session.award()) return 'result';
    if (this.session.activity()) return 'activity';
    return this.session.allSetsLogged() ? 'done' : 'sets';
  });
  /** The buddy's pose follows the mission state. */
  protected readonly pose = computed<Pose>(() => {
    if (this.mode() === 'result') return 'celebrate';
    if (this.mode() !== 'sets') return 'idle';
    const phase = this.session.phase();
    return phase === 'lifting' ? 'lift' : phase === 'resting' ? 'seated' : 'idle';
  });
  /** Read out by screen readers. Cleared first, so the same message twice is still announced. */
  protected readonly announcement = signal('');
  private readonly missions = inject(MissionStore);
  /** Whether the lantern was bought. It only decorates the rest, so a failed read just hides it. */
  protected readonly lantern = signal(false);
  protected readonly listOpen = signal(false);
  protected readonly shape = SHAPES;
  protected readonly arms = ARMS;

  protected readonly phaseLabel = computed(() => PHASE_LABELS[this.session.phase()]);

  protected readonly countdown = computed(() => {
    const endsAt = this.session.mission().restEndsAt ?? 0;
    return minutesAndSeconds(Math.max(0, Math.ceil((endsAt - this.now()) / 1000)));
  });

  /** Activities have no rest. */
  protected readonly restTime = computed(() =>
    this.session.activity() ? '' : minutesAndSeconds(this.session.rest().seconds),
  );
  constructor() {
    // The tapped button is gone once these appear, so move keyboard focus to them.
    effect(() => this.confirmation()?.nativeElement.focus());
    effect(() => this.warning()?.nativeElement.focus());
    effect(() => this.result()?.nativeElement.focus());
    void this.load();
    inject(PlayerStore)
      .purchases()
      .then((bought) => this.lantern.set(bought.some((p) => p.itemId === 'lantern')))
      .catch(() => {});
    const timer = setInterval(() => this.tick(), 250);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  protected async load(): Promise<void> {
    if (await this.attempt('load', () => this.session.load(Date.now(), this.requested))) {
      this.ready.set(true);
      if (this.session.loaded() && !this.session.award() && !this.session.sets().length) {
        this.announce('Mission started');
      }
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
      this.announce(`Set logged, rest ${this.session.rest().seconds} seconds`);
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
      void this.announceReward();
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

  /** The A button: the main action for the current state. */
  protected primary(): void {
    if (this.session.award()) this.backToToday();
    else if (this.session.activity()) void this.finishActivity();
    else if (this.session.allSetsLogged()) void this.finish();
    else void this.submit();
  }

  /** The B button. The mission stays open, and Today offers Resume mission. */
  protected backToToday(): void {
    void this.router.navigateByUrl('/today');
  }

  /** Whether a pad arm works now. Left and right switch exercise; up and down change the rest. */
  protected can(arm: Arm): boolean {
    if (this.mode() !== 'sets' || this.busy()) return false;
    const rest = this.session.rest().seconds;
    if (arm === 'up') return rest < MAX_REST_SECONDS;
    if (arm === 'down') return rest > MIN_REST_SECONDS;
    return this.session.phase() !== 'lifting' && this.session.exercises().length > 1;
  }

  protected press(arm: Arm, opener: EventTarget | null): void {
    if (!this.can(arm)) return;
    if (arm === 'up' || arm === 'down') {
      void this.adjustRest(arm === 'up' ? 15 : -15);
      return;
    }
    const count = this.session.exercises().length;
    const next = (this.session.mission().exerciseIndex ?? 0) + (arm === 'right' ? 1 : -1);
    void this.choose((next + count) % count, opener as HTMLElement);
  }

  /** Start ends a session with nothing to save, or offers Finish early once a set is saved. */
  protected canStart(): boolean {
    return this.mode() === 'activity' ? !this.hasDuration() : this.mode() === 'sets';
  }

  protected startPressed(): void {
    if (!this.canStart()) return;
    if (this.session.activity() || !this.session.sets().length) {
      void this.endSession();
      return;
    }
    this.switching.set(null);
    this.confirming.set(true);
  }

  /** Why some buttons are greyed out, printed on the screen. */
  protected why(): string {
    if (this.mode() === 'activity') {
      const unused = "The pad and Exercises aren't used for activities.";
      return this.hasDuration()
        ? unused
        : `${unused} No duration entered. Ending now discards this activity and earns nothing.`;
    }
    if (this.mode() !== 'sets') return '';
    if (this.session.phase() === 'lifting') return 'Log this set before switching.';
    return this.session.sets().length ? '' : 'No sets logged yet. Ending now earns nothing.';
  }

  /** A failed save, on a pink note over the bottom of the screen. */
  protected error(): string {
    switch (this.failed()) {
      case 'set':
        return "Couldn't save. Your entry is still here.";
      case 'switch':
        return "Couldn't switch exercise. Try again.";
      case 'rest':
        return "Couldn't change the rest time. Try again.";
      case 'draft':
        return "Couldn't save your entry. A refresh would lose it.";
      case 'end':
        return this.mode() === 'done'
          ? "Couldn't save. Your sets are still here."
          : "Couldn't save. Your mission is still open.";
      default:
        return '';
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
    if (await this.attempt('end', save)) {
      void this.announceReward();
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
    const resting = this.session.loaded() && this.session.phase() === 'resting';
    this.now.set(Date.now());
    this.session.tick(this.now());
    if (resting && this.session.phase() === 'ready') this.announce('Rest over, ready for next set');
  }

  private announce(message: string): void {
    this.announcement.set('');
    setTimeout(() => this.announcement.set(message), 100);
  }

  /** The reward, and a level-up if this mission's XP crossed one. */
  private async announceReward(): Promise<void> {
    const award = this.session.award();
    if (!award) return;
    const buddy = this.session.buddyName();
    let message = `Mission complete. ${buddy} earned ${award.xp} XP and ${award.gold} gold.`;
    const history = await this.missions.history().catch(() => null);
    if (history) {
      const { xp, level } = buddyTotals(history, this.session.mission().buddyId!);
      if (level > levelProgress(xp - award.xp).level)
        message += ` ${buddy} reached level ${level}.`;
    }
    this.announce(message);
  }
}
