// #region doqs:recipe-accordion
import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import {
  type MoveKeyframes,
  MoveEnterDirective,
  MoveLeaveDirective,
  MovePresenceDirective,
} from 'angular-movement';

@Component({
  selector: 'app-accordion-recipe',
  imports: [MovePresenceDirective, MoveEnterDirective, MoveLeaveDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './accordion.css',
  template: `
    @for (item of items; track item.id) {
      <section>
        <h2>
          <button
            type="button"
            [id]="item.id + '-button'"
            [attr.aria-expanded]="opened() === item.id"
            [attr.aria-controls]="opened() === item.id ? item.id : null"
            (click)="toggle(item.id)"
          >
            {{ item.question }}
          </button>
        </h2>
        <div
          *movePresence="opened() === item.id"
          class="content"
          role="region"
          [id]="item.id"
          [attr.aria-labelledby]="item.id + '-button'"
          [moveEnter]="expand"
          [moveLeave]="collapse"
          moveDuration="240ms"
        >
          <!-- The row grows from 0fr to 1fr: no height to measure, and long text still fits. -->
          <div class="clip">
            <p>{{ item.answer }}</p>
          </div>
        </div>
      </section>
    }
  `,
})
export class AccordionRecipe {
  protected readonly items = [
    {
      id: 'refunds',
      question: 'Can I get a refund?',
      answer: 'Yes, within 30 days of the purchase and without giving a reason.',
    },
    {
      id: 'team',
      question: 'Can I share it with my team?',
      answer: 'One licence covers up to five people who work on the same project.',
    },
    {
      id: 'updates',
      question: 'Are updates included?',
      answer: 'All of them, for as long as the product exists.',
    },
  ] as const;
  protected readonly opened = signal<string | null>('refunds');

  protected readonly expand: MoveKeyframes = {
    gridTemplateRows: ['0fr', '1fr'],
    opacity: [0, 1],
  };
  protected readonly collapse: MoveKeyframes = {
    gridTemplateRows: ['1fr', '0fr'],
    opacity: [1, 0],
  };

  protected toggle(id: string): void {
    this.opened.update((opened) => (opened === id ? null : id));
  }
}
// #endregion doqs:recipe-accordion
