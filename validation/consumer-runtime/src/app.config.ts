import {
  provideClientHydration,
  withEventReplay,
  withIncrementalHydration,
} from '@angular/platform-browser';
import { provideZonelessChangeDetection, type ApplicationConfig } from '@angular/core';
import { provideRouter } from '@angular/router';
import { provideMovement } from 'angular-movement';
import { HYDRATED_ROUTES } from './hydrated';

/** `?motion=off` turns the whole library off, as a user setting or a screenshot test would. */
const motionOff = /[?&]motion=off\b/.test(globalThis.location?.search ?? '');

export const appConfig: ApplicationConfig = {
  providers: [
    provideZonelessChangeDetection(),
    provideRouter([
      // Declared so the prerenderer also writes `/`.
      { path: '', pathMatch: 'full', children: [] },
      { path: 'catalog', loadComponent: () => import('./catalog').then((m) => m.Catalog) },
      ...HYDRATED_ROUTES,
    ]),
    provideClientHydration(withEventReplay(), withIncrementalHydration()),
    provideMovement({ duration: '200ms', disabled: motionOff }),
  ],
};
