import type { Metadata } from 'next';

/**
 * For a page that people reach from our other pages or from a letter, and that shows a stranger nothing. Search
 * engines leave it out, and it has no picture for whoever sends its address on.
 */
export const unlisted = (title: string): Metadata => ({
  title,
  robots: { index: false },
  openGraph: null,
  twitter: null,
});
