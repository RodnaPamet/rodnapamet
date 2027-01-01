'use client';

import { useState } from 'react';
import { filled } from '../forms/filled.ts';

export type ShareTexts = Readonly<Record<'action' | 'copied' | 'address', string>>;

/** Hands an address to whatever the device has for it. If it has nothing, the address is copied. */
export function useShare(words: ShareTexts) {
  const [said, setSaid] = useState<string>();
  const share = async (title: string, address: string) => {
    setSaid(undefined);
    try {
      if ('share' in navigator) await navigator.share({ title, url: address });
      else setSaid(await copy(address, words));
    } catch (error) {
      // Closing the list without choosing anybody is an answer too.
      if ((error as Error).name !== 'AbortError') setSaid(await copy(address, words));
    }
  };
  return { said, share };
}

async function copy(address: string, words: ShareTexts): Promise<string> {
  try {
    await window.navigator.clipboard.writeText(address);
    return words.copied;
  } catch {
    return filled(words.address, { address });
  }
}
