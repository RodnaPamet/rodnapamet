'use client';

import { useEffect, useId, useRef, type ReactNode } from 'react';
import css from './Dialog.module.css';

/**
 * A question or a small task before the page goes on. The browser itself keeps the keyboard inside,
 * closes it with Escape and leads back to where one was.
 */
export function Dialog({
  title,
  closeLabel,
  open,
  onClose,
  wide = false,
  children,
}: {
  readonly title: string;
  readonly closeLabel: string;
  readonly open: boolean;
  /** Called however it was closed. */
  readonly onClose: () => void;
  /** Fills the screen and is dark, for looking at pictures. */
  readonly wide?: boolean;
  readonly children: ReactNode;
}) {
  const box = useRef<HTMLDialogElement>(null);
  const heading = useId();

  useEffect(() => {
    const { current } = box;
    if (open && !current?.open) current?.showModal();
    if (!open) current?.close();
  }, [open]);

  return (
    <dialog
      ref={box}
      aria-labelledby={heading}
      className={wide ? css['wide'] : css['sheet']}
      onClose={onClose}
      onClick={({ target, currentTarget }) => {
        // Beside the sheet lies only the dialog itself.
        if (target === currentTarget) currentTarget.close();
      }}
    >
      <div className={css['inside']}>
        <h2 id={heading}>{title}</h2>
        {children}
        <button
          type="button"
          className={css['close']}
          aria-label={closeLabel}
          onClick={() => box.current?.close()}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M5 5l14 14M19 5L5 19" />
          </svg>
        </button>
      </div>
    </dialog>
  );
}
