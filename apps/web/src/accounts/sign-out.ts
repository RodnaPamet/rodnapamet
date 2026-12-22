import { ask } from '../forms/ask.ts';
import { rememberSignedIn } from './signed-in.ts';

/** Ends the session on this device and leads home. False if the session is still open. */
export async function signOutHere(to: string, home: string): Promise<boolean> {
  const { outcome } = await ask('DELETE', to);
  if (outcome !== 'done') return false;
  rememberSignedIn(false);
  // This page belonged to somebody who has left, so "back" should not lead to it.
  location.replace(home);
  return true;
}
