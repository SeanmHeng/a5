import { booleanAttribute, Component, computed, input } from '@angular/core';
import { BuddyId } from '../data/models';

export type Pose = 'idle' | 'lift' | 'seated' | 'celebrate';

/** One held frame. `bar` is where the barbell sits: in the hands, on the floor, or not shown. */
interface Frame {
  dy: number;
  arms: 'down' | 'up' | 'bar';
  bar?: 'up' | 'chest' | 'mid' | 'floor';
  sit?: boolean;
}

// Reduced motion shows frame 1 only, so each pose puts its key frame first (lift: bar overhead).
const POSES: Record<Pose, Frame[]> = {
  idle: [
    { dy: 0, arms: 'down' },
    { dy: -1, arms: 'down' },
  ],
  lift: [
    { dy: 0, arms: 'bar', bar: 'up' },
    { dy: 1, arms: 'bar', bar: 'chest' },
    { dy: 0, arms: 'bar', bar: 'mid' },
  ],
  seated: [{ dy: 6, arms: 'down', bar: 'floor', sit: true }],
  celebrate: [
    { dy: 0, arms: 'up' },
    { dy: -6, arms: 'up' },
  ],
};

/** Barbell centre heights per buddy, in the 100 × 100 frame. */
const BAR = {
  'buddy-1': { up: 26, mid: 46, chest: 66, floor: 88 },
  'buddy-2': { up: 10, mid: 36, chest: 58, floor: 88 },
};

/** Shoulder points: arms are drawn from here to the hands. */
const SHOULDERS = { 'buddy-1': [32, 60, 68, 60], 'buddy-2': [43, 55, 57, 55] };

/**
 * A buddy in one pose: origami monster frames on a strip that `steps()` through, like a sprite
 * sheet. Decorative: the page labels the state in text.
 */
@Component({
  selector: 'app-buddy-sprite',
  host: { '[class.second]': "buddy() === 'buddy-2'", '[class.still]': 'still()' },
  template: `
    <svg viewBox="0 0 100 100" aria-hidden="true">
      <g class="strip" [style.--n]="frames().length">
        @for (f of frames(); track $index) {
          <g [attr.transform]="'translate(' + $index * 100 + ' ' + f.dy + ')'">
            @if (f.bar === 'floor') {
              <image
                href="/assets/props/barbell.svg"
                x="14"
                width="72"
                height="22"
                [attr.y]="bar().floor - 11 - f.dy"
              />
            }
            @if (buddy() === 'buddy-1') {
              <!-- Crumple: a folded paper box with one huge eye. -->
              @if (f.sit) {
                <path class="ink" d="M36 84H24M64 84H76" />
              } @else {
                <path class="ink" d="M38 84L36 92M62 84L64 92" />
              }
              <polygon class="light" points="30,50 40,37 50,42" />
              <polygon class="dark" points="50,42 60,37 70,50" />
              <polygon class="light" points="30,50 50,42 50,86 30,80" />
              <polygon class="dark" points="50,42 70,50 70,80 50,86" />
              <path class="fold" d="M50 42V86M30 50L50 58L70 50" />
              <circle cx="50" cy="60" r="9" fill="#fff" class="edge" />
              <circle cx="51" cy="61" r="3.5" fill="#1f1a17" />
              @if (f.sit) {
                <path d="M41 58A9 9 0 0 1 59 58Z" class="dark edge" />
              }
              <path class="fold" d="M40 74L50 78L60 74" />
            } @else {
              <!-- Pleat: a tall paper crane with a fan crest and wing-arms. -->
              @if (f.sit) {
                <polygon class="dark" points="38,80 62,80 50,86" />
              } @else {
                <path class="ink" d="M47 80L44 92M53 80L56 92" />
              }
              <polygon class="light" points="40,55 50,47 50,82" />
              <polygon class="dark" points="50,47 60,55 50,82" />
              <polygon class="light" points="47,49 53,49 57,27 52,27" />
              <polygon class="light" points="49,8 45,18 51,21" />
              <polygon class="dark" points="57,10 51,21 55,22" />
              <polygon class="light" points="42,15 47,22 50,20" />
              <polygon class="dark" points="49,20 65,26 52,31" />
              <path class="fold" d="M50 47V82M54 27L50 49" />
              <circle cx="56" cy="25" r="2" fill="#1f1a17" />
            }
            <path class="arm" [attr.d]="arm(f)" />
            @if (f.bar && f.bar !== 'floor') {
              <image
                href="/assets/props/barbell.svg"
                x="8"
                width="84"
                height="25"
                [attr.y]="bar()[f.bar] - 12.5"
              />
            }
          </g>
        }
      </g>
      @if (lantern()) {
        <image
          class="lantern"
          href="/assets/props/lantern-1.svg"
          x="76"
          y="0"
          width="24"
          height="32"
        />
        <image
          class="lantern sway"
          href="/assets/props/lantern-2.svg"
          x="76"
          y="0"
          width="24"
          height="32"
        />
      }
    </svg>
  `,
  styles: `
    :host {
      display: block;
      --fold-light: #f4a340;
      --fold-dark: #d07a1f;
    }

    :host(.second) {
      --fold-light: #7fb6e6;
      --fold-dark: #3f7fbf;
    }

    svg {
      display: block;
      width: 100%;
      max-width: 7rem;
      margin: 0 auto 0.5rem;
      /* A white die-cut edge, then a hard paper shadow. */
      filter: drop-shadow(1.5px 0 0 #fff) drop-shadow(-1.5px 0 0 #fff) drop-shadow(0 1.5px 0 #fff)
        drop-shadow(0 -1.5px 0 #fff) drop-shadow(2px 2px 0 #1f1a1766);
    }

    .strip {
      animation: frames calc(var(--n) * 400ms) steps(var(--n)) infinite;
    }

    :host(.still) .strip {
      animation: none;
    }

    @keyframes frames {
      to {
        translate: calc(var(--n) * -100px) 0;
      }
    }

    .light,
    .dark,
    .edge {
      stroke: #1f1a17;
      stroke-width: 2.5;
      stroke-linejoin: round;
    }

    .light {
      fill: var(--fold-light);
    }

    .dark {
      fill: var(--fold-dark);
    }

    .fold {
      fill: none;
      stroke: #1f1a17;
      stroke-width: 1;
    }

    .ink,
    .arm {
      fill: none;
      stroke: #1f1a17;
      stroke-width: 4;
      stroke-linecap: round;
      stroke-linejoin: round;
    }

    /* The lantern's second frame shows for half of each 800 ms sway. */
    .sway {
      opacity: 0;
      animation: sway 800ms steps(1, end) infinite;
    }

    @keyframes sway {
      50% {
        opacity: 1;
      }
    }
  `,
})
export class BuddySprite {
  readonly buddy = input.required<BuddyId>();
  readonly pose = input<Pose>('idle');
  /** Shows the owned lantern beside the buddy. */
  readonly lantern = input(false);
  /** Holds frame 1, for portraits. */
  readonly still = input(false, { transform: booleanAttribute });

  protected readonly frames = computed(() => POSES[this.pose()]);
  protected readonly bar = computed(() => BAR[this.buddy()]);

  /** Both arms: shoulder to hand, with the hands on the bar ends, raised, or hanging. */
  protected arm(f: Frame): string {
    const [lx, ly, rx, ry] = SHOULDERS[this.buddy()];
    const y = f.arms === 'bar' && f.bar ? this.bar()[f.bar] : f.arms === 'up' ? ly - 26 : ly + 12;
    const reach = f.arms === 'down' ? 6 : 12;
    return `M${lx} ${ly}L${lx - reach} ${y}M${rx} ${ry}L${rx + reach} ${y}`;
  }
}
