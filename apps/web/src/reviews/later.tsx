'use client';

import dynamic from 'next/dynamic';
import type { ComponentProps } from 'react';
import type { Review } from './Review.tsx';
import type { Seal } from './Seal.tsx';
import type { TakeDown } from './TakeDown.tsx';

/* What somebody has sent, with the reader and the player. The list of what waits does not need their scripts and styles. */
const Opened = dynamic(() => import('./opened.ts').then((file) => file.Review));

export function ReviewLater(props: ComponentProps<typeof Review>) {
  return <Opened {...props} />;
}

/*
 * Few open these forms. Loaded from a file of its own one would be the only part with the styles of fields and without
 * those of the page, and then every page of the site would get them in two files instead of one.
 */
const Form = dynamic(() => import('./opened.ts').then((file) => file.TakeDown));

export function TakeDownLater(props: ComponentProps<typeof TakeDown>) {
  return <Form {...props} />;
}

const SealForm = dynamic(() => import('./opened.ts').then((file) => file.Seal));

export function SealLater(props: ComponentProps<typeof Seal>) {
  return <SealForm {...props} />;
}
