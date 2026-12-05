import { AbstractControl, FormArray, FormControl, FormGroup, Validators } from '@angular/forms';
import { BuddyId, Unit } from '../data/models';
import { DEFAULT_REST_SECONDS, MAX_REST_SECONDS, MIN_REST_SECONDS, nameKey } from '../data/plan';
import { SetupChoices } from '../data/player-store';

// The shape and rules of the setup form.

const notBlank = ({ value }: AbstractControl) => (value.trim() ? null : { blank: true });

export const positiveWholeNumber = ({ value }: AbstractControl) =>
  Number.isInteger(value) && value > 0 ? null : { wholeNumber: true };

/** A blank minutes or seconds field counts as zero. */
export function restTotal(minutes: number | null, seconds: number | null): number {
  return (minutes ?? 0) * 60 + (seconds ?? 0);
}

function validRest(group: AbstractControl) {
  const { minutes, seconds } = group.value;
  const whole = (n: number | null) => n === null || (Number.isInteger(n) && n >= 0);
  const total = restTotal(minutes, seconds);
  const valid =
    whole(minutes) &&
    whole(seconds) &&
    (seconds ?? 0) < 60 &&
    total >= MIN_REST_SECONDS &&
    total <= MAX_REST_SECONDS;
  return valid ? null : { rest: true };
}

export function exerciseForm() {
  return new FormGroup(
    {
      name: new FormControl('', { nonNullable: true, validators: notBlank }),
      sets: new FormControl<number | null>(null, positiveWholeNumber),
      minutes: new FormControl<number | null>(Math.floor(DEFAULT_REST_SECONDS / 60)),
      seconds: new FormControl<number | null>(DEFAULT_REST_SECONDS % 60),
    },
    validRest,
  );
}

export type ExerciseForm = ReturnType<typeof exerciseForm>;

export type PresetForm = FormGroup<{
  name: FormControl<string>;
  exercises: FormArray<ExerciseForm>;
}>;

/** The positions of names that repeat an earlier one. Blank names don't count. */
function repeatedKeys(names: string[]): number[] {
  const keys = names.map(nameKey);
  return keys.flatMap((key, i) => (key && keys.indexOf(key) < i ? [i] : []));
}

/** The positions of exercises that repeat an earlier one in the same preset. */
export function repeats(exercises: ExerciseForm[]): number[] {
  return repeatedKeys(exercises.map((e) => e.controls.name.value));
}

/** The positions of presets whose name an earlier one already has. */
export function takenNames(presets: PresetForm[]): number[] {
  return repeatedKeys(presets.map((p) => p.controls.name.value));
}

export function presetLabel(preset: PresetForm, index: number): string {
  return preset.controls.name.value.trim() || `Preset ${index + 1} (unnamed)`;
}

function validPreset(group: AbstractControl) {
  const exercises = (group as PresetForm).controls.exercises.controls;
  if (exercises.length === 0) return { empty: true };
  // Set counts are kept per exercise, so one can't be listed twice in a workout.
  return repeats(exercises).length ? { repeated: true } : null;
}

export function presetForm(): PresetForm {
  return new FormGroup(
    {
      name: new FormControl('', { nonNullable: true, validators: notBlank }),
      exercises: new FormArray<ExerciseForm>([]),
    },
    validPreset,
  );
}

function uniqueNames(presets: AbstractControl) {
  return takenNames((presets as FormArray<PresetForm>).controls).length ? { taken: true } : null;
}

/** The preset placed on a day, or `null` for a rest day. */
export type DayControl = FormControl<PresetForm | null>;

function hasTrainingDay(week: AbstractControl) {
  return (week as FormArray<DayControl>).controls.some((d) => d.value)
    ? null
    : { noTrainingDay: true };
}

export function setupForm() {
  return new FormGroup({
    buddyId: new FormControl<BuddyId | null>(null, Validators.required),
    unit: new FormControl<Unit | null>(null, Validators.required),
    presets: new FormArray<PresetForm>([], uniqueNames),
    week: new FormArray<DayControl>(
      Array.from({ length: 7 }, () => new FormControl<PresetForm | null>(null)),
      hasTrainingDay,
    ),
  });
}

/** Call only when the form is valid. */
export function setupChoices(form: ReturnType<typeof setupForm>): SetupChoices {
  const { buddyId, unit, presets, week } = form.controls;
  return {
    buddyId: buddyId.value!,
    unit: unit.value!,
    presets: presets.controls.map((preset) => ({
      name: preset.controls.name.value,
      exercises: preset.controls.exercises.controls.map((exercise) => {
        const { name, sets, minutes, seconds } = exercise.getRawValue();
        return { name, sets: sets!, restSeconds: restTotal(minutes, seconds) };
      }),
    })),
    week: week.controls.map((day) => (day.value ? presets.controls.indexOf(day.value) : null)),
  };
}
