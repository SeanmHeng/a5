import { Component, input } from '@angular/core';
import { BuddyId } from '../data/models';

/** Placeholder portrait in a lifting pose, until the shared sprite is drawn. */
@Component({
  selector: 'app-buddy-portrait',
  host: { '[class.second]': "buddy() === 'buddy-2'" },
  template: `
    <svg viewBox="0 0 60 70" aria-hidden="true">
      <path class="line" d="M6 10H54M6 3V17M54 3V17M15 10L24 36M45 10L36 36" />
      <path class="line" d="M26 52L20 68M34 52L40 68" />
      <rect class="body" x="21" y="33" width="18" height="21" rx="6" />
      <circle class="body" cx="30" cy="22" r="10" />
      @if (buddy() === 'buddy-2') {
        <path class="band" d="M20 19H40" />
      }
    </svg>
  `,
  styles: `
    :host {
      display: block;
      --body: #f2b880;
    }

    :host(.second) {
      --body: #9cc5e8;
    }

    svg {
      display: block;
      width: 100%;
      max-width: 7rem;
      margin: 0 auto 0.5rem;
    }

    .line,
    .body,
    .band {
      fill: none;
      stroke: #222;
      stroke-width: 3;
    }

    .body {
      fill: var(--body);
    }

    .band {
      stroke: #a40000;
      stroke-width: 4;
    }
  `,
})
export class BuddyPortrait {
  readonly buddy = input.required<BuddyId>();
}
