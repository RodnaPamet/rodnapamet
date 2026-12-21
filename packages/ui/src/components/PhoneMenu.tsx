'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import css from './Header.module.css';

/** Opens and closes without JavaScript too. With it, the list also closes once it has been used. */
export function PhoneMenu({
  label,
  children,
}: {
  readonly label: string;
  readonly children: ReactNode;
}) {
  const menu = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const close = (event: Event) => {
      const { current } = menu;
      if (!current?.open) return;
      const target = event.target as Element;
      if (event instanceof KeyboardEvent) {
        if (event.key !== 'Escape') return;
        current.querySelector('summary')?.focus();
      } else if (current.contains(target) && !target.closest('a')) {
        return;
      }
      current.open = false;
    };
    document.addEventListener('click', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('click', close);
      document.removeEventListener('keydown', close);
    };
  }, []);

  return (
    <details ref={menu} className={css['menu']}>
      <summary>{label}</summary>
      <div className={css['panel']}>{children}</div>
    </details>
  );
}
