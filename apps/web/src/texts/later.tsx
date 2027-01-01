'use client';

import dynamic from 'next/dynamic';
import type { ComponentProps } from 'react';
import type { PageSound } from './PageSound.tsx';

/** The player, with its scripts and styles on their own: most texts are those of books and letters. */
const Sound = dynamic(() => import('./PageSound.tsx').then((file) => file.PageSound));

export function PageSoundLater(props: ComponentProps<typeof PageSound>) {
  return <Sound {...props} />;
}
