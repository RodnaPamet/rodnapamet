'use client';

import type { ReactNode } from 'react';
import { InPlace } from '../forms/InPlace.tsx';
import type { RecogniseAbout } from './Recognise.tsx';

const load = () => import('./Recognise.tsx');

/** "Who is second from the left?" Without the form this is a link to where one signs in, which it needs anyway. */
export function RecogniseLink({
  children,
  ...about
}: RecogniseAbout & { readonly children: ReactNode }) {
  return (
    <InPlace href={`${about.home}#Login`} words={children} load={load}>
      {({ Recognise }) => <Recognise {...about} />}
    </InPlace>
  );
}
