// #region doqs:recipe-dialog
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
  selector: 'app-dialog-recipe',
  imports: [MovePresenceDirective, MoveEnterDirective, MoveLeaveDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './dialog.css',
  host: { '(click)': 'closeOutside($event)' },
  template: `
    <button type="button" class="button" (click)="open.set(true)">Delete project</button>

    <!-- The dialog is the dimmed layer; the panel inside it is what the reader sees as the dialog. -->
    <dialog
      #dialog
      *movePresence="open()"
      class="overlay"
      aria-labelledby="dialog-title"
      aria-describedby="dialog-text"
      [moveEnter]="{ opacity: [0, 1] }"
      [moveLeave]="{ opacity: [1, 0] }"
      moveDuration="200ms"
      (close)="open.set(false)"
    >
      <form method="dialog" class="panel" moveEnter="fade-up" moveLeave="fade-down">
        <h2 id="dialog-title">Delete this project?</h2>
        <p id="dialog-text">Its 12 files are deleted too. This cannot be undone.</p>
        <div class="actions">
          <button class="button" autofocus>Cancel</button>
          <button class="button danger">Delete</button>
        </div>
      </form>
    </dialog>
  `,
})
export class DialogRecipe {
  protected readonly open = signal(false);
  protected readonly dialog = viewChild<ElementRef<HTMLDialogElement>>('dialog');

  constructor() {
    // `showModal` keeps the focus inside, closes with Escape and gives the focus back on close.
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
// #endregion doqs:recipe-dialog
