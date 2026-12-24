'use client';

import { RibbonButton } from '@rodnapamet/ui';
import type { Ref } from 'react';
import css from './AddApp.module.css';

/** Shows the codes for whoever loses the app. They stay until somebody leaves the page. */
export function RecoveryCodes({
  ref,
  codes,
  texts,
}: {
  /** The title, which takes the focus when the codes appear. */
  readonly ref: Ref<HTMLHeadingElement>;
  readonly codes: readonly string[];
  readonly texts: Readonly<Record<'title' | 'how' | 'print', string>>;
}) {
  return (
    <section>
      <h2 className={css['title']} tabIndex={-1} ref={ref}>
        {texts.title}
      </h2>
      <p>{texts.how}</p>
      <ul className={css['codes']}>
        {codes.map((code) => (
          <li key={code}>{code}</li>
        ))}
      </ul>
      <RibbonButton
        onClick={() => {
          window.print();
        }}
      >
        {texts.print}
      </RibbonButton>
    </section>
  );
}
