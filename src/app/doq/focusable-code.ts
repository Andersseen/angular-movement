import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import {
  DestroyRef,
  inject,
  PLATFORM_ID,
  provideEnvironmentInitializer,
  type EnvironmentProviders,
} from '@angular/core';

const SELECTOR = '[id^="doq-playground"] pre:not([tabindex])';

/**
 * Doqs playground code panels scroll but cannot take focus, so keyboard users cannot reach the
 * clipped code (docs/integrations/doqs-feedback.md). The panels render lazily, hence the observer.
 */
export function provideFocusableCode(): EnvironmentProviders {
  return provideEnvironmentInitializer(() => {
    if (!isPlatformBrowser(inject(PLATFORM_ID))) return;
    const document = inject(DOCUMENT);
    const apply = () =>
      document.querySelectorAll(SELECTOR).forEach((pre) => pre.setAttribute('tabindex', '0'));
    const observer = new MutationObserver(apply);
    observer.observe(document.body, { childList: true, subtree: true });
    apply();
    inject(DestroyRef).onDestroy(() => observer.disconnect());
  });
}
