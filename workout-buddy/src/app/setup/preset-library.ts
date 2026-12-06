import { StickyNote } from '../sticky-note/sticky-note';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  Injector,
  input,
  signal,
} from '@angular/core';
import { FormArray } from '@angular/forms';
import { PresetEditor } from './preset-editor';
import { DayControl, presetForm, PresetForm, presetLabel, takenNames } from './setup-form';

/** The list of workout presets, each opening into its editor. */
@Component({
  selector: 'app-preset-library',
  imports: [PresetEditor, StickyNote],
  templateUrl: './preset-library.html',
  styleUrl: '../pages/setup.scss',
  // The form objects change in place, so check whenever the page does.
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class PresetLibrary {
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly presets = input.required<FormArray<PresetForm>>();
  /** The days presets are placed on. Removing a preset clears its days. */
  readonly week = input.required<DayControl[]>();
  readonly showErrors = input(false);
  /** Why a preset can't be removed, or `null` when it can. */
  readonly refusal = input<(preset: PresetForm) => string | null>(() => null);

  protected readonly label = presetLabel;
  protected readonly takenNames = takenNames;
  protected readonly openPreset = signal<PresetForm | null>(null);
  /** The preset last asked to be removed and refused. */
  protected readonly refused = signal<PresetForm | null>(null);

  /** Opens the first preset with a problem, then focuses the first thing in `page` to fix. */
  revealFirstError(page: HTMLElement): void {
    const preset = this.presets().controls.find((p, i) => this.needsFixing(p, i));
    if (preset) this.openPreset.set(preset);
    this.focusAfterRender(page, '[data-invalid="true"]');
  }

  protected toggle(preset: PresetForm): void {
    this.refused.set(null);
    this.openPreset.update((open) => (open === preset ? null : preset));
  }

  protected summary(preset: PresetForm, index: number): string {
    if (this.showErrors() && this.needsFixing(preset, index)) return 'Needs attention';
    const count = preset.controls.exercises.length;
    return `${count} ${count === 1 ? 'exercise' : 'exercises'}`;
  }

  protected add(): void {
    const preset = presetForm();
    this.presets().push(preset);
    this.openPreset.set(preset);
    this.focusAfterRender(this.host.nativeElement, '#preset-name');
  }

  protected remove(index: number, addButton: HTMLElement): void {
    const preset = this.presets().at(index);
    if (this.refusal()(preset)) {
      this.refused.set(preset);
      return;
    }
    this.week()
      .filter((day) => day.value === preset)
      .forEach((day) => day.setValue(null));
    this.presets().removeAt(index);
    this.openPreset.set(null);
    addButton.focus();
  }

  private needsFixing(preset: PresetForm, index: number): boolean {
    return preset.invalid || takenNames(this.presets().controls).includes(index);
  }

  private focusAfterRender(root: HTMLElement, selector: string): void {
    afterNextRender(() => root.querySelector<HTMLElement>(selector)?.focus(), {
      injector: this.injector,
    });
  }
}
