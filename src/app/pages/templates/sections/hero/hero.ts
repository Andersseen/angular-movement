import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MoveEnterDirective, MoveStaggerDirective } from 'movement';
import { VoltBadge, VoltNativeButton } from '@voltui/components';
import { LmnArrowRightIcon } from 'lumen-icons/arrow-right';
import { LmnSparklesIcon } from 'lumen-icons/sparkles';
import { TemplateLivePreview } from './live-preview';

@Component({
  selector: 'app-template-hero',
  imports: [
    MoveEnterDirective,
    MoveStaggerDirective,
    RouterLink,
    VoltBadge,
    VoltNativeButton,
    LmnSparklesIcon,
    LmnArrowRightIcon,
    TemplateLivePreview,
  ],
  template: `
    <section
      class="mx-auto grid max-w-7xl gap-12 px-4 py-16 sm:px-6 lg:grid-cols-[1fr_0.95fr] lg:px-8 lg:py-24"
    >
      <div class="flex flex-col justify-center">
        <div moveStagger moveStaggerStep="90ms" class="space-y-8">
          <volt-badge moveEnter="fade-up" variant="secondary" class="w-fit">
            <span class="inline-flex items-center gap-2">
              <lmn-sparkles tone="primary" [size]="14" [animate]="true" ariaLabel="Spark" />
              Landing template
            </span>
          </volt-badge>

          <div moveEnter="fade-up" class="max-w-3xl space-y-6">
            <h1
              class="font-display text-5xl leading-[1.02] font-extrabold tracking-[-0.04em] text-balance md:text-7xl"
            >
              Launch polished Angular pages with motion built in.
            </h1>
            <p class="text-text-muted max-w-2xl text-lg leading-8 md:text-xl">
              A complete landing pattern using Angular Movement, VoltUI components, and Lumen icons.
              Fast to compose, calm to maintain, and lively where it matters.
            </p>
          </div>

          <div moveEnter="fade-up" class="flex flex-col gap-3 sm:flex-row">
            <a voltButton size="lg" routerLink="/docs/get-started">
              Start from docs
              <lmn-arrow-right [size]="16" ariaLabel="" />
            </a>
            <a voltButton variant="outline" size="lg" routerLink="/demos">Browse demos</a>
          </div>

          <div moveEnter="fade-up" class="grid max-w-xl grid-cols-3 gap-4 pt-2 text-sm">
            <div>
              <strong class="text-text block text-2xl">4</strong>
              <span class="text-text-muted">sections</span>
            </div>
            <div>
              <strong class="text-text block text-2xl">3</strong>
              <span class="text-text-muted">libraries</span>
            </div>
            <div>
              <strong class="text-text block text-2xl">0</strong>
              <span class="text-text-muted">animation setup</span>
            </div>
          </div>
        </div>
      </div>

      <div moveEnter="fade-left" moveDelay="160ms" class="relative lg:min-h-[620px]">
        <app-template-live-preview />
      </div>
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TemplateHero {}
