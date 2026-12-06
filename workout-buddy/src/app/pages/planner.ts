import { sceneStyle } from './scene';
import { StickyNote } from '../sticky-note/sticky-note';
import { PaperCard } from '../paper-card/paper-card';
import { DatePipe } from '@angular/common';
import { Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { parseLocalDate, today } from '../data/dates';
import { LocalDate, PlanVersion } from '../data/models';
import { nextWeekStart } from '../data/plan';
import { Player, PlayerStore } from '../data/player-store';
import { PresetLibrary } from '../setup/preset-library';
import { filledPlanForm, planChoices, PresetForm, presetLabel } from '../setup/setup-form';
import { DAY_NAMES, WeekPlanner } from '../setup/week-planner';
import { ThisWeek } from './this-week';

const list = new Intl.ListFormat('en-US');

/** Edits the preset library and the weekly split. The split changes next Monday. */
@Component({
  selector: 'app-planner-page',
  host: { '[attr.style]': 'scene' },
  imports: [
    DatePipe,
    PaperCard,
    PresetLibrary,
    ReactiveFormsModule,
    ThisWeek,
    WeekPlanner,
    StickyNote,
  ],
  templateUrl: './planner.html',
  styleUrl: './setup.scss',
})
export class PlannerPage {
  protected readonly scene = sceneStyle('planner');
  private readonly players = inject(PlayerStore);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly library = viewChild(PresetLibrary);

  /** `undefined` until loaded. */
  protected readonly draft = signal<ReturnType<typeof filledPlanForm> | undefined>(undefined);
  /** The Monday a save takes effect. */
  protected readonly starts = signal<LocalDate>(nextWeekStart(today()));
  private thisWeek: PlanVersion['week'] = [];

  protected readonly showErrors = signal(false);
  protected readonly busy = signal(false);
  protected readonly failed = signal<'load' | 'save' | null>(null);
  protected readonly notice = signal<'saved' | 'newWeek' | null>(null);
  protected readonly parseDate = parseLocalDate;

  constructor() {
    void this.load();
  }

  protected async load(): Promise<void> {
    this.failed.set(null);
    try {
      const { presets, exercises, plan, laterPlan } = await this.read(today());
      const draft = filledPlanForm(presets, exercises, (laterPlan ?? plan)?.week ?? []);
      draft.form.valueChanges.subscribe(() => this.notice.set(null));
      this.draft.set(draft);
    } catch (error) {
      console.error(error);
      this.failed.set('load');
    }
  }

  /** A preset on a day of this week or of the edited split can't be removed. */
  protected readonly refusal = (preset: PresetForm): string | null => {
    const { form, ids } = this.draft()!;
    const id = ids.get(preset);
    const now = DAY_NAMES.filter((_, d) => id !== undefined && this.thisWeek[d]?.presetId === id);
    const next = DAY_NAMES.filter((_, d) => form.controls.week.at(d).value === preset);
    if (!now.length && !next.length) return null;
    const uses = [
      now.length ? `on ${list.format(now)} this week` : '',
      next.length ? `on ${list.format(next)} from next week` : '',
    ].filter(Boolean);
    const name = presetLabel(preset, form.controls.presets.controls.indexOf(preset));
    const fix = next.length
      ? 'Clear it from those days below first.'
      : 'You can remove it from next week, once your changes are saved.';
    return `Can't remove ${name}. It's ${uses.join(' and ')}. ${fix}`;
  };

  protected async save(): Promise<void> {
    const draft = this.draft();
    if (!draft || this.busy()) return;
    const { form, ids } = draft;
    if (form.invalid) {
      this.showErrors.set(true);
      this.library()!.revealFirstError(this.host.nativeElement);
      return;
    }
    // Taken before any waiting, so IDs go back to the forms they were read from.
    const forms = [...form.controls.presets.controls];
    const choices = planChoices(form.controls.presets, form.controls.week);
    choices.presets.forEach((preset, i) => (preset.id = ids.get(forms[i])));
    this.busy.set(true);
    this.failed.set(null);
    this.notice.set(null);
    try {
      const date = today();
      // Left open into a new week, the page shows the new date before saving anything.
      if (nextWeekStart(date) !== this.starts()) {
        await this.read(date);
        this.notice.set('newWeek');
        return;
      }
      const saved = await this.players.savePlan(choices, date);
      saved.forEach((preset, i) => ids.set(forms[i], preset.id));
      this.showErrors.set(false);
      this.notice.set('saved');
    } catch (error) {
      console.error(error);
      this.failed.set('save');
    } finally {
      this.busy.set(false);
    }
  }

  /** Reads what is saved, noting this week's split and when an edit made on `date` takes effect. */
  private async read(date: LocalDate): Promise<Player> {
    const player = await this.players.load(date);
    this.thisWeek = player.plan?.week ?? [];
    this.starts.set(nextWeekStart(date));
    return player;
  }
}
