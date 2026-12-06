import { Component, input } from '@angular/core';

/** A sticky note on any block element: `<p stickyNote="pink" role="alert">`. */
@Component({
  selector: '[stickyNote]',
  template: `<ng-content />`,
  host: { '[attr.data-color]': 'color() || "yellow"', '[style.--tilt]': 'tilt() + "deg"' },
  styles: `
    :host {
      display: block;
      position: relative;
      margin: 1.25rem 0 0.75rem;
      padding: 0.9rem 0.9rem 1rem;
      background: var(--note-yellow);
      color: var(--ink);
      rotate: var(--tilt, 1deg);
      box-shadow: 0.2rem 0.25rem 0 var(--ink-soft);
    }
    :host([data-color='pink']) {
      background: var(--note-pink);
    }
    :host([data-color='blue']) {
      background: var(--note-blue);
    }
    :host([data-color='green']) {
      background: var(--note-green);
    }
    /* Decoration only: a tape strip on top and a darker wedge for the curled corner. */
    :host::before {
      content: '';
      position: absolute;
      top: -0.7rem;
      left: 50%;
      width: 3.5rem;
      height: 1.1rem;
      translate: -50% 0;
      background: url(/assets/tape/tape-2.svg) center / 100% 100% no-repeat;
      pointer-events: none;
    }
    :host::after {
      content: '';
      position: absolute;
      right: 0;
      bottom: 0;
      width: 1rem;
      height: 1rem;
      background: linear-gradient(to top left, rgb(31 26 23 / 0.3) 50%, transparent 50%);
      pointer-events: none;
    }
  `,
})
export class StickyNote {
  /** yellow (default), pink, blue or green. */
  readonly color = input<'yellow' | 'pink' | 'blue' | 'green' | ''>('', { alias: 'stickyNote' });
  /** Degrees. Keep 0 for a note that holds an input. */
  readonly tilt = input(1);
}
