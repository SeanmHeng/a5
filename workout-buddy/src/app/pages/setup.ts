import { sceneStyle } from './scene';
import { StickyNote } from '../sticky-note/sticky-note';
import { PaperCard } from '../paper-card/paper-card';
import { Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { BuddyPortrait } from '../buddy-portrait/buddy-portrait';
import { BUDDIES } from '../data/buddies';
import { today } from '../data/dates';
import { Unit } from '../data/models';
import { PlayerStore } from '../data/player-store';
import { PresetLibrary } from '../setup/preset-library';
import { setupChoices, setupForm } from '../setup/setup-form';
import { WeekPlanner } from '../setup/week-planner';

const UNITS: Unit[] = ['lb', 'kg'];

@Component({
  selector: 'app-setup-page',
  host: { '[attr.style]': 'scene' },
  imports: [BuddyPortrait, PaperCard, PresetLibrary, ReactiveFormsModule, WeekPlanner, StickyNote],
  templateUrl: './setup.html',
  styleUrl: './setup.scss',
})
export class SetupPage {
  protected readonly scene = sceneStyle('setup');
  private readonly players = inject(PlayerStore);
  private readonly router = inject(Router);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly buddies = BUDDIES;
  protected readonly units = UNITS;
  protected readonly form = setupForm();
  protected readonly presets = this.form.controls.presets;
  protected readonly week = this.form.controls.week;

  private readonly library = viewChild.required(PresetLibrary);

  protected readonly showErrors = signal(false);
  protected readonly busy = signal(false);
  protected readonly failed = signal(false);

  protected async save(): Promise<void> {
    if (this.busy()) return;
    if (this.form.invalid) {
      this.showErrors.set(true);
      this.library().revealFirstError(this.host.nativeElement);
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
}
