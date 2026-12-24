import type {
  NewPasskey,
  PasskeyAnswer,
  PasskeyQuestion,
  PasskeyWish,
} from '@rodnapamet/contracts';
import { useSyncExternalStore } from 'react';

/** Why a device did not do what we asked. "stopped" is also its answer when it has nothing for us. */
export type Unwilling = 'stopped' | 'has' | 'failed';

const WHY: Readonly<Record<string, Unwilling>> = {
  NotAllowedError: 'stopped',
  AbortError: 'stopped',
  InvalidStateError: 'has',
};

/** Never throws, whatever stands between us and the device: some extensions take its place. */
async function willing<Given>(give: () => Promise<Given>): Promise<Given | Unwilling> {
  try {
    return await give();
  } catch (error) {
    return (error instanceof DOMException ? WHY[error.name] : undefined) ?? 'failed';
  }
}

/** Has this device make a passkey, which it does after its owner has shown a finger, a face or a code. */
export const makePasskey = (wish: PasskeyWish) =>
  willing(async (): Promise<NewPasskey> => {
    const publicKey = PublicKeyCredential.parseCreationOptionsFromJSON(wish);
    const made = (await navigator.credentials.create({ publicKey })) as PublicKeyCredential;
    const { response } = made.toJSON() as { readonly response: NewPasskey };
    return {
      clientDataJSON: response.clientDataJSON,
      authenticatorData: response.authenticatorData,
      publicKey: response.publicKey,
    };
  });

/** Has this device sign our question with a passkey that it has for this site. */
export const showPasskey = (question: PasskeyQuestion) =>
  willing(async (): Promise<PasskeyAnswer> => {
    const publicKey = PublicKeyCredential.parseRequestOptionsFromJSON(question);
    const shown = (await navigator.credentials.get({ publicKey })) as PublicKeyCredential;
    const { id, response } = shown.toJSON() as {
      readonly id: string;
      readonly response: Omit<PasskeyAnswer, 'id'>;
    };
    return {
      id,
      clientDataJSON: response.clientDataJSON,
      authenticatorData: response.authenticatorData,
      signature: response.signature,
    };
  });

/** Tells the device that a passkey no longer opens anything, so that it stops offering it. */
export async function forgetPasskey(rpId: string, credentialId: string): Promise<void> {
  if (!('signalUnknownCredential' in PublicKeyCredential)) return;
  await PublicKeyCredential.signalUnknownCredential({ rpId, credentialId }).catch(() => undefined);
}

const never = () => () => undefined;
const hasPasskeys = () =>
  'PublicKeyCredential' in window && 'parseRequestOptionsFromJSON' in PublicKeyCredential;

/** Whether this browser can do all that. Nothing as long as the page does not know. */
export function useHasPasskeys(): boolean | undefined {
  return useSyncExternalStore<boolean | undefined>(never, hasPasskeys, () => undefined);
}
