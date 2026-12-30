import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MoveScrollDirective } from 'movement';
import { VoltNativeButton } from '@voltui/components';
import { LmnArrowRightIcon } from 'lumen-icons/arrow-right';
import { InstallCommand } from '../../../../shared/components/install-command/install-command';
import { SITE } from '../../../../shared/site';
import { MOVEMENT_VERSION_LABEL } from '../../../../shared/version';
import librarySize from '../../../../shared/library-size.json';
import { HeroDemo } from './hero-demo';
import { HeroFlow } from './hero-flow';

interface HeroStat {
  readonly value: string;
  readonly label: string;
}

/** The size is measured on every pull request: `scripts/measure-bundle.mjs` fails if it is not true. */
const STATS: readonly HeroStat[] = [
  { value: `${librarySize.oneDirectiveGzipKb} kB`, label: 'one directive, gzip' },
  { value: '3 engines', label: 'Chromium, Firefox, WebKit' },
  { value: '21.2 – 22', label: 'Angular, with SSR' },
];

/**
 * Full-viewport hero: the copy and a small interface animated by the library, over the
 * depth-of-field particle sphere. Both fade and lift as the page scrolls, with `moveScroll`.
 */
@Component({
  selector: 'app-hero',
  imports: [
    RouterLink,
    MoveScrollDirective,
    HeroDemo,
    HeroFlow,
    InstallCommand,
    VoltNativeButton,
    LmnArrowRightIcon,
  ],
  template: `
    <section class="home-hero relative isolate flex min-h-[100svh] flex-col overflow-hidden">
      <div class="hero-glow pointer-events-none absolute inset-0 -z-10" aria-hidden="true"></div>
      <div
        class="hero-flow-fallback pointer-events-none absolute inset-0 z-0"
        aria-hidden="true"
      ></div>
      @defer (on idle) {
        <app-hero-flow />
      }

      <div class="relative z-10 flex flex-1 items-center pt-20 pb-12 lg:pt-20 lg:pb-8">
        <!-- Copy, then the demo, then the details: that order on a phone, two columns from lg. -->
        <div
          class="mx-auto grid w-full max-w-7xl grid-cols-1 items-center gap-x-16 gap-y-8 px-4 sm:px-6 lg:grid-cols-[1.25fr_1fr] lg:gap-y-6 lg:px-8"
          [moveScroll]="{ opacity: [1, 0], y: [0, -80] }"
          [moveScrollOffset]="['0 0', '1 0']"
        >
          <div class="flex flex-col items-center text-center lg:items-start lg:text-left">
            <a class="hero-pill landing-rise mb-6" style="--i: 0" routerLink="/docs/get-started">
              <span class="hero-pill-dot" aria-hidden="true"></span>
              {{ version ? version + ' · ' : '' }}Angular 21 and 22
              <lmn-arrow-right [size]="12" ariaLabel="" />
            </a>

            <h1
              class="landing-rise font-display text-text mb-6 text-[2.6rem] leading-[1.02] font-extrabold tracking-tight text-balance sm:text-6xl xl:text-[4.4rem]"
              style="--i: 1"
            >
              Motion for Angular that follows your
              <span class="landing-sheen">state</span>.
            </h1>

            <p
              class="landing-rise text-text-muted mb-8 max-w-2xl text-base leading-relaxed sm:text-lg"
              style="--i: 2"
            >
              Start with one attribute. Coordinate enter, exit and state changes when your interface
              needs more, with native browser animations and Angular signals.
            </p>

            <div
              class="landing-rise flex w-full flex-col justify-center gap-3 sm:w-auto sm:flex-row"
              style="--i: 3"
            >
              <a voltButton size="lg" routerLink="/docs/get-started">
                Get started
                <lmn-arrow-right [size]="16" ariaLabel="" />
              </a>
              <a voltButton variant="outline" size="lg" class="hero-ghost" routerLink="/demos"
                >Explore demos</a
              >
            </div>
          </div>

          <app-hero-demo
            class="landing-rise mx-auto block w-full max-w-md lg:row-span-2"
            style="--i: 4"
          />

          <div class="flex flex-col items-center lg:items-start">
            <div class="landing-rise w-full max-w-md text-left" style="--i: 4">
              <app-install-command [interactiveScale]="false" />
            </div>

            <dl class="landing-rise hero-stats mt-8 lg:mt-5" style="--i: 5">
              @for (stat of stats; track stat.label) {
                <div>
                  <dt>{{ stat.label }}</dt>
                  <dd>{{ stat.value }}</dd>
                </div>
              }
            </dl>

            <p
              class="landing-rise text-text-muted mt-4 mb-0 flex flex-wrap items-center justify-center gap-x-2 text-sm lg:mt-2"
              style="--i: 6"
            >
              <a
                voltButton
                variant="link"
                class="text-accent"
                size="sm"
                [href]="github"
                rel="noopener noreferrer"
                >GitHub</a
              >
              <a
                voltButton
                variant="link"
                class="text-accent"
                size="sm"
                [href]="npm"
                rel="noopener noreferrer"
                >npm</a
              >
              <a
                voltButton
                variant="link"
                class="text-accent"
                size="sm"
                [href]="stackblitz"
                rel="noopener noreferrer"
                >Open in StackBlitz</a
              >
              <span>MIT licensed</span>
            </p>
          </div>
        </div>
      </div>
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Hero {
  protected readonly stats = STATS;
  protected readonly github = SITE.github;
  protected readonly npm = SITE.npm;
  protected readonly stackblitz = SITE.stackblitz;
  protected readonly version = MOVEMENT_VERSION_LABEL;
}
