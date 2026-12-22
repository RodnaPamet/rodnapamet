'use client';

import { useEffect, useState } from 'react';
import css from './ScrollMore.module.css';

/** The bouncing word at the bottom of the screen: there is more to see. Gone at the end. */
export function ScrollMore({ label }: { readonly label: string }) {
  const [atEnd, setAtEnd] = useState(false);

  useEffect(() => {
    const look = () => {
      const { scrollHeight } = document.documentElement;
      setAtEnd(window.scrollY + window.innerHeight * 1.25 >= scrollHeight);
    };
    look();
    window.addEventListener('scroll', look, { passive: true });
    window.addEventListener('resize', look);
    return () => {
      window.removeEventListener('scroll', look);
      window.removeEventListener('resize', look);
    };
  }, []);

  return (
    <div className={css['place']} hidden={atEnd}>
      <button
        type="button"
        className={css['pill']}
        onClick={() => {
          window.scrollBy({ top: window.innerHeight * 0.8 });
        }}
      >
        {label}
      </button>
    </div>
  );
}
