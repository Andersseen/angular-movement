// #region doqs:recipe-toasts
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { MoveEnterDirective, MoveLeaveDirective, MovePresenceForDirective } from 'angular-movement';

interface Toast {
  readonly id: number;
  readonly text: string;
}

@Component({
  selector: 'app-toasts-recipe',
  imports: [MovePresenceForDirective, MoveEnterDirective, MoveLeaveDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './toasts.css',
  template: `
    <button #save type="button" class="button" (click)="show('Changes saved')">Save</button>

    <!-- Always in the page: a screen reader only announces what is added to a region it knows. -->
    <div
      class="toasts"
      role="status"
      (mouseenter)="pause()"
      (mouseleave)="resume()"
      (focusin)="pause()"
      (focusout)="resume()"
    >
      <div
        *movePresenceFor="let toast of toasts(); trackBy: byId"
        class="toast"
        moveEnter="fade-up"
        moveLeave="fade-right"
        moveDuration="220ms"
      >
        {{ toast.text }}
        <button
          type="button"
          class="button"
          [attr.aria-label]="'Dismiss: ' + toast.text"
          (click)="dismiss(toast.id); save.focus()"
        >
          ✕
        </button>
      </div>
    </div>
  `,
})
export class ToastsRecipe {
  protected readonly toasts = signal<readonly Toast[]>([]);
  protected readonly byId = (_: number, toast: Toast) => toast.id;
  readonly #timers = new Map<number, ReturnType<typeof setTimeout>>();
  #lastId = 0;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.pause());
  }

  protected show(text: string): void {
    const toast = { id: ++this.#lastId, text };
    // Three at most: the oldest leaves when a fourth arrives.
    this.toasts.update((toasts) => [...toasts.slice(-2), toast]);
    this.#startTimer(toast.id);
  }

  protected dismiss(id: number): void {
    clearTimeout(this.#timers.get(id));
    this.#timers.delete(id);
    this.toasts.update((toasts) => toasts.filter((toast) => toast.id !== id));
  }

  /** Nothing disappears while the reader is on it. */
  protected pause(): void {
    this.#timers.forEach((timer) => clearTimeout(timer));
    this.#timers.clear();
  }

  protected resume(): void {
    for (const { id } of this.toasts()) this.#startTimer(id);
  }

  #startTimer(id: number): void {
    clearTimeout(this.#timers.get(id));
    this.#timers.set(
      id,
      setTimeout(() => this.dismiss(id), 5000),
    );
  }
}
// #endregion doqs:recipe-toasts
