/** Elements made inert here, so one the application had made inert itself stays that way. */
const marked = new WeakSet<Element>();

/**
 * Internal — not barrel-exported. What is on its way out is still painted, but it must not take
 * focus, clicks or keys, nor be read by assistive technology. The presence directives turn this on
 * when a view starts leaving and off when it is shown again.
 */
export function setLeavingInert(rootNodes: readonly Node[], leaving: boolean): void {
  for (const node of rootNodes) {
    if (node.nodeType !== 1) continue;
    const element = node as Element;
    if (leaving && !element.hasAttribute('inert')) {
      element.setAttribute('inert', '');
      marked.add(element);
    } else if (!leaving && marked.delete(element)) {
      element.removeAttribute('inert');
    }
  }
}
