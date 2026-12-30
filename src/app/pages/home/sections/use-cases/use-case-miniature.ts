import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { MoveAnimationDirective } from 'movement';

export type UseCaseId = 'cards' | 'drawer' | 'list' | 'state' | 'scroll' | 'svg';

const OUT = 'cubic-bezier(0.22, 1, 0.36, 1)';

/**
 * The picture of one use case: a small, recognisable interface that moves with `[moveAnimation]` when
 * `on` changes. Decorative, so the tile hides it from assistive technology.
 */
@Component({
  selector: 'app-use-case-miniature',
  imports: [MoveAnimationDirective],
  template: `
    @switch (id()) {
      @case ('cards') {
        @for (card of cards; track card.name) {
          <span
            class="mini-card"
            [moveAnimation]="{
              initial: { x: 0, y: card.rest, rotate: 0 },
              animate: {
                x: on() ? card.x : 0,
                y: on() ? card.y : card.rest,
                rotate: on() ? card.rotate : 0,
              },
              duration: 450,
              easing: out,
            }"
          >
            <small>{{ card.name }}</small>
            <b>{{ card.price }}</b>
            <em>per month</em>
          </span>
        }
      }
      @case ('drawer') {
        <span class="mini-window">
          <b>Orders</b>
          @for (order of orders; track order) {
            <span class="mini-line">{{ order }}</span>
          }
          <span
            class="mini-backdrop"
            [moveAnimation]="{
              initial: { opacity: 0 },
              animate: { opacity: on() ? 1 : 0 },
              duration: 300,
            }"
          ></span>
          <span
            class="mini-drawer"
            [moveAnimation]="{
              initial: { x: 260 },
              animate: { x: on() ? 0 : 260 },
              duration: 450,
              easing: out,
            }"
          >
            <b>Filters</b>
            @for (filter of filters; track filter.name) {
              <span class="mini-check" [class.is-checked]="filter.checked">{{ filter.name }}</span>
            }
            <span class="mini-button">Apply</span>
          </span>
        </span>
      }
      @case ('list') {
        <span class="mini-list">
          <span
            class="mini-row is-new"
            [moveAnimation]="{
              initial: { opacity: 0, scale: 0.9 },
              animate: { opacity: on() ? 1 : 0, scale: on() ? 1 : 0.9 },
              duration: 350,
              delay: on() ? 150 : 0,
            }"
            ><span>Send the invoice</span><small>New</small></span
          >
          @for (task of tasks; track task; let row = $index) {
            <span
              class="mini-row"
              [moveAnimation]="{
                initial: { y: row * 38 },
                animate: { y: (row + (on() ? 1 : 0)) * 38 },
                duration: 400,
                delay: row * 40,
                easing: out,
              }"
              ><span>{{ task }}</span></span
            >
          }
        </span>
      }
      @case ('state') {
        <span class="mini-state">
          <span class="mini-setting">
            Email alerts
            <span class="mini-toggle" [class.is-on]="on()">
              <span
                class="mini-knob"
                [moveAnimation]="{
                  initial: { x: 0 },
                  animate: { x: on() ? 20 : 0 },
                  duration: 350,
                  easing: 'cubic-bezier(0.34, 1.56, 0.64, 1)',
                }"
              ></span>
            </span>
          </span>
          <span
            class="mini-toast"
            [moveAnimation]="{
              initial: { opacity: 0, y: 16, scale: 0.96 },
              animate: { opacity: on() ? 1 : 0, y: on() ? 0 : 16, scale: on() ? 1 : 0.96 },
              duration: 400,
              delay: on() ? 200 : 0,
              easing: out,
            }"
            ><i>✓</i> Alerts are on</span
          >
        </span>
      }
      @case ('scroll') {
        <span class="mini-scroll">
          <span
            class="mini-progress"
            [moveAnimation]="{
              initial: { scaleX: 0.15 },
              animate: { scaleX: on() ? 1 : 0.15 },
              duration: 900,
            }"
          ></span>
          @for (block of figures; track block.label; let i = $index) {
            <span
              class="mini-block"
              [moveAnimation]="{
                initial: { opacity: 0.25, y: 12 },
                animate: { opacity: on() ? 1 : 0.25, y: on() ? 0 : 12 },
                duration: 450,
                delay: on() ? i * 120 : 0,
              }"
              ><b>{{ block.value }}</b
              ><small>{{ block.label }}</small></span
            >
          }
        </span>
      }
      @default {
        <svg class="mini-svg" viewBox="0 0 320 120" fill="none">
          <path
            d="M10 90 C 60 10, 110 10, 150 60 S 240 120, 310 30"
            [moveAnimation]="{
              initial: { pathLength: 0.12 },
              animate: { pathLength: on() ? 1 : 0.12 },
              duration: 1100,
              easing: 'cubic-bezier(0.65, 0, 0.35, 1)',
            }"
          />
          <circle
            cx="310"
            cy="30"
            r="6"
            [moveAnimation]="{
              initial: { opacity: 0, scale: 0.4 },
              animate: { opacity: on() ? 1 : 0, scale: on() ? 1 : 0.4 },
              duration: 300,
              delay: on() ? 900 : 0,
            }"
          />
        </svg>
      }
    }
  `,
  styles: ':host { display: contents }',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UseCaseMiniature {
  readonly id = input.required<UseCaseId>();
  /** Whether the use case is showing: hovered, focused, or the one on screen on a phone. */
  readonly on = input(false);

  protected readonly out = OUT;
  protected readonly cards = [
    { name: 'Starter', price: '$9', rest: 8, x: -96, y: 6, rotate: -9 },
    { name: 'Team', price: '$29', rest: 0, x: 0, y: -10, rotate: 0 },
    { name: 'Business', price: '$79', rest: -8, x: 96, y: 6, rotate: 9 },
  ] as const;
  protected readonly orders = ['#1042 · Paid', '#1041 · Shipped', '#1040 · Paid'] as const;
  protected readonly filters = [
    { name: 'Paid', checked: true },
    { name: 'Shipped', checked: false },
    { name: 'Refunded', checked: false },
  ] as const;
  protected readonly tasks = ['Review the copy', 'Book the room', 'Call Marta'] as const;
  protected readonly figures = [
    { value: '1,204', label: 'Visits' },
    { value: '86', label: 'Sign-ups' },
    { value: '7.1 %', label: 'Rate' },
  ] as const;
}
