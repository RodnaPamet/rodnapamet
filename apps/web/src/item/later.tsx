'use client';

import dynamic from 'next/dynamic';
import type { ComponentProps } from 'react';
import type { FindWords } from './FindWords.tsx';
import type { Listening } from './Listening.tsx';
import type { Pictures } from './Pictures.tsx';

/*
 * The parts of an item's page that only some kinds of items need, each with its scripts and styles on their own: a page
 * with a photograph does not load the player, and one with a recording not the reader. They are in the page from the
 * beginning all the same.
 */
const Sound = dynamic(() => import('./Listening.tsx').then((file) => file.Listening));
const Paper = dynamic(() => import('./Pictures.tsx').then((file) => file.Pictures));
const Words = dynamic(() => import('./FindWords.tsx').then((file) => file.FindWords));

export function ListeningLater(props: ComponentProps<typeof Listening>) {
  return <Sound {...props} />;
}

export function PicturesLater(props: ComponentProps<typeof Pictures>) {
  return <Paper {...props} />;
}

export function FindWordsLater(props: ComponentProps<typeof FindWords>) {
  return <Words {...props} />;
}
