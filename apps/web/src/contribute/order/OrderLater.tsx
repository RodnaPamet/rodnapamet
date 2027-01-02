'use client';

import { Fold } from '@rodnapamet/ui';
import { useState, type ComponentProps } from 'react';
import { Order } from './Order.tsx';

/** Most pictures come in their order, so this begins only once somebody opens it. */
export function OrderLater({
  title,
  ...about
}: ComponentProps<typeof Order> & { readonly title: string }) {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <Fold
      title={title}
      onOpen={() => {
        setIsOpen(true);
      }}
    >
      {isOpen && <Order key={about.files[about.seen]} {...about} />}
    </Fold>
  );
}
