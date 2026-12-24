import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { inject, PLATFORM_ID } from '@angular/core';
import { MovementConfig } from '../tokens/movement.tokens';

/**
 * Elements that were in the page before Angular created any. Hydration reuses those very nodes, also
 * in the `@defer` blocks it hydrates later; whatever the client creates is a different node.
 */
const serverElements = new WeakSet<Element>();

/** Environment initializer: runs before the components it provides for are created. */
export function rememberServerElements(): void {
  if (!isPlatformBrowser(inject(PLATFORM_ID))) return;
  for (const element of inject(DOCUMENT).body?.querySelectorAll('*') ?? []) {
    serverElements.add(element);
  }
}

/** Whether `host` came painted from the server and the application chose not to enter it again. */
export function skipsEntrance(config: MovementConfig, host: Element): boolean {
  return config.hydratedEntrances === 'skip' && serverElements.has(host);
}

/** Whether what an observer saw is on screen, whatever margins the observer was given. */
export function isOnScreen(
  { boundingClientRect: box, target }: IntersectionObserverEntry,
  root: Element | null,
): boolean {
  const { clientWidth, clientHeight } = target.ownerDocument.documentElement;
  const view = root?.getBoundingClientRect() ?? {
    top: 0,
    left: 0,
    right: clientWidth,
    bottom: clientHeight,
  };
  return (
    box.bottom > view.top && box.top < view.bottom && box.right > view.left && box.left < view.right
  );
}
