import { afterNextRender, Component, ElementRef, inject, Injector, signal } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { BuddyPortrait } from '../buddy-portrait/buddy-portrait';
import { BUDDIES } from '../data/buddies';
import { today } from '../data/dates';
import { Unit } from '../data/models';
import { PlayerStore } from '../data/player-store';
import { PresetEditor } from '../setup/preset-editor';
import {
  presetForm,
  PresetForm,
  presetLabel,
  setupChoices,
  setupForm,
  takenNames,
} from '../setup/setup-form';
import { WeekPlanner } from '../setup/week-planner';

const UNITS: Unit[] = ['lb', 'kg'];

@Component({
  selector: 'app-setup-page',
  imports: [BuddyPortrait, PresetEditor, ReactiveFormsModule, WeekPlanner],
  templateUrl: './setup.html',
  styleUrl: './setup.scss',
})
export class SetupPage {
  private readonly players = inject(PlayerStore);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly buddies = BUDDIES;
  protected readonly units = UNITS;
  protected readonly form = setupForm();
  protected readonly presets = this.form.controls.presets;
  protected readonly week = this.form.controls.week;
  protected readonly label = presetLabel;
  protected readonly takenNames = takenNames;

  protected readonly openPreset = signal<PresetForm | null>(null);
  protected readonly showErrors = signal(false);
  protected readonly busy = signal(false);
  protected readonly failed = signal(false);

  protected toggle(preset: PresetForm): void {
    this.openPreset.update((open) => (open === preset ? null : preset));
  }

  protected summary(preset: PresetForm, index: number): string {
    if (this.showErrors() && this.needsFixing(preset, index)) return 'Needs attention';
    const count = preset.controls.exercises.length;
    return `${count} ${count === 1 ? 'exercise' : 'exercises'}`;
  }

  protected addPreset(): void {
    const preset = presetForm();
    this.presets.push(preset);
    this.openPreset.set(preset);
    this.focusAfterRender('#preset-name');
  }

  protected removePreset(index: number, addButton: HTMLElement): void {
    const preset = this.presets.at(index);
    this.week.controls.filter((day) => day.value === preset).forEach((day) => day.setValue(null));
    this.presets.removeAt(index);
    this.openPreset.set(null);
    addButton.focus();
  }

  protected async save(): Promise<void> {
    if (this.busy()) return;
    if (this.form.invalid) {
      this.showErrors.set(true);
      this.revealFirstError();
      return;
    }
    this.busy.set(true);
    this.failed.set(false);
    try {
      await this.players.completeSetup(setupChoices(this.form), today(), Date.now());
      await this.router.navigateByUrl('/today');
    } catch (error) {
      console.error(error);
      this.failed.set(true);
      this.busy.set(false);
    }
  }

  private needsFixing(preset: PresetForm, index: number): boolean {
    return preset.invalid || takenNames(this.presets.controls).includes(index);
  }

  /** Opens the first preset with a problem and focuses the first thing to fix. */
  private revealFirstError(): void {
    const preset = this.presets.controls.find((p, i) => this.needsFixing(p, i));
    if (preset) this.openPreset.set(preset);
    this.focusAfterRender('[data-invalid="true"]');
  }

  private focusAfterRender(selector: string): void {
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>(selector)?.focus(), {
      injector: this.injector,
    });
  }
}
