import { Component, signal } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import {
  MoveAnimateDirective,
  MoveHoverDirective,
  MovePresenceForDirective,
  MoveStaggerDirective,
  MoveTapDirective,
} from 'angular-movement';

@Component({
  selector: 'app-root',
  imports: [
    MoveAnimateDirective,
    MoveHoverDirective,
    MovePresenceForDirective,
    MoveStaggerDirective,
    MoveTapDirective,
  ],
  template: `
    <main>
      <h1 move="fade-up">Things to pack</h1>
      <form (submit)="add($event, name)">
        <input #name aria-label="New thing" placeholder="Add something" />
        <button moveWhileHover moveWhileTap>Add</button>
      </form>
      <!-- Each row enters in turn, and stays in the page until it has finished leaving. -->
      <ul moveStagger moveStaggerStep="60ms">
        <li *movePresenceFor="let thing of things()" move="fade-up">
          {{ thing }}
          <button type="button" [attr.aria-label]="'Remove ' + thing" (click)="remove(thing)">
            Remove
          </button>
        </li>
      </ul>
    </main>
  `,
})
class App {
  protected readonly things = signal(['Passport', 'Charger', 'Umbrella']);

  protected add(event: Event, input: HTMLInputElement): void {
    event.preventDefault();
    const thing = input.value.trim();
    if (thing && !this.things().includes(thing)) this.things.update((all) => [...all, thing]);
    input.value = '';
  }

  protected remove(thing: string): void {
    this.things.update((all) => all.filter((other) => other !== thing));
  }
}

bootstrapApplication(App).catch((error) => console.error(error));
