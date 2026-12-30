import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideClientHydration, withEventReplay } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { provideVoltTheme } from '@voltui/components';
import { provideMovement } from 'angular-movement';

import { routes } from './app.routes';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes),
    // Only with server rendering. Without it, remove this line and its import.
    provideClientHydration(withEventReplay()),
    // Colours, radii and light or dark for the Volt UI components.
    provideVoltTheme({ color: 'volt', style: 'sharp', dark: true }),
    // What the server already painted stays put instead of disappearing and entering again.
    provideMovement({ hydratedEntrances: 'skip' }),
  ],
};
