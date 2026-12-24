import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MoveInViewDirective } from 'movement';
import { VoltBadge, VoltNativeButton } from '@voltui/components';
import { LmnArrowRightIcon } from 'lumen-icons/arrow-right';

/** Templates live on the home page, not the navbar: the last card of "What you can build". */
@Component({
  selector: 'app-home-templates',
  imports: [RouterLink, MoveInViewDirective, VoltBadge, VoltNativeButton, LmnArrowRightIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <article
      id="templates"
      class="landing-card border-border bg-surface mt-4 flex scroll-mt-20 flex-col justify-between gap-6 rounded-[22px] border p-6 sm:p-8 md:flex-row md:items-center"
      moveInView="fade-up"
    >
      <div class="max-w-2xl">
        <h3 class="font-display text-text m-0 mb-3 text-2xl font-bold tracking-tight">
          Start from a template
        </h3>
        <p class="text-text-muted m-0 mb-4 leading-relaxed">
          A complete product landing with the motion already wired in: hero, feature grid, steps and
          a call to action. Every section shows its code to copy.
        </p>
        <div class="flex flex-wrap gap-2">
          @for (tag of tags; track tag) {
            <volt-badge variant="secondary">{{ tag }}</volt-badge>
          }
        </div>
      </div>
      <a voltButton class="shrink-0 self-start md:self-center" routerLink="/templates">
        Preview template
        <lmn-arrow-right [size]="14" ariaLabel="" />
      </a>
    </article>
  `,
})
export class HomeTemplates {
  protected readonly tags = ['Angular Movement', 'Volt UI', 'Lumen icons'] as const;
}
