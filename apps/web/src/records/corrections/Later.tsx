'use client';

import { Fold } from '@rodnapamet/ui';
import { useState, type ComponentProps } from 'react';
import { OwnTexts } from './OwnTexts.tsx';

/** Most members look at what they have brought, so we ask for the rest only once somebody opens it. */
export function OwnTextsLater({
  title,
  ...about
}: ComponentProps<typeof OwnTexts> & { readonly title: string }) {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <Fold
      title={title}
      onOpen={() => {
        setIsOpen(true);
      }}
    >
      {isOpen && <OwnTexts {...about} />}
    </Fold>
  );
}
