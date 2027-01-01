/** Where the link past the menu leads, on every page. It says nothing about what the page shows. */
const PAST_THE_MENU = '#content';

/** What the address was before the last step inside this page, where the browser tells it. */
function addressBefore(): string | undefined {
  // Browsers from before 2026 do not know it.
  const steps = (window as Partial<Window>).navigation;
  const now = steps?.currentEntry?.index ?? 0;
  const before = steps?.entries()[now - 1];
  return before?.sameDocument ? (before.url ?? undefined) : undefined;
}

/**
 * What stands behind the # of the address, with the #. Browsers send that part nowhere.
 *
 * The link past the menu changes it, also while our code is still on its way. The page has moved then
 * already, so the address goes back to what it was, for whoever opens it once more.
 */
export function behindHash(before?: string): string {
  if (location.hash === PAST_THE_MENU) {
    const address = before ?? addressBefore();
    if (address !== undefined) history.replaceState(history.state, '', address);
  }
  return location.hash;
}
