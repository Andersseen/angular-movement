import { ChangeDetectionStrategy, Component } from '@angular/core';
import { MoveEnterDirective, MoveHoverDirective, MoveStaggerDirective } from 'movement';
import {
  VoltBadge,
  VoltCard,
  VoltCardContent,
  VoltCardHeader,
  VoltCardTitle,
  VoltCardDescription,
} from '@voltui/components';
import { LmnDatabaseIcon } from 'lumen-icons/database';
import { LmnZapIcon } from 'lumen-icons/zap';

const MOTION = [
  { label: 'Enter', directive: 'moveEnter' },
  { label: 'Reveal', directive: 'moveInView' },
  { label: 'Order', directive: 'moveStagger' },
];

const SECTIONS = [
  { label: 'Hero', detail: 'Headline, two actions and this preview' },
  { label: 'Features', detail: 'Three cards that lift on hover' },
  { label: 'Steps', detail: 'A numbered list, revealed in order' },
];

@Component({
  selector: 'app-template-live-preview',
  imports: [
    MoveEnterDirective,
    MoveHoverDirective,
    MoveStaggerDirective,
    VoltBadge,
    VoltCard,
    VoltCardHeader,
    VoltCardTitle,
    VoltCardDescription,
    VoltCardContent,
    LmnZapIcon,
    LmnDatabaseIcon,
  ],
  template: `
    <div
      class="border-border bg-surface/70 relative rounded-[2rem] border shadow-2xl shadow-black/30 backdrop-blur lg:absolute lg:inset-0"
    >
      <div class="border-border flex items-center justify-between border-b px-5 py-4">
        <div class="flex items-center gap-3">
          <span class="h-3 w-3 rounded-full bg-rose-400"></span>
          <span class="h-3 w-3 rounded-full bg-amber-300"></span>
          <span class="h-3 w-3 rounded-full bg-emerald-400"></span>
        </div>
        <volt-badge variant="outline">Live preview</volt-badge>
      </div>

      <div class="grid gap-4 p-5" moveStagger moveStaggerStep="120ms">
        <volt-card moveEnter="fade-up">
          <volt-card-header>
            <volt-card-title>Landing page</volt-card-title>
            <volt-card-description>What moves it</volt-card-description>
          </volt-card-header>
          <volt-card-content>
            <div class="grid grid-cols-3 gap-3">
              @for (item of motion; track item.label) {
                <div class="border-border bg-bg/50 rounded-lg border p-3">
                  <span class="text-text-subtle text-xs">{{ item.label }}</span>
                  <code class="text-text mt-1 block truncate text-xs">{{ item.directive }}</code>
                </div>
              }
            </div>
          </volt-card-content>
        </volt-card>

        <div class="grid gap-4 sm:grid-cols-2">
          <volt-card moveEnter="fade-up" [moveWhileHover]="{ y: [0, -6], scale: [1, 1.02] }">
            <volt-card-header>
              <span class="mb-2 inline-flex">
                <lmn-zap
                  tone="primary"
                  background="soft"
                  backgroundTone="primary"
                  [padding]="8"
                  [radius]="10"
                  [animate]="true"
                  ariaLabel="Fast"
                />
              </span>
              <volt-card-title>Micro-interactions</volt-card-title>
              <volt-card-description>Hover, tap, focus, and target states.</volt-card-description>
            </volt-card-header>
          </volt-card>

          <volt-card moveEnter="fade-up" [moveWhileHover]="{ y: [0, -6], scale: [1, 1.02] }">
            <volt-card-header>
              <span class="mb-2 inline-flex">
                <lmn-database
                  tone="success"
                  background="soft"
                  backgroundTone="success"
                  [padding]="8"
                  [radius]="10"
                  ariaLabel="Data"
                />
              </span>
              <volt-card-title>Ready for your data</volt-card-title>
              <volt-card-description>Cards that animate in when they load.</volt-card-description>
            </volt-card-header>
          </volt-card>
        </div>

        <volt-card moveEnter="fade-up">
          <volt-card-content class="pt-6">
            <ol class="m-0 list-none space-y-4 p-0" moveStagger moveStaggerStep="80ms">
              @for (section of sections; track section.label; let index = $index) {
                <li moveEnter="fade-right" class="flex items-baseline gap-3 text-sm">
                  <span class="text-accent font-mono text-xs">0{{ index + 1 }}</span>
                  <span class="text-text font-medium">{{ section.label }}</span>
                  <span class="text-text-muted">{{ section.detail }}</span>
                </li>
              }
            </ol>
          </volt-card-content>
        </volt-card>
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TemplateLivePreview {
  protected readonly motion = MOTION;
  protected readonly sections = SECTIONS;
}
