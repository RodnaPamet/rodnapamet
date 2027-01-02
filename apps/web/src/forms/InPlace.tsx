'use client';

import { useState, type ReactNode } from 'react';
import { useLater } from '../contribute/use-later.ts';

/**
 * A link that opens a part of its page in its own place. Until then the page does not load that part, because almost
 * nobody needs it. Without scripts, and when the part does not arrive, it is a plain link to another page.
 */
export function InPlace<Part extends object>({
  href,
  words,
  load,
  children,
}: {
  readonly href: string;
  readonly words: ReactNode;
  /** Always the same function. */
  readonly load: () => Promise<Part>;
  readonly children: (part: Part) => ReactNode;
}) {
  const [isWanted, setIsWanted] = useState(false);
  const { part } = useLater(load, isWanted);

  if (typeof part === 'object') return children(part);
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
        {words}
      </a>
    </p>
  );
}
