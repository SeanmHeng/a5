import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { nameKey } from '../data/plan';
import { ExerciseForm, exerciseForm, PresetForm, repeats } from './setup-form';

/** The fields of one workout preset. */
@Component({
  selector: 'app-preset-editor',
  imports: [ReactiveFormsModule],
  templateUrl: './preset-editor.html',
  styleUrl: './preset-editor.scss',
  // The form objects change in place, so check whenever the page does.
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class PresetEditor {
  readonly preset = input.required<PresetForm>();
  /** Every preset, as a source of exercise names. */
  readonly allPresets = input.required<PresetForm[]>();
  readonly showErrors = input(false);
  /** An earlier preset already has this name. */
  readonly nameTaken = input(false);
  readonly remove = output<void>();

  protected readonly repeats = repeats;
  /** Names entered elsewhere, offered for the focused name field. */
  protected readonly suggestions = signal<string[]>([]);

  protected suggest(editing: ExerciseForm): void {
    const names = this.allPresets()
      .flatMap((preset) => preset.controls.exercises.controls)
      .filter((exercise) => exercise !== editing)
      .map((exercise) => exercise.controls.name.value.trim())
      .filter((name) => name);
    this.suggestions.set([...new Map(names.map((name) => [nameKey(name), name])).values()]);
  }

  protected addExercise(): void {
    this.preset().controls.exercises.push(exerciseForm());
  }

  protected removeExercise(index: number, addButton: HTMLElement): void {
    this.preset().controls.exercises.removeAt(index);
    // The tapped button is gone, so keep keyboard focus nearby.
    addButton.focus();
  }
}
