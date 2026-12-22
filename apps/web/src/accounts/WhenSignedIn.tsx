'use client';

import type { ReactNode } from 'react';
import { useSignedIn } from './signed-in.ts';

/** Shows one thing to whoever has signed in with this browser, and another to everybody else. */
export function WhenSignedIn({
  children,
  otherwise,
}: {
  readonly children: ReactNode;
  readonly otherwise?: ReactNode;
}) {
  return useSignedIn() ? children : otherwise;
}
