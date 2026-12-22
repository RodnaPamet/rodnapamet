'use client';

import { useEffect, useState } from 'react';
import css from './ScrollMore.module.css';

/** The bouncing word at the bottom of the screen: there is more to see. It never covers the footer. */
export function ScrollMore({ label }: { readonly label: string }) {
  const [atEnd, setAtEnd] = useState(false);

  useEffect(() => {
    const look = () => {
      const footer = document.querySelector('footer');
      setAtEnd(footer !== null && footer.getBoundingClientRect().top < window.innerHeight);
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
