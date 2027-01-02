'use client';

import type { ReactNode } from 'react';
import { InPlace } from '../forms/InPlace.tsx';
import type { ReportAbout } from './ReportForm.tsx';

const load = () => import('./ReportForm.tsx');

/** Opens the form for a report. Without it this is a link to the page where anybody can write to us. */
export function ReportLink({
  href,
  children,
  ...about
}: ReportAbout & { readonly href: string; readonly children: ReactNode }) {
  return (
    <InPlace href={href} words={children} load={load}>
      {({ ReportForm }) => <ReportForm {...about} />}
    </InPlace>
  );
}
