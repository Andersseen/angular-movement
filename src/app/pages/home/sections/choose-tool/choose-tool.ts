import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MoveHoverDirective, MoveInViewDirective, MoveStaggerDirective } from 'movement';
import {
  VoltBadge,
  VoltCard,
  VoltCardContent,
  VoltCardDescription,
  VoltCardHeader,
  VoltCardTitle,
  VoltNativeButton,
} from '@voltui/components';
import { LmnCheckIcon } from 'lumen-icons/check';
import { SpotlightDirective } from '../../../../shared/spotlight/spotlight.directive';

interface Tool {
  name: string;
  when: string;
  points: string[];
  highlight: boolean;
}

/** The honest comparison that closes "Built for state". */
@Component({
  selector: 'app-choose-tool',
  imports: [
    RouterLink,
    MoveHoverDirective,
    MoveInViewDirective,
    MoveStaggerDirective,
    SpotlightDirective,
    VoltBadge,
    VoltCard,
    VoltCardHeader,
    VoltCardTitle,
    VoltCardDescription,
    VoltCardContent,
    VoltNativeButton,
    LmnCheckIcon,
  ],
  template: `
    <div class="border-border mt-16 border-t pt-12">
      <div class="mb-8 max-w-2xl" moveInView="fade-up">
        <h3 class="font-display text-text mb-3 text-2xl font-bold tracking-tight">
          Use the simplest tool that works
        </h3>
        <p class="text-text-muted m-0 leading-relaxed">
          Movement is not a replacement for CSS or for Angular's own
          <code>animate.enter</code> / <code>animate.leave</code>. It adds value when motion has to
          react to state and be coordinated.
        </p>
      </div>

      <div
        moveStagger
        moveStaggerStep="90ms"
        class="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-4"
      >
        @for (tool of tools; track tool.name) {
          <!-- Reveal on the wrapper, lift on the card; the featured column wears a moving border. -->
          <div moveInView="fade-up" class="h-full" [class.tool-featured]="tool.highlight">
            <volt-card
              appSpotlight
              class="landing-card tool-card h-full"
              [moveWhileHover]="{ y: [0, -6] }"
            >
              <volt-card-header>
                <div class="flex items-start justify-between gap-2">
                  <volt-card-title>{{ tool.name }}</volt-card-title>
                  @if (tool.highlight) {
                    <volt-badge class="shrink-0 whitespace-nowrap">State-driven</volt-badge>
                  }
                </div>
                <volt-card-description>{{ tool.when }}</volt-card-description>
              </volt-card-header>
              <volt-card-content>
                <ul class="text-text-muted m-0 flex list-none flex-col gap-2 p-0 text-sm">
                  @for (point of tool.points; track point) {
                    <li class="flex gap-2">
                      <lmn-check class="text-accent mt-0.5 shrink-0" [size]="16" ariaLabel="" />
                      <span>{{ point }}</span>
                    </li>
                  }
                </ul>
              </volt-card-content>
            </volt-card>
          </div>
        }
      </div>

      <p class="mt-6 mb-0" moveInView="fade-up">
        <a voltButton variant="link" class="text-accent" routerLink="/docs/choose-a-tool"
          >Full comparison and decision guide →</a
        >
      </p>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChooseTool {
  protected readonly tools: Tool[] = [
    {
      name: 'CSS',
      when: 'Hover colours, simple transitions, loaders',
      points: [
        'Zero JavaScript, runs before hydration',
        'Best for state that already lives in a class or pseudo-class',
        'No coordination with element lifetime',
      ],
      highlight: false,
    },
    {
      name: 'animate.enter / animate.leave',
      when: 'Enter and leave of elements, Angular 20.2+',
      points: [
        'Built into Angular, nothing to install',
        'Applies CSS classes while a node enters or leaves',
        'Ideal when each element has its own self-contained enter/leave',
      ],
      highlight: false,
    },
    {
      name: 'Angular Movement',
      when: 'Motion driven by state and coordinated across elements',
      points: [
        'Reactive state-to-state transitions, variants and stagger',
        'Keyed-list presence, springs, scroll-linked and SVG motion',
        'Signals-based values, imperative MoveAnimator, SSR-safe',
      ],
      highlight: true,
    },
    {
      name: 'Raw WAAPI',
      when: 'One-off, fully custom effects',
      points: [
        'element.animate() directly, maximal control',
        'You own cancellation, reduced motion and cleanup',
        'Fine for a single isolated effect',
      ],
      highlight: false,
    },
  ];
}
