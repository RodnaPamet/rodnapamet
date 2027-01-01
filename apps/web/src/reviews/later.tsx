'use client';

import dynamic from 'next/dynamic';
import type { ComponentProps } from 'react';
import type { Review } from './Review.tsx';

/* What somebody has sent, with the reader and the player. The list of what waits does not need their scripts and styles. */
const Opened = dynamic(() => import('./Review.tsx').then((file) => file.Review));

export function ReviewLater(props: ComponentProps<typeof Review>) {
  return <Opened {...props} />;
}
