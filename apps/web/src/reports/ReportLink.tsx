'use client';

import { useState, type ReactNode } from 'react';
import { useLater } from '../contribute/use-later.ts';
import type { ReportAbout } from './ReportForm.tsx';

const load = () => import('./ReportForm.tsx');

/**
 * Opens the form for a report in its own place. Until then the page does not load it, because almost nobody needs it.
 * Without scripts, and when the form does not arrive, this is a plain link to the page where anybody can write to us.
 */
export function ReportLink({
  href,
  children,
  ...about
}: ReportAbout & { readonly href: string; readonly children: ReactNode }) {
  const [isWanted, setIsWanted] = useState(false);
  const { part } = useLater(load, isWanted);

  if (typeof part === 'object') return <part.ReportForm {...about} />;
  return (
    <p>
      <a
        href={href}
        onClick={(event) => {
          // Whoever wants the other page in a new window gets it.
          if (event.ctrlKey || event.metaKey || event.shiftKey || part === 'notLoaded') return;
          event.preventDefault();
          setIsWanted(true);
        }}
      >
        {children}
      </a>
    </p>
  );
}
