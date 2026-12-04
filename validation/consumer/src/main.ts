import { bootstrapApplication } from '@angular/platform-browser';
import { provideZonelessChangeDetection } from '@angular/core';
import { provideMovement } from 'angular-movement';
import { App } from './app';
// Copied next to this file by validate-consumer.mjs from src/docs-snippets.
import { CommandPalette, DetailsWorkflow } from './orchestration';

/** Referenced so strict AOT compiles both templates. */
export const ORCHESTRATION_WORKFLOWS = [DetailsWorkflow, CommandPalette];

bootstrapApplication(App, {
  providers: [provideZonelessChangeDetection(), provideMovement({ duration: '300ms' })],
}).catch((error) => console.error(error));
