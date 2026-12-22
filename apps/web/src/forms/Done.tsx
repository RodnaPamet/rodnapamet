'use client';

import { Alert } from '@rodnapamet/ui';
import type { ReactNode } from 'react';

const focus = (place: HTMLElement | null) => place?.focus();

/** Takes the place of a form that has done its work. The focus comes along, or it would be lost. */
export function Done({ children }: { readonly children: ReactNode }) {
  return (
    <div tabIndex={-1} ref={focus}>
      <Alert tone="success">{children}</Alert>
    </div>
  );
}
