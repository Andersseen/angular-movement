import { NgComponentOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  Directive,
  signal,
  Type,
} from '@angular/core';
import {
  MoveEnterDirective,
  MoveHoverDirective,
  MoveInViewDirective,
  MoveLoopDirective,
  MovePresenceDirective,
  MovePresenceForDirective,
  MoveScrollDirective,
  MoveStaggerDirective,
  MoveTapDirective,
  MoveTextDirective,
  MoveVariantsDirective,
  moveSpringValue,
  moveTransform,
  moveValue,
} from 'angular-movement';

/** Behaviour composed by the application, the way the docs recommend. */
@Directive({
  selector: '[appPressable]',
  hostDirectives: [MoveHoverDirective, MoveTapDirective],
})
export class Pressable {}

/** Created and destroyed by the application while its own entrance and loop are running. */
@Component({
  selector: 'app-toast',
  imports: [MoveEnterDirective, MoveLoopDirective, MoveTextDirective],
  template: `
    <div data-testid="toast" moveEnter="fade-up">
      <strong moveText>Saved to your list</strong>
      <i [moveLoop]="'pulse'">●</i>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Toast {}

/**
 * A lazy, prerendered route that looks like an ordinary product page and combines the stable
 * directives on one screen: hydration, client navigation and teardown all have to survive it.
 */
@Component({
  selector: 'app-catalog',
  imports: [
    MoveEnterDirective,
    MoveInViewDirective,
    MoveLoopDirective,
    MovePresenceDirective,
    MovePresenceForDirective,
    MoveScrollDirective,
    MoveStaggerDirective,
    MoveTextDirective,
    MoveVariantsDirective,
    NgComponentOutlet,
    Pressable,
  ],
  template: `
    <section data-testid="catalog" #page="moveScroll" [moveScroll]="{ opacity: [1, 1] }">
      <h2 data-testid="cat-title" moveText>Autumn catalog</h2>
      <p data-testid="cat-intro" moveText="fade-up" moveTextSplit="words" aria-label="Introduction">
        Everything ships tomorrow
      </p>
      <progress [value]="page.progress()" aria-label="Read"></progress>
      <span aria-hidden="true" [moveLoop]="'pulse'">●</span>

      <ul moveStagger moveStaggerStep="20ms">
        <li
          *movePresenceFor="let item of visible(); trackBy: byId"
          data-testid="cat-item"
          moveInView="fade-up"
          moveDuration="120ms"
        >
          {{ item.label }}
          <button appPressable [attr.data-testid]="'cat-pick-' + item.id" (click)="pick(item.id)">
            Pick {{ item.label }}
          </button>
        </li>
      </ul>
      <button data-testid="cat-filter" (click)="filtered.set(!filtered())">Filter</button>
      <button data-testid="cat-toast" (click)="toast.set(toast() ? null : toastType)">Toast</button>

      <div
        [moveVariants]="variants"
        [moveVariant]="picked() ? 'on' : 'off'"
        data-testid="cat-badge"
      >
        {{ picked() || 'nothing' }}
      </div>
      <div data-testid="cat-meter" [style.width]="width()">{{ level() }}</div>
      <aside *movePresence="picked() > 0" data-testid="cat-aside" moveEnter="fade-up">Picked</aside>
      <ng-container *ngComponentOutlet="toast()" />
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Catalog {
  protected readonly items = [1, 2, 3, 4].map((id) => ({ id, label: `Item ${id}` }));
  protected readonly filtered = signal(false);
  protected readonly visible = computed(() =>
    this.filtered() ? this.items.filter((item) => item.id % 2 === 0) : this.items,
  );
  protected readonly byId = (_: number, item: { id: number }) => item.id;
  protected readonly picked = signal(0);
  protected readonly toastType: Type<unknown> = Toast;
  protected readonly toast = signal<Type<unknown> | null>(null);
  protected readonly variants = { on: { scale: 1.1 }, off: { scale: 1 } };

  readonly #target = moveValue(0);
  readonly #spring = moveSpringValue(this.#target, { stiffness: 400, damping: 40 });
  protected readonly level = computed(() => Math.round(this.#spring()));
  protected readonly width = moveTransform(this.#spring, [0, 4], ['0.5rem', '+4rem']);

  protected pick(id: number): void {
    this.picked.set(id);
    this.#target.set(id);
  }
}
