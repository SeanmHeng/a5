import { Component, input } from '@angular/core';

/** A paper panel held to the page by a strip of Scotch tape. */
@Component({
  selector: 'app-paper-card',
  template: `<ng-content />`,
  host: {
    '[attr.data-kind]': 'kind()',
    '[style.--tilt]': 'tilt() + "deg"',
    '[style.--tape-x]': 'tapeX() + "%"',
    '[style.--tape-img]': '"url(/assets/tape/tape-" + tape() + ".svg)"',
  },
  styles: `
    :host {
      display: block;
      position: relative;
      margin: 1.5rem 0;
      padding: 1.25rem 1rem 1rem;
      background: var(--card);
      border: 3px solid var(--ink);
      box-shadow: 0.25rem 0.25rem 0 var(--ink);
    }
    /* Cut-paper frames: 9-slice images in place of the plain border. */
    :host([data-kind='index']) {
      border: solid;
      border-width: 40px 16px 20px;
      border-image: url(/assets/paper/index-card.svg) 40 16 20 fill stretch round;
      box-shadow: none;
      background: none;
      padding: 0 0.25rem;
    }
    :host([data-kind='panel']) {
      border: solid;
      border-width: 24px;
      border-image: url(/assets/cardboard/frame-panel.svg) 24 fill round;
      box-shadow: none;
      background: none;
      padding: 0 0.25rem;
    }
    :host([data-kind='graph']) {
      border: solid;
      border-width: 24px;
      border-image: url(/assets/paper/graph-paper-scrap.svg) 24 fill round;
      box-shadow: none;
      background: none;
      padding: 0 0.25rem;
    }
    /* Decoration only: it sits on the border, above the padding, and takes no clicks. */
    :host::before {
      content: '';
      position: absolute;
      top: -0.8rem;
      left: var(--tape-x, 50%);
      width: 6rem;
      height: 1.6rem; /* tape SVGs are 120 × 32 */
      translate: -50% 0;
      rotate: var(--tilt, -3deg);
      background: var(--tape-img) center / 100% 100% no-repeat;
      pointer-events: none;
    }
  `,
})
export class PaperCard {
  /** paper (default), index card, heavy cardboard panel, or graph-paper scrap. */
  readonly kind = input<'paper' | 'index' | 'panel' | 'graph'>('paper');
  /** Tape angle in degrees, −6 to 6. */
  readonly tilt = input(-3);
  /** Tape position along the top edge, as a percentage. */
  readonly tapeX = input(50);
  /** Which tape strip to use, from `public/assets/tape/`: 1 to 4. */
  readonly tape = input<1 | 2 | 3 | 4>(1);
}
