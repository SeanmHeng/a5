import { Component } from '@angular/core';

/** A rough ink stamp on an inline element: `<strong stampBadge>Equipped</strong>`. The text stays real text. */
@Component({
  selector: '[stampBadge]',
  template: `<ng-content />`,
  styles: `
    :host {
      display: inline-block;
      padding: 0.1rem 0.6rem;
      border: 3px double var(--stamp);
      color: var(--stamp);
      font-family: var(--hand);
      font-weight: bold;
      text-transform: uppercase;
      rotate: -4deg;
      mask: url(/assets/stamps/stamp-grunge-mask.svg) 0 0 / 128px;
    }
  `,
})
export class StampBadge {}
