'use client';

import { useSyncExternalStore } from 'react';
import css from './ReadingTools.module.css';

export const TEXT_SIZE_KEY = 'rp-text';

/**
 * Runs in the head of the page, before anything is drawn, so that large text does not jump into
 * place. Private windows may refuse storage; then the text has its normal size.
 */
export const TEXT_SIZE_SCRIPT = `try{if(localStorage.getItem('${TEXT_SIZE_KEY}')==='large')document.documentElement.dataset.text='large'}catch{}`;

const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const isLarge = () => document.documentElement.dataset['text'] === 'large';

function setLarge(large: boolean) {
  if (large) document.documentElement.dataset['text'] = 'large';
  else delete document.documentElement.dataset['text'];
  try {
    localStorage.setItem(TEXT_SIZE_KEY, large ? 'large' : 'normal');
  } catch {
    // The choice then holds for this page only.
  }
  for (const listener of listeners) listener();
}

/** The switch for large text. All copies of it on a page change together. */
export function LargeTextSwitch({
  label,
  sign,
}: {
  readonly label: string;
  readonly sign: string;
}) {
  const large = useSyncExternalStore(subscribe, isLarge, () => false);
  return (
    <button
      type="button"
      className={css['tool']}
      aria-pressed={large}
      // People who steer by voice say what they see, so the sign is part of the name.
      aria-label={`${sign}, ${label}`}
      title={label}
      onClick={() => {
        setLarge(!large);
      }}
    >
      {sign}
    </button>
  );
}

/** A link beside the switch, for another language. */
export function ToolLink({
  href,
  language,
  children,
}: {
  readonly href: string;
  readonly language: string;
  readonly children: string;
}) {
  return (
    <a href={href} hrefLang={language} lang={language} className={css['tool']}>
      {children}
    </a>
  );
}
