'use client';

import { useSyncExternalStore } from 'react';

const KEY = 'signed-in';
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  // Another tab of this browser has signed in or out.
  window.addEventListener('storage', listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', listener);
  };
}

function isSignedIn(): boolean {
  try {
    return localStorage.getItem(KEY) !== null;
  } catch {
    return false;
  }
}

/**
 * Whether somebody has signed in with this browser and not out again. It only chooses between links
 * on pages that are the same for everybody. The session itself is in a cookie that no script can
 * read, and only the server knows whether it still counts.
 */
export function useSignedIn(): boolean {
  return useSyncExternalStore(subscribe, isSignedIn, () => false);
}

export function rememberSignedIn(signedIn: boolean): void {
  try {
    if (signedIn) localStorage.setItem(KEY, 'yes');
    else localStorage.removeItem(KEY);
  } catch {
    // The pages then always show the way in. It leads to the profile as well.
  }
  for (const listener of listeners) listener();
}
