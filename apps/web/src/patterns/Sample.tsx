import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { MemberShell } from '../accounts/MemberShell.tsx';
import type { PATTERNS } from '../shell/site-map.ts';
import { Shell } from '../shell/Shell.tsx';
import css from './Patterns.module.css';
import { useTexts } from './texts.ts';

export type Pattern = (typeof PATTERNS)[number];

/** Even a test site is not for search engines, and these pages least of all. */
export const metadataOf = (title: string): Metadata => ({ title, robots: { index: false } });

/** The shell of the site around a sample, with a line that says that nobody in it exists. */
export function Sample({
  here,
  signedIn = false,
  children,
}: {
  readonly here: Pattern;
  readonly signedIn?: boolean;
  readonly children: ReactNode;
}) {
  const Frame = signedIn ? MemberShell : Shell;
  return (
    <Frame here={here}>
      {children}
      <p className={css['note']}>{useTexts().note}</p>
    </Frame>
  );
}
