'use client';

import { Fold } from '@rodnapamet/ui';
import { useState, type ReactNode } from 'react';

/** Most members look at what they have brought, so we ask for the rest only once somebody opens it. */
export function Later({
  title,
  children,
}: {
  readonly title: string;
  readonly children: ReactNode;
}) {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <Fold
      title={title}
      onOpen={() => {
        setIsOpen(true);
      }}
    >
      {isOpen && children}
    </Fold>
  );
}
