// #region doqs:recipe-drawer
import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  signal,
  viewChild,
} from '@angular/core';
import { MoveEnterDirective, MoveLeaveDirective, MovePresenceDirective } from 'angular-movement';

@Component({
  selector: 'app-drawer-recipe',
  imports: [MovePresenceDirective, MoveEnterDirective, MoveLeaveDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './drawer.css',
  host: { '(click)': 'closeOutside($event)' },
  template: `
    <button type="button" class="button" (click)="open.set(true)">Filters</button>

    <dialog
      #dialog
      *movePresence="open()"
      class="overlay"
      aria-labelledby="drawer-title"
      [moveEnter]="{ opacity: [0, 1] }"
      [moveLeave]="{ opacity: [1, 0] }"
      moveDuration="260ms"
      (close)="open.set(false)"
    >
      <form
        method="dialog"
        class="drawer"
        [moveEnter]="{ x: ['100%', '0%'] }"
        [moveLeave]="{ x: ['0%', '100%'] }"
        moveDuration="260ms"
      >
        <header>
          <h2 id="drawer-title">Filters</h2>
          <button class="button" aria-label="Close filters">✕</button>
        </header>
        <label><input type="checkbox" checked /> Paid</label>
        <label><input type="checkbox" /> Shipped</label>
        <label><input type="checkbox" /> Refunded</label>
        <button class="button primary">Show 24 orders</button>
      </form>
    </dialog>
  `,
})
export class DrawerRecipe {
  protected readonly open = signal(false);
  protected readonly dialog = viewChild<ElementRef<HTMLDialogElement>>('dialog');

  constructor() {
    afterRenderEffect(() => {
      const dialog = this.dialog()?.nativeElement;
      if (this.open() && dialog && !dialog.open) dialog.showModal();
    });
  }

  /** The dimmed layer is the dialog element itself; a click inside the panel has another target. */
  protected closeOutside(event: MouseEvent): void {
    if (event.target === this.dialog()?.nativeElement) this.dialog()?.nativeElement.close();
  }
}
// #endregion doqs:recipe-drawer
