import { behindHash } from '../forms/behind-hash.ts';

const KEY = 'came-from';

/** Somebody goes to sign in because of the page that is open now. Only this tab knows of it. */
export function rememberPage(): void {
  try {
    sessionStorage.setItem(KEY, `${location.pathname}${location.search}${behindHash()}`);
  } catch {
    // They arrive at their profile then, as everybody else does.
  }
}

/** Where somebody goes who has just signed in: back to the page that asked for it, or else to "next". Only once. */
export function pageAfterSignIn(next: string): string {
  try {
    const page = sessionStorage.getItem(KEY);
    sessionStorage.removeItem(KEY);
    return page ?? next;
  } catch {
    return next;
  }
}
