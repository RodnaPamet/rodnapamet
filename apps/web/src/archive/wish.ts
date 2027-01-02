import { useSyncExternalStore } from 'react';

const WISHES = ['typed', 'family', 'kind', 'form', 'place', 'area', 'from', 'to'] as const;

/** What somebody looks for in the archive. It has the same names in the address of the page and for our server. */
export type Wish = Readonly<Partial<Record<(typeof WISHES)[number], string>>>;

/** Anything else in the address, such as what other sites add to it, does not belong to us. */
export function wishIn(query: string): Wish {
  const given = new URLSearchParams(query);
  return only(Object.fromEntries(WISHES.map((name) => [name, given.get(name) ?? ''])));
}

/** Without what somebody has left empty. */
export const queryOf = (wish: Wish): string => new URLSearchParams({ ...only(wish) }).toString();

const only = (wish: Readonly<Record<string, string>>): Record<string, string> =>
  Object.fromEntries(
    Object.entries(wish)
      .map(([name, value]) => [name, value.trim()] as const)
      .filter(([, value]) => value !== ''),
  );

const CHANGED = 'rp:query';

function whenItChanges(listener: () => void) {
  const events = ['popstate', CHANGED];
  for (const event of events) window.addEventListener(event, listener);
  return () => {
    for (const event of events) window.removeEventListener(event, listener);
  };
}

/** What stands behind the "?" of the address. Our server does not know it, because it gives everybody the same page. */
export const useQuery = (): string | undefined =>
  useSyncExternalStore(
    whenItChanges,
    () => location.search,
    () => undefined,
  );

/** Changes it, so that "Back" leads to what somebody looked for before, and the address can be sent to others. */
export function goTo(wish: Wish) {
  const query = queryOf(wish);
  history.pushState(null, '', location.pathname + (query && `?${query}`));
  window.dispatchEvent(new Event(CHANGED));
}
