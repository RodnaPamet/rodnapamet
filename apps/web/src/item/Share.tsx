'use client';

import { Notice, RibbonButton } from '@rodnapamet/ui';
import { type ShareTexts, useShare } from './use-share.ts';

/** Sends somebody the address of this page. */
export function Share({ title, words }: { readonly title: string; readonly words: ShareTexts }) {
  const { said, share } = useShare(words);
  return (
    <>
      <RibbonButton
        onClick={() => {
          void share(title, location.origin + location.pathname);
        }}
      >
        {words.action}
      </RibbonButton>
      <Notice>{said}</Notice>
    </>
  );
}
