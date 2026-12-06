import {
  CdkDrag,
  CdkDragDrop,
  CdkDragPlaceholder,
  CdkDropList,
  CdkDropListGroup,
} from '@angular/cdk/drag-drop';
import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { DayControl, PresetForm, presetLabel } from './setup-form';

export const DAY_NAMES = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
];

/** Places presets on the days of a week, by dragging a tag or with each day's select. */
@Component({
  selector: 'app-week-planner',
  imports: [CdkDrag, CdkDragPlaceholder, CdkDropList, CdkDropListGroup, ReactiveFormsModule],
  templateUrl: './week-planner.html',
  styleUrl: './week-planner.scss',
  host: { role: 'group' },
  // The form objects change in place, so check whenever the page does.
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class WeekPlanner {
  readonly presets = input.required<PresetForm[]>();
  /** Seven controls, Monday first. */
  readonly week = input.required<DayControl[]>();
  /** No day has a preset, and the player has tried to save. */
  readonly invalid = input(false);

  protected readonly dayNames = DAY_NAMES;
  protected readonly label = presetLabel;

  /** Dropping on a filled day replaces it. A tag let go outside a day changes nothing. */
  drop(event: CdkDragDrop<unknown, unknown, PresetForm>, day: DayControl): void {
    if (event.isPointerOverContainer) day.setValue(event.item.data);
  }
}
