// #region doqs:recipe-list
import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import {
  type MoveKeyframes,
  MoveEnterDirective,
  MoveLeaveDirective,
  MovePresenceForDirective,
} from 'angular-movement';

interface Task {
  readonly id: number;
  readonly name: string;
}

@Component({
  selector: 'app-list-recipe',
  imports: [MovePresenceForDirective, MoveEnterDirective, MoveLeaveDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './list.css',
  template: `
    <form (submit)="add($event, name)">
      <input #name aria-label="New task" placeholder="New task" />
      <button class="button">Add</button>
    </form>

    <ul #list>
      <li
        *movePresenceFor="let task of tasks(); trackBy: byId"
        [moveEnter]="grow"
        [moveLeave]="shrink"
        moveDuration="220ms"
      >
        <!-- The row closes its own space, so the rows below slide up instead of jumping. -->
        <div class="clip">
          <div class="row">
            {{ task.name }}
            <button
              type="button"
              class="button"
              [attr.data-task]="task.id"
              [attr.aria-label]="'Remove ' + task.name"
              (click)="remove(task, list, name)"
            >
              Remove
            </button>
          </div>
        </div>
      </li>
    </ul>
    <p role="status">{{ message() }}</p>
  `,
})
export class ListRecipe {
  protected readonly tasks = signal<readonly Task[]>([
    { id: 1, name: 'Review the copy' },
    { id: 2, name: 'Book the room' },
    { id: 3, name: 'Send the invoice' },
  ]);
  protected readonly message = signal('3 tasks');
  protected readonly byId = (_: number, task: Task) => task.id;
  #lastId = 3;

  protected readonly grow: MoveKeyframes = {
    gridTemplateRows: ['0fr', '1fr'],
    opacity: [0, 1],
  };
  protected readonly shrink: MoveKeyframes = {
    gridTemplateRows: ['1fr', '0fr'],
    opacity: [1, 0],
  };

  protected add(event: Event, input: HTMLInputElement): void {
    event.preventDefault();
    const name = input.value.trim();
    if (!name) return;
    this.tasks.update((tasks) => [...tasks, { id: ++this.#lastId, name }]);
    this.#announce(`${name} added`);
    input.value = '';
  }

  protected remove(task: Task, list: HTMLElement, input: HTMLInputElement): void {
    const tasks = this.tasks();
    const index = tasks.indexOf(task);
    const neighbour = tasks[index + 1] ?? tasks[index - 1];
    // The button that had the focus is leaving: go to the next row, or to the input when none is left.
    const next = list.querySelector<HTMLElement>(`[data-task="${neighbour?.id}"]`) ?? input;
    next.focus();
    this.tasks.set(tasks.filter(({ id }) => id !== task.id));
    this.#announce(`${task.name} removed`);
  }

  #announce(change: string): void {
    const count = this.tasks().length;
    this.message.set(`${change}. ${count} ${count === 1 ? 'task' : 'tasks'}`);
  }
}
// #endregion doqs:recipe-list
